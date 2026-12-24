import { useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';

type WatercolorWashProps = {
  size: number;
  color: string;
  /** Any stable string (e.g. ISO date); same seed → same shape. */
  seed: string;
  opacity?: number;
};

export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 — tiny deterministic PRNG. */
export function makeRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Closed Catmull-Rom spline through jittered polar points → SVG path. */
export function blobPath(
  cx: number,
  cy: number,
  radius: number,
  random: () => number,
  points: number,
  wobble: number,
): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2 + (random() - 0.5) * (Math.PI / points);
    const r = radius * (1 - wobble + random() * wobble);
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return `${d} Z`;
}

/**
 * Soft, irregular watercolor stain: a wide pale wash plus a smaller,
 * offset pool where pigment would settle.
 */
export function WatercolorWash({ size, color, seed, opacity = 0.2 }: WatercolorWashProps) {
  const paths = useMemo(() => {
    const random = makeRandom(hashSeed(seed));
    const c = size / 2;
    const outer = blobPath(c, c, size * 0.46, random, 9, 0.22);
    const ox = c + (random() - 0.5) * size * 0.12;
    const oy = c + (random() - 0.5) * size * 0.12;
    const inner = blobPath(ox, oy, size * 0.3, random, 7, 0.3);
    return { outer, inner };
  }, [seed, size]);

  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Path d={paths.outer} fill={color} opacity={opacity * 0.8} />
      <Path d={paths.inner} fill={color} opacity={opacity * 0.45} />
    </Svg>
  );
}
