import { BlurMask, Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import { useRouter, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AppState,
  StyleSheet,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Colors } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { BLOB_MIN_RADIUS, blobPath, coverRadius, DROP, mixHex, span } from '@/lib/capture';

export type DropKind = 'voice' | 'text' | 'feeling';

type Point = { x: number; y: number };
type Drop = { kind: DropKind; origin: Point; href: Href };

/** Whatever happens to the animation, the overlay is gone by then. */
const FORCE_CLOSE_MS = 1200;
/** Keeps a second tap out while the plain fade runs under Reduce Motion. */
const REDUCED_LOCK_MS = 400;

const COLORS: Record<DropKind, string> = {
  voice: Colors.primary,
  text: Colors.secondary,
  feeling: mixHex(Colors.secondary, Colors.dangerMuted, 0.6),
};

/** Pigment thins toward the rim: outer layers run ahead of the opaque one. */
const LAYERS = [
  { path: blobPath(0.6), scale: 1.16, opacity: 0.28 },
  { path: blobPath(2.3), scale: 1.08, opacity: 0.5 },
  { path: blobPath(4.1), scale: 1, opacity: 1 },
] as const;

/** Gold linework around 0,0, drawn in order. */
const MOTIFS: Record<DropKind, readonly string[]> = {
  voice: [12, 25, 39].map((r) => `M0 ${-r} A${r} ${r} 0 1 1 -0.01 ${-r}`),
  text: ['M-46 12 C-34 -20 -20 -22 -16 0 C-12 20 0 18 6 -4 C11 -22 22 -18 24 0 C26 14 36 12 48 -8'],
  feeling: [
    'M0 44 C-2 30 1 20 0 8',
    'M0 34 C-14 30 -20 20 -22 8 C-10 12 -3 22 0 34',
    'M0 34 C12 28 17 20 19 10 C9 14 3 24 0 34',
    'M0 8 C-16 6 -20 -12 -15 -32 C-9 -26 -4 -20 0 -14 C4 -20 9 -26 15 -32 C20 -12 16 6 0 8',
    'M-7 -22 C-5 -32 -2 -38 0 -42 C2 -38 5 -32 7 -22',
  ],
};
const MOTIF_REACH = 60;
/** The motif sits above the finger. */
const MOTIF_OFFSET = 76;

type DropContextValue = {
  /** Paints a drop from `origin` and opens `href` beneath it. False while one is running. */
  trigger: (drop: Drop) => boolean;
  /** True from the tap until the overlay is gone. */
  dropping: boolean;
  reduced: boolean;
};

const DropContext = createContext<DropContextValue | null>(null);

export function useDropTransition(): DropContextValue {
  const value = useContext(DropContext);
  if (!value) throw new Error('useDropTransition must be used inside DropTransitionProvider');
  return value;
}

/** Screen position of a press; assistive activation has no touch, so it uses `fallback`. */
export function pressOrigin(event: GestureResponderEvent, fallback: Point): Point {
  const { pageX, pageY } = event.nativeEvent;
  return pageX || pageY ? { x: pageX, y: pageY } : fallback;
}

function Layer({
  layer,
  color,
  reach,
  time,
}: {
  layer: (typeof LAYERS)[number];
  color: string;
  reach: number;
  time: SharedValue<number>;
}) {
  const transform = useDerivedValue(() => {
    const p = span(time.value, 0, DROP.cover);
    return [{ scale: Math.max(0.001, reach * layer.scale * (1 - (1 - p) * (1 - p))) }];
  });
  return (
    <Group transform={transform}>
      <Path path={layer.path} color={color} opacity={layer.opacity} />
    </Group>
  );
}

function Stroke({
  path,
  index,
  count,
  time,
}: {
  path: string;
  index: number;
  count: number;
  time: SharedValue<number>;
}) {
  const from = 50 + (index / count) * 110;
  const end = useDerivedValue(() => span(time.value, from, from + 130));
  return (
    <Path
      path={path}
      style="stroke"
      strokeWidth={1.6}
      strokeCap="round"
      strokeJoin="round"
      color={Colors.gold}
      start={0}
      end={end}
    />
  );
}

function DropCanvas({ drop, time }: { drop: Drop; time: SharedValue<number> }) {
  const screen = useWindowDimensions();
  const { kind, origin } = drop;
  const radius = coverRadius(origin, screen);
  const strokes = MOTIFS[kind];

  const motif = {
    x: Math.min(screen.width - MOTIF_REACH, Math.max(MOTIF_REACH, origin.x)),
    y: Math.max(MOTIF_REACH * 2, origin.y - MOTIF_OFFSET),
  };
  const bloom = useDerivedValue(() => [
    { translateX: motif.x },
    { translateY: motif.y },
    { scale: 0.7 + 0.4 * span(time.value, 50, DROP.reveal + 60) },
  ]);
  const opening = useDerivedValue(
    () => radius * 1.2 * span(time.value, DROP.reveal, DROP.total),
  );
  const fade = useAnimatedStyle(() => ({
    opacity: 1 - span(time.value, DROP.reveal, DROP.total),
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, fade]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Group transform={[{ translateX: origin.x }, { translateY: origin.y }]}>
          {LAYERS.map((layer) => (
            <Layer
              key={layer.scale}
              layer={layer}
              color={COLORS[kind]}
              reach={radius / BLOB_MIN_RADIUS}
              time={time}
            />
          ))}
        </Group>
        <Group transform={bloom}>
          {strokes.map((path, i) => (
            <Stroke key={path} path={path} index={i} count={strokes.length} time={time} />
          ))}
        </Group>
        <Circle cx={origin.x} cy={origin.y} r={opening} blendMode="dstOut">
          <BlurMask blur={36} style="normal" />
        </Circle>
      </Canvas>
    </Animated.View>
  );
}

/** Watercolor drop that carries a tap on the home screen into its page. */
export function DropTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const time = useSharedValue(0);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [dropping, setDropping] = useState(false);
  /** The running drop; set synchronously, so it doubles as the double-tap lock. */
  const active = useRef<{ href: Href; opened: boolean } | null>(null);
  const guard = useRef<ReturnType<typeof setTimeout> | null>(null);

  const open = useCallback(() => {
    if (!active.current || active.current.opened) return;
    active.current.opened = true;
    router.push(active.current.href);
  }, [router]);

  const close = useCallback(() => {
    if (!active.current) return;
    open();
    active.current = null;
    if (guard.current) clearTimeout(guard.current);
    cancelAnimation(time);
    setDrop(null);
    setDropping(false);
  }, [open, time]);

  const trigger = useCallback(
    (next: Drop) => {
      if (active.current) return false;
      active.current = { href: next.href, opened: false };
      setDropping(true);
      guard.current = setTimeout(close, reduced ? REDUCED_LOCK_MS : FORCE_CLOSE_MS);
      if (reduced) {
        // One frame later, so the page is pushed with its fade already set.
        requestAnimationFrame(open);
        return true;
      }
      setDrop(next);
      time.set(0);
      time.set(
        withSequence(
          withTiming(DROP.cover, { duration: DROP.cover, easing: Easing.linear }, (done) => {
            if (done) scheduleOnRN(open);
          }),
          withTiming(
            DROP.total,
            { duration: DROP.total - DROP.cover, easing: Easing.linear },
            (done) => {
              if (done) scheduleOnRN(close);
            },
          ),
        ),
      );
      router.prefetch(next.href);
      return true;
    },
    [close, open, reduced, router, time],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') close();
    });
    return () => {
      subscription.remove();
      if (guard.current) clearTimeout(guard.current);
    };
  }, [close]);

  const value = useMemo(() => ({ trigger, dropping, reduced }), [trigger, dropping, reduced]);

  return (
    <DropContext.Provider value={value}>
      {children}
      {drop ? (
        <Animated.View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          <DropCanvas drop={drop} time={time} />
        </Animated.View>
      ) : null}
    </DropContext.Provider>
  );
}
