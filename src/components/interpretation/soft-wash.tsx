import { BlurMask, Canvas, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';

import { DrawingGuard } from '@/components/patterns/drawing-guard';
import { blobPath, hashSeed, makeRandom } from '@/components/watercolor-wash';

type SoftWashProps = {
  size: number;
  color: string;
  /** Same seed → same shape. */
  seed: string;
  opacity: number;
};

/** Radius, blur and strength of each thin layer, relative to the size. */
const LAYERS = [
  { radius: 0.34, blur: 0.055, strength: 0.4 },
  { radius: 0.27, blur: 0.04, strength: 0.35 },
  { radius: 0.18, blur: 0.045, strength: 0.35 },
];

/** Watercolor stain without a visible outline, faint enough to sit behind text. */
export function SoftWash({ size, color, seed, opacity }: SoftWashProps) {
  const paths = useMemo(() => {
    const random = makeRandom(hashSeed(seed));
    const drift = () => size / 2 + (random() - 0.5) * size * 0.12;
    return LAYERS.map(({ radius }) => blobPath(drift(), drift(), size * radius, random, 11, 0.28));
  }, [seed, size]);

  return (
    <DrawingGuard fallback={null}>
      <Canvas style={{ width: size, height: size }} pointerEvents="none">
        {LAYERS.map((layer, index) => (
          <Path key={index} path={paths[index]} color={color} opacity={opacity * layer.strength}>
            <BlurMask blur={size * layer.blur} style="normal" />
          </Path>
        ))}
      </Canvas>
    </DrawingGuard>
  );
}
