import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SIZE = 96;
const RINGS = [0, 1, 2] as const;
const PERIOD_MS = 4200;
const SLOW_AFTER_MS = 10_000;

function Ring({ index, reduced }: { index: number; reduced: boolean }) {
  const theme = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    progress.value = 0;
    progress.value = withDelay(
      (PERIOD_MS / RINGS.length) * index,
      withRepeat(withTiming(1, { duration: PERIOD_MS, easing: Easing.out(Easing.quad) }), -1),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, reduced]);

  const style = useAnimatedStyle(() => {
    // At rest: three still, evenly spaced rings.
    if (reduced) {
      return { opacity: 0.7 - index * 0.2, transform: [{ scale: 0.35 + index * 0.3 }] };
    }
    const p = progress.value;
    return {
      opacity: Math.min(1, p * 8) * (1 - p),
      transform: [{ scale: 0.15 + p * 0.85 }],
    };
  });

  return (
    <Animated.View
      style={[styles.ring, { borderColor: index === 1 ? theme.gold : theme.primary }, style]}
    />
  );
}

/** Slowly widening rings on water while an interpretation is being written. */
export function WaterRing({ startedAt, reduced }: { startedAt: number; reduced: boolean }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const left = Math.max(0, startedAt + SLOW_AFTER_MS - Date.now());
    const timer = setTimeout(() => setSlow(true), left);
    return () => clearTimeout(timer);
  }, [startedAt]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={slow ? 'Biraz uzun sürdü, neredeyse hazır.' : 'Tabirin hazırlanıyor'}
      accessibilityLiveRegion="polite"
      style={styles.wrap}>
      <View style={styles.water}>
        {RINGS.map((index) => (
          <Ring key={index} index={index} reduced={reduced} />
        ))}
      </View>
      <AppText variant="caption" tone="mist" style={styles.text}>
        {slow ? 'Biraz uzun sürdü, neredeyse hazır.' : 'Tabirin hazırlanıyor…'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.four },
  water: { width: SIZE, height: SIZE },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: SIZE / 2,
    borderWidth: 1.2,
  },
  text: { textAlign: 'center' },
});
