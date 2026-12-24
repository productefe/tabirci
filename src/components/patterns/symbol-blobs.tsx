import { BlurMask, Canvas, Group, Path, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Easing,
  ReduceMotion,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { DrawingGuard } from '@/components/patterns/drawing-guard';
import { AppText } from '@/components/ui/app-text';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { blobPath, hashSeed, makeRandom, WatercolorWash } from '@/components/watercolor-wash';
import { Motion } from '@/constants/motion';
import { Colors, EmotionWash, Spacing } from '@/constants/theme';
import { blobLayout, type BlobCell, type BlobRow, type SymbolCount } from '@/lib/pattern-count';

const LILAC = EmotionWash.huzur;
/** A wide pale wash and the pigment that settles in it. Dark purple dries to grey on cream. */
const BLOB_COLORS = [
  { wash: LILAC, pigment: LILAC },
  { wash: Colors.secondary, pigment: LILAC },
  { wash: LILAC, pigment: Colors.secondary },
];
/** A lone symbol sits on the left with its name beside it. */
const SINGLE_WIDTH = 120;
const START_SCALE = 0.55;

/** The blobs spread once per app session, not on every visit to the tab. */
let hasSpread = false;

function Blob({
  cell,
  symbolKey,
  progress,
}: {
  cell: BlobCell;
  symbolKey: string;
  progress: SharedValue<number>;
}) {
  const { cx, cy, r } = cell;
  const { wash, pigment } = BLOB_COLORS[cell.index % BLOB_COLORS.length];
  const paths = useMemo(() => {
    const random = makeRandom(hashSeed(symbolKey));
    const outer = blobPath(cx, cy, r * 0.98, random, 13, 0.24);
    const drift = () => (random() - 0.5) * r * 0.36;
    const pool = blobPath(cx + drift(), cy + drift(), r * 0.68, random, 9, 0.36);
    return { outer, pool };
  }, [cx, cy, r, symbolKey]);
  const transform = useDerivedValue(() => [
    { scale: START_SCALE + (1 - START_SCALE) * progress.value },
  ]);

  return (
    <Group origin={vec(cx, cy)} transform={transform} opacity={progress}>
      <Path path={paths.outer} color={wash} opacity={0.38}>
        <BlurMask blur={1.6} style="normal" />
      </Path>
      <Path path={paths.pool} color={pigment} opacity={0.42}>
        <BlurMask blur={r * 0.12} style="normal" />
      </Path>
      {/* Pigment gathers where the wash dries. */}
      <Path path={paths.outer} color={wash} opacity={0.35} style="stroke" strokeWidth={1.4}>
        <BlurMask blur={1} style="normal" />
      </Path>
    </Group>
  );
}

function PlainBlobs({ row, symbols }: { row: BlobRow; symbols: SymbolCount[] }) {
  return row.cells.map(({ index, cx, cy, r }) => (
    <View key={symbols[index].key} style={[styles.plain, { left: cx - r, top: cy - r }]}>
      <WatercolorWash
        size={r * 2}
        color={BLOB_COLORS[index % BLOB_COLORS.length].wash}
        seed={symbols[index].key}
        opacity={0.5}
      />
    </View>
  ));
}

type SymbolBlobsProps = {
  /** Sorted by count; only the first five are drawn. */
  symbols: SymbolCount[];
  width: number;
  onPress: (symbol: SymbolCount) => void;
};

export function SymbolBlobs({ symbols, width, onPress }: SymbolBlobsProps) {
  const single = symbols.length === 1;
  const drawn = single ? SINGLE_WIDTH : width;
  const rows = useMemo(
    () => blobLayout(symbols.map((s) => s.count), drawn),
    [symbols, drawn],
  );
  const progress = useSharedValue(hasSpread ? 1 : 0);

  useEffect(() => {
    if (hasSpread) return;
    hasSpread = true;
    progress.set(
      withTiming(1, {
        duration: Motion.traceReveal,
        easing: Easing.out(Easing.cubic),
        // Jumps straight to the final state when "Reduce Motion" is on.
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [progress]);

  return (
    <View style={styles.rows}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={{ width }}>
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.drawing, { width: drawn, height: row.height }]}>
            <DrawingGuard fallback={<PlainBlobs row={row} symbols={symbols} />}>
              <Canvas style={{ width: drawn, height: row.height }}>
                {row.cells.map((cell) => (
                  <Blob
                    key={symbols[cell.index].key}
                    cell={cell}
                    symbolKey={symbols[cell.index].key}
                    progress={progress}
                  />
                ))}
              </Canvas>
            </DrawingGuard>
          </View>
          <View style={styles.cells}>
            {row.cells.map((cell) => {
              const symbol = symbols[cell.index];
              return (
                <Pressable
                  key={symbol.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${symbol.label}, ${symbol.count} rüyada`}
                  accessibilityHint="Bu sembolün geçtiği rüyaları açar"
                  onPress={() => onPress(symbol)}
                  style={({ pressed }) => [
                    single
                      ? [styles.beside, { width, minHeight: row.height }]
                      : [styles.cell, { width: row.cellWidth, paddingTop: row.height + Spacing.one }],
                    { opacity: pressed ? 0.6 : 1 },
                  ]}>
                  <AppText variant="bodyBold" numberOfLines={2} style={single ? null : styles.centered}>
                    {symbol.label}
                  </AppText>
                  <AppText variant="meta" tone="mist" style={single ? null : styles.centered}>
                    {symbol.count} rüyada
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: Spacing.three },
  drawing: { position: 'absolute', top: 0, left: 0 },
  plain: { position: 'absolute' },
  cells: { flexDirection: 'row' },
  cell: { minHeight: MIN_TOUCH, alignItems: 'center', paddingHorizontal: Spacing.one },
  beside: { justifyContent: 'center', paddingLeft: SINGLE_WIDTH + Spacing.three },
  centered: { textAlign: 'center' },
});
