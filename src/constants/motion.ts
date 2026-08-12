/**
 * Motion tokens — keep interactions snappy; editorial can breathe longer.
 */

export const Motion = {
  /** Control / section transitions */
  fast: 200,
  /** Soft fade + travel */
  section: 220,
  /** Editorial / lens crossfade */
  editorial: 360,
  /** Selected calendar day */
  selection: 180,
  /** Motif seal entrance */
  seal: 400,
  /** Pattern bar grow */
  bar: 420,
  /** Stagger between ranked bars */
  barStagger: 60,
  /** Dream-trace save reveal */
  traceReveal: 600,
  /** Analysis lens crossfade */
  lens: 200,
  /** Vertical travel for FadeInDown (px) */
  travelY: 7,
  /** Seal entrance travel */
  sealTravelY: 4,
  /** Press scale */
  pressScale: 0.97,
  /** Recording aura cycle (no amplitude available) */
  breath: 1600,
} as const;
