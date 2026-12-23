import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

/** Pixel geometry of assets/images/home-scene.png. */
export const SCENE_SOURCE = { width: 329, height: 323 } as const;
/** Bottom edge of the lake, in source pixels. */
export const LAKE_EDGE_Y = 285;

const BOAT = { x: 147, y: 202, width: 55, height: 20 } as const;
const BOAT_CENTER = { x: 174, y: 213 } as const;

const STARS = [
  { x: 98, y: 32, period: 3400, delay: 0 },
  { x: 123, y: 43, period: 4600, delay: 900 },
  { x: 242, y: 45, period: 3900, delay: 1700 },
  { x: 263, y: 23, period: 5000, delay: 400 },
] as const;

const STAR_SIZE = 5;
const RING = { width: 70, height: 14 } as const;
const RING_COUNT = 3;
const RING_PERIOD = 2400;

type HomeSceneProps = {
  width: number;
  /** 0–1 input level while recording; ignored when `active` is false. */
  level: SharedValue<number>;
  active: boolean;
};

function Star({
  left,
  top,
  period,
  delay,
  animate,
}: {
  left: number;
  top: number;
  period: number;
  delay: number;
  animate: boolean;
}) {
  const theme = useTheme();
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!animate) {
      cancelAnimation(glow);
      glow.value = 0;
      return;
    }
    glow.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: period / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(glow);
  }, [animate, delay, glow, period]);

  const style = useAnimatedStyle(() => ({
    opacity: glow.value * 0.75,
    transform: [{ scale: 0.8 + glow.value * 0.4 }],
  }));

  return (
    <Animated.View
      style={[
        styles.star,
        {
          left: left - STAR_SIZE / 2,
          top: top - STAR_SIZE / 2,
          backgroundColor: theme.card,
          shadowColor: theme.card,
        },
        style,
      ]}
    />
  );
}

function Ring({
  index,
  level,
  active,
  scale,
}: {
  index: number;
  level: SharedValue<number>;
  active: boolean;
  scale: number;
}) {
  const theme = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(progress);
      progress.value = 0;
      return;
    }
    progress.value = withDelay(
      (RING_PERIOD / RING_COUNT) * index,
      withRepeat(
        withTiming(1, { duration: RING_PERIOD, easing: Easing.out(Easing.quad) }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(progress);
  }, [active, index, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const amp = active ? level.value : 0;
    return {
      opacity: active ? (1 - p) * (0.12 + 0.5 * amp) : 0,
      transform: [{ scale: 0.6 + p * (0.8 + amp * 1.4) }],
    };
  });

  const w = RING.width * scale;
  const h = RING.height * scale;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          width: w,
          height: h,
          left: BOAT_CENTER.x * scale - w / 2,
          top: BOAT_CENTER.y * scale - h / 2,
        },
        style,
      ]}>
      <Svg width={w} height={h}>
        <Ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2 - 1}
          ry={h / 2 - 1}
          stroke={theme.card}
          strokeWidth={1}
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

/**
 * Watercolor lake scene: uncropped, edges dissolved into the page,
 * with restrained ambient motion that stops under Reduce Motion.
 */
export function HomeScene({ width, level, active }: HomeSceneProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const scale = width / SCENE_SOURCE.width;
  const height = SCENE_SOURCE.height * scale;
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(bob);
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(bob);
  }, [bob, reduced]);

  const boatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (bob.value - 0.5) * 3 }],
  }));

  const fade = [theme.background, `${theme.background}00`] as const;

  return (
    <View
      style={{ width, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Image
        source={require('@/assets/images/home-scene.png')}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
      />

      {Array.from({ length: RING_COUNT }, (_, i) => (
        <Ring key={i} index={i} level={level} active={active && !reduced} scale={scale} />
      ))}

      <Animated.View
        style={[
          styles.boat,
          {
            left: BOAT.x * scale,
            top: BOAT.y * scale,
            width: BOAT.width * scale,
            height: BOAT.height * scale,
          },
          boatStyle,
        ]}>
        <Image
          source={require('@/assets/images/home-boat.png')}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
        />
      </Animated.View>

      {STARS.map((star) => (
        <Star
          key={`${star.x}-${star.y}`}
          left={star.x * scale}
          top={star.y * scale}
          period={star.period}
          delay={star.delay}
          animate={!reduced}
        />
      ))}

      <LinearGradient colors={fade} style={[styles.fadeTop, { height: height * 0.16 }]} />
      <LinearGradient
        colors={fade}
        start={{ x: 0, y: 1 }}
        end={{ x: 0, y: 0 }}
        style={[styles.fadeBottom, { height: height * 0.2 }]}
      />
      <LinearGradient
        colors={fade}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.fadeLeft, { width: width * 0.12 }]}
      />
      <LinearGradient
        colors={fade}
        start={{ x: 1, y: 0 }}
        end={{ x: 0, y: 0 }}
        style={[styles.fadeRight, { width: width * 0.12 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  boat: {
    position: 'absolute',
  },
  star: {
    position: 'absolute',
    width: STAR_SIZE,
    height: STAR_SIZE,
    borderRadius: STAR_SIZE / 2,
    shadowOpacity: 0.9,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 0 },
  },
  ring: {
    position: 'absolute',
  },
  fadeTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  fadeBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  fadeLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  fadeRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
  },
});
