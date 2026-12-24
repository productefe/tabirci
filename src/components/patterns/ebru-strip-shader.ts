/** Must match the array sizes in the shader (and EMOTION_SEGMENTS). */
export const STRIP_SLOTS = 6;

/**
 * Side-by-side colours whose borders are dragged by noise until they bleed
 * into each other. `u_edges` are cumulative shares (0..1); unused edges sit at 2.
 */
export const EBRU_STRIP_SKSL = `
uniform float2 u_res;
uniform float u_edges[5];
uniform float3 u_colors[6];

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
  for (int i = 0; i < 2; i++) {
    v += a * noise(p);
    p = p * 2.03 + float2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

half4 main(float2 xy) {
  float2 p = xy / u_res.y;
  float2 q = float2(fbm(p * 1.3), fbm(p * 1.3 + float2(5.2, 1.3)));
  float w = fbm(p * 1.5 + 2.6 * q);

  float h = u_res.y / u_res.x;
  float x = xy.x / u_res.x + (w - 0.375) * 1.5 * h;
  float soft = 0.2 * h;

  float3 col = u_colors[0];
  for (int i = 0; i < 5; i++) {
    col = mix(col, u_colors[i + 1], smoothstep(u_edges[i] - soft, u_edges[i] + soft, x));
  }

  // Pale combed veins, so each colour reads as paint rather than a flat bar.
  float vein = 0.5 + 0.5 * sin(w * 34.0 + q.x * 9.0);
  col = mix(col, float3(0.996, 0.992, 0.984), 0.12 + 0.26 * smoothstep(0.35, 1.0, vein));
  return half4(half3(col), 1.0);
}
`;

export function hexToRgb(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export function stripUniforms(counts: number[], colors: string[], width: number, height: number) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  let sum = 0;
  const edges = Array.from({ length: STRIP_SLOTS - 1 }, (_, i) => {
    if (i >= counts.length - 1) return 2;
    sum += counts[i];
    return sum / total;
  });
  const slots = Array.from({ length: STRIP_SLOTS }, (_, i) =>
    hexToRgb(colors[Math.min(i, colors.length - 1)]),
  );
  return { u_res: [width, height], u_edges: edges, u_colors: slots.flat() };
}
