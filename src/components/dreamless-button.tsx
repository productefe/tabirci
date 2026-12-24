import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { PEARL_LANDING, SCENE_SOURCE } from '@/components/home-scene';
import { Pearl } from '@/components/pearl';
import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useFocusRefresh } from '@/hooks/use-focus-refresh';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { arcPoint, PEARL, span } from '@/lib/capture';
import { fetchNightState, markDreamless } from '@/lib/dreamless';
import { onEntryCreated } from '@/lib/dreams';
import { dayOffset } from '@/lib/pattern-count';

type Night = { date: string; hasEntry: boolean; marked: boolean };

type DreamlessButtonProps = {
  userId: string;
  /** Wrapper of the home scene, measured to find the lake. */
  sceneRef: RefObject<View | null>;
  /** Timeline in ms, shared with the scene so its rings open where the pearl lands. */
  pearl: SharedValue<number>;
};

const BEAD = 18;
const ARC_LIFT = 36;
const FADE_MS = 150;
const RETURN_MS = 250;
/** The gap `Screen` puts between children; given back before the button unmounts. */
const SCREEN_GAP = Spacing.three;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Frame = { x: number; y: number; width: number; height: number };

function measure(view: View | null): Promise<Frame | null> {
  return new Promise((resolve) => {
    if (!view) {
      resolve(null);
      return;
    }
    view.measureInWindow((x, y, width, height) =>
      resolve(width > 0 ? { x, y, width, height } : null),
    );
  });
}

/**
 * "Dün gece rüya görmedim" for the local day: turns into a pearl that falls into
 * the lake. Hidden until the day is known and whenever it already has an entry or
 * a mark; the calendar removes a mark. Render with `key={userId}`: a new account
 * then starts from an empty state.
 */
export function DreamlessButton({ userId, sceneRef, pearl }: DreamlessButtonProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [night, setNight] = useState<Night | null>(null);
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const saving = useRef(false);
  /** Bumped by every newer change, so a slow read cannot overwrite it. */
  const version = useRef(0);

  const buttonRef = useRef<View>(null);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const landing = useSharedValue({ x: 0, y: 0 });
  /** 1 in place, 0 gone; drives the plain fade and the return after a failed save. */
  const presence = useSharedValue(1);

  const refresh = useCallback(async () => {
    const date = dayOffset(new Date(), 0);
    setNight((current) => (current?.date === date ? current : null));
    if (saving.current) return;
    version.current += 1;
    const started = version.current;
    const state = await fetchNightState(userId, date);
    if (started !== version.current) return;
    setNight((current) => {
      const hasEntry = state.hasEntry ?? current?.hasEntry;
      const marked = state.marked ?? current?.marked;
      // Unknown stays hidden, so a marked night never offers the button again.
      if (hasEntry === undefined || marked === undefined) return null;
      return { date, hasEntry, marked };
    });
  }, [userId]);

  useFocusRefresh(refresh);

  useEffect(
    () =>
      onEntryCreated((date) => {
        version.current += 1;
        setNight((current) => (current?.date === date ? { ...current, hasEntry: true } : current));
      }),
    [],
  );

  async function playAway(): Promise<void> {
    if (reduced) {
      presence.set(withTiming(0, { duration: FADE_MS }));
      await wait(FADE_MS);
      return;
    }
    const [button, scene] = await Promise.all([
      measure(buttonRef.current),
      measure(sceneRef.current),
    ]);
    if (button && scene) {
      const scale = scene.width / SCENE_SOURCE.width;
      landing.set({
        x: scene.x + PEARL_LANDING.x * scale - (button.x + button.width / 2),
        y: scene.y + PEARL_LANDING.y * scale - (button.y + button.height / 2),
      });
    }
    pearl.set(0);
    pearl.set(withTiming(PEARL.total, { duration: PEARL.total, easing: Easing.linear }));
    await wait(PEARL.total);
  }

  async function mark() {
    if (!night || saving.current) return;
    const { date } = night;
    if (date !== dayOffset(new Date(), 0)) {
      // Midnight passed while the screen stayed open.
      void refresh();
      return;
    }
    saving.current = true;
    version.current += 1;
    setFailed(false);
    setLeaving(true);
    const [saved] = await Promise.all([markDreamless(userId, date), playAway()]);
    saving.current = false;
    if (saved) {
      setNight((current) => (current?.date === date ? { ...current, marked: true } : current));
    } else {
      presence.set(0);
      presence.set(withTiming(1, { duration: RETURN_MS }));
      setFailed(true);
    }
    pearl.set(0);
    setLeaving(false);
    void refresh();
  }

  const wrapStyle = useAnimatedStyle(() => {
    const away = span(pearl.value, PEARL.shrinkTo, PEARL.land);
    const kept = Math.min(1 - away * away * (3 - 2 * away), presence.value);
    return {
      height: kept < 1 && height.value > 0 ? height.value * kept : 'auto',
      marginBottom: -SCREEN_GAP * (1 - kept),
      opacity: presence.value,
    };
  });
  const textStyle = useAnimatedStyle(() => ({
    opacity: 1 - span(pearl.value, 0, PEARL.textOut),
  }));
  const frameStyle = useAnimatedStyle(() => {
    const p = span(pearl.value, PEARL.shrinkFrom, PEARL.shrinkTo);
    const eased = p * p * (3 - 2 * p);
    const x = (eased * Math.max(0, width.value - BEAD)) / 2;
    const y = (eased * (MIN_TOUCH - BEAD)) / 2;
    return {
      left: x,
      right: x,
      top: y,
      bottom: y,
      opacity: 1 - span(pearl.value, PEARL.shrinkTo - 60, PEARL.shrinkTo),
    };
  });
  const beadStyle = useAnimatedStyle(() => {
    const t = pearl.value;
    const at = arcPoint(span(t, PEARL.shrinkTo, PEARL.land), landing.value, ARC_LIFT);
    const sunk = span(t, PEARL.land - 40, PEARL.land + 40);
    return {
      opacity: span(t, PEARL.shrinkTo - 80, PEARL.shrinkTo) * (1 - sunk),
      transform: [{ translateX: at.x }, { translateY: at.y }, { scale: 1 - sunk * 0.6 }],
    };
  });

  if (!night || night.hasEntry || (night.marked && !leaving)) return null;

  return (
    <Animated.View style={wrapStyle}>
      <View
        style={styles.content}
        onLayout={(event: LayoutChangeEvent) => height.set(event.nativeEvent.layout.height)}>
        <View
          ref={buttonRef}
          collapsable={false}
          onLayout={(event: LayoutChangeEvent) => width.set(event.nativeEvent.layout.width)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dün gece rüya görmedim"
            disabled={leaving}
            onPress={() => void mark()}
            style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
            <Animated.View
              pointerEvents="none"
              style={[styles.frame, { borderColor: theme.gold }, frameStyle]}
            />
            <Animated.View style={[styles.label, textStyle]}>
              <Icon name="moon" size={16} color={theme.gold} />
              <AppText variant="caption" tone="primary">
                Dün gece rüya görmedim
              </AppText>
            </Animated.View>
          </Pressable>
          <Animated.View pointerEvents="none" style={[styles.bead, beadStyle]}>
            <Pearl kind="dreamless" size={BEAD} />
          </Animated.View>
        </View>
        {failed ? (
          <AppText
            variant="meta"
            tone="danger"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.note}>
            Kaydedilemedi, yeniden dene.
          </AppText>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
  },
  button: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  frame: {
    position: 'absolute',
    borderRadius: Radius.full,
    borderWidth: Border.hairline,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  bead: {
    position: 'absolute',
    left: '50%',
    top: (MIN_TOUCH - BEAD) / 2,
    marginLeft: -BEAD / 2,
  },
  note: { textAlign: 'center' },
});
