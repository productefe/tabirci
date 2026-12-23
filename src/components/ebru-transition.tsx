import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const COVER_MS = 700;
const REVEAL_MS = 600;
const REDUCED_TOTAL_MS = 250;
/** Lets the destination screen mount before the paint starts to part. */
const REVEAL_DELAY_MS = 60;
/** On ≥3x screens the fluid reads the same at half resolution, for half the fragment cost. */
const RENDER_SCALE = PixelRatio.get() >= 3 ? 0.5 : 1;

// Palette: #F8F5F0 ground, #54426B plum, #B9A5CF lilac, #A47C49 gold, paper white.
const EBRU_SKSL = `
uniform float2 u_res;
uniform float u_time;
uniform float u_cover;
uniform float u_dissolve;

const half3 GROUND = half3(0.973, 0.961, 0.941);
const half3 PAPER = half3(0.996, 0.992, 0.984);
const half3 PLUM = half3(0.329, 0.259, 0.420);
const half3 LILAC = half3(0.725, 0.647, 0.812);
const half3 GOLD = half3(0.643, 0.486, 0.286);

float hash(float2 p) {
  p = fract(p * float2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1.0, 0.0)), u.x),
             mix(hash(i + float2(0.0, 1.0)), hash(i + float2(1.0, 1.0)), u.x), u.y);
}

float fbm(float2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + float2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// Cyclic ebru bands; palette(0) == palette(1) so fract() never seams.
half3 palette(float k) {
  half3 c = GROUND;
  c = mix(c, LILAC, smoothstep(0.14, 0.26, k));
  c = mix(c, PLUM, smoothstep(0.44, 0.56, k));
  c = mix(c, PAPER, smoothstep(0.66, 0.74, k));
  c = mix(c, GOLD, smoothstep(0.82, 0.88, k) * 0.85);
  c = mix(c, GROUND, smoothstep(0.93, 1.0, k));
  return c;
}

half4 main(float2 xy) {
  float2 uv = xy / u_res.y;
  float2 c = float2(0.5 * u_res.x / u_res.y, 0.5);
  float2 d = uv - c;
  float r = length(d);
  float t = u_time;

  // Girdap: rotation that tightens toward the centre and drifts with time.
  float ang = 2.4 * exp(-r * 2.2) + 0.12 * t;
  float s = sin(ang);
  float co = cos(ang);
  float2 p = float2(co * d.x - s * d.y, s * d.x + co * d.y);

  // Tarak: fine comb drag across the bath.
  p.x += 0.035 * sin(p.y * 24.0 + t * 0.5);

  // Domain-warped pigment field.
  float2 q = float2(fbm(p * 3.0 + t * 0.05), fbm(p * 3.0 + float2(5.2, 1.3) - t * 0.04));
  float2 w = float2(fbm(p * 3.0 + 3.0 * q + float2(1.7, 9.2) + t * 0.06),
                    fbm(p * 3.0 + 3.0 * q + float2(8.3, 2.8)));
  float f = fbm(p * 2.5 + 3.5 * w);

  half3 col = palette(fract(f * 2.4 + w.x * 1.3 + q.y * 0.6));

  // Cover: a soft, noise-fringed front spreading from the centre.
  float maxR = length(c) + 0.3;
  float front = u_cover * maxR;
  float fringe = (fbm(d * 4.0 + t * 0.1) - 0.5) * 0.22;
  float covered = 1.0 - smoothstep(front - 0.1, front + 0.02, r + fringe);

  // Reveal: paint parts into drifting islands and thins away.
  float th = mix(-0.15, 1.15, u_dissolve);
  float alive = smoothstep(th - 0.08, th + 0.08, fbm(p * 3.2 + w * 1.5 + 11.0));

  float a = covered * alive;
  return half4(col * a, a);
}
`;

const ebruEffect = Skia.RuntimeEffect.Make(EBRU_SKSL);

type EbruPhase = 'idle' | 'active';

type EbruContextValue = {
  /** Starts covering; resolves once the screen is fully painted over. */
  cover: () => Promise<void>;
  /** Parts the paint to reveal whatever is now underneath. */
  reveal: () => void;
};

const EbruContext = createContext<EbruContextValue | null>(null);

export function useEbruTransition(): EbruContextValue {
  const ctx = useContext(EbruContext);
  if (!ctx) throw new Error('useEbruTransition must be used inside EbruTransitionProvider');
  return ctx;
}

function EbruCanvas({
  time,
  cover,
  dissolve,
}: {
  time: SharedValue<number>;
  cover: SharedValue<number>;
  dissolve: SharedValue<number>;
}) {
  const { width, height } = useWindowDimensions();
  const w = width * RENDER_SCALE;
  const h = height * RENDER_SCALE;

  const uniforms = useDerivedValue(() => ({
    u_res: [w, h],
    u_time: time.value,
    u_cover: cover.value,
    u_dissolve: dissolve.value,
  }));

  if (!ebruEffect) return null;

  return (
    <Canvas
      style={{
        width: w,
        height: h,
        transform: [
          { translateX: (width - w) / 2 },
          { translateY: (height - h) / 2 },
          { scale: 1 / RENDER_SCALE },
        ],
      }}>
      <Fill>
        <Shader source={ebruEffect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

/** Full-screen ebru overlay above the navigator; drive it with `useEbruTransition`. */
export function EbruTransitionProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<EbruPhase>('idle');
  const time = useSharedValue(0);
  const cover = useSharedValue(0);
  const dissolve = useSharedValue(0);
  const fade = useSharedValue(0);
  const coverResolver = useRef<(() => void) | null>(null);

  const resolveCover = useCallback(() => {
    coverResolver.current?.();
    coverResolver.current = null;
  }, []);

  const finish = useCallback(() => {
    cancelAnimation(time);
    setPhase('idle');
  }, [time]);

  const coverFn = useCallback(() => {
    return new Promise<void>((resolve) => {
      coverResolver.current = resolve;
      setPhase('active');
      if (reduced) {
        fade.set(0);
        fade.set(
          withTiming(1, { duration: REDUCED_TOTAL_MS / 2 }, (done) => {
            if (done) scheduleOnRN(resolveCover);
          }),
        );
        return;
      }
      dissolve.set(0);
      cover.set(0);
      time.set(0);
      time.set(withRepeat(withTiming(60, { duration: 60_000, easing: Easing.linear }), -1, false));
      cover.set(
        withTiming(1, { duration: COVER_MS, easing: Easing.inOut(Easing.quad) }, (done) => {
          if (done) scheduleOnRN(resolveCover);
        }),
      );
    });
  }, [cover, dissolve, fade, reduced, resolveCover, time]);

  const reveal = useCallback(() => {
    resolveCover();
    if (reduced) {
      fade.set(
        withTiming(0, { duration: REDUCED_TOTAL_MS / 2 }, (done) => {
          if (done) scheduleOnRN(finish);
        }),
      );
      return;
    }
    setTimeout(() => {
      dissolve.set(
        withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.quad) }, (done) => {
          if (done) scheduleOnRN(finish);
        }),
      );
    }, REVEAL_DELAY_MS);
  }, [dissolve, fade, finish, reduced, resolveCover]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const value = useMemo(() => ({ cover: coverFn, reveal }), [coverFn, reveal]);

  return (
    <EbruContext.Provider value={value}>
      {children}
      {phase === 'active' ? (
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="auto"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {reduced ? (
            <Animated.View
              style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }, fadeStyle]}
            />
          ) : (
            <EbruCanvas time={time} cover={cover} dissolve={dissolve} />
          )}
        </View>
      ) : null}
    </EbruContext.Provider>
  );
}
