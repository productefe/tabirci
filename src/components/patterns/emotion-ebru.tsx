import { Canvas, Fill, Shader, Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { DrawingGuard } from '@/components/patterns/drawing-guard';
import { EBRU_STRIP_SKSL, stripUniforms } from '@/components/patterns/ebru-strip-shader';
import { AppText } from '@/components/ui/app-text';
import { Colors, emotionWashColor, EmotionWash, Radius, Spacing } from '@/constants/theme';
import { distinctColors, emotionSegments, type EmotionCount } from '@/lib/pattern-count';

const STRIP_HEIGHT = 48;
const DOT = 10;

/** Theme colours handed out when an emotion's own calendar colour is already taken. */
const COLOR_POOL = [
  Colors.secondary,
  EmotionWash.huzur,
  Colors.gold,
  EmotionWash.nightmare,
  EmotionWash.korku,
  Colors.mist,
  Colors.danger,
  Colors.primary,
];

function compileStrip(): SkRuntimeEffect | null {
  try {
    return Skia.RuntimeEffect.Make(EBRU_STRIP_SKSL);
  } catch (error) {
    console.warn('emotion strip shader', error);
    return null;
  }
}

const stripEffect = compileStrip();

type Segment = EmotionCount & { color: string };

function PlainStrip({ segments }: { segments: Segment[] }) {
  return (
    <View style={styles.plain}>
      {segments.map((s) => (
        <View key={s.key} style={{ flex: s.count, backgroundColor: s.color }} />
      ))}
    </View>
  );
}

function EbruStrip({ segments, width }: { segments: Segment[]; width: number }) {
  const uniforms = useMemo(
    () =>
      stripUniforms(
        segments.map((s) => s.count),
        segments.map((s) => s.color),
        width,
        STRIP_HEIGHT,
      ),
    [segments, width],
  );
  if (!stripEffect) return <PlainStrip segments={segments} />;
  return (
    <Canvas style={{ width, height: STRIP_HEIGHT }}>
      <Fill>
        <Shader source={stripEffect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

/** One marbled strip split by emotion counts; the legend carries the actual numbers. */
export function EmotionEbru({ emotions, width }: { emotions: EmotionCount[]; width: number }) {
  const segments = useMemo<Segment[]>(() => {
    const items = emotionSegments(emotions);
    const colors = distinctColors(
      items.map((e) => emotionWashColor(e.key, false)),
      COLOR_POOL,
    );
    return items.map((e, i) => ({ ...e, color: colors[i] }));
  }, [emotions]);

  return (
    <View style={styles.wrap}>
      <View
        style={[styles.strip, { width }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <DrawingGuard fallback={<PlainStrip segments={segments} />}>
          <EbruStrip segments={segments} width={width} />
        </DrawingGuard>
      </View>
      <View style={styles.legend}>
        {segments.map((s) => (
          <View
            key={s.key}
            accessible
            accessibilityLabel={`${s.label}, ${s.count}`}
            style={styles.item}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <AppText variant="caption">{s.label}</AppText>
            <AppText variant="caption" tone="mist">
              {s.count}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  strip: { height: STRIP_HEIGHT, borderRadius: Radius.md, overflow: 'hidden' },
  plain: { flex: 1, flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.two },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: DOT, height: DOT, borderRadius: Radius.full },
});
