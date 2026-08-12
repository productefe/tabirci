/**
 * Tabirci design tokens — warm editorial dream journal.
 * Plum primary · sage secondary · antique gold rare.
 */

import '@/global.css';

import { Platform } from 'react-native';

/** Brand primitives (light reference) */
export const Brand = {
  plum: '#66506F',
  plumPressed: '#493650',
  plumSoft: '#E9DFEB',
  sage: '#6F8978',
  sageSoft: '#E1E9E2',
  gold: '#A98449',
  paper: '#F6F1E8',
  ink: '#192033',
} as const;

const light = {
  // Core (legacy keys kept for compatibility)
  text: Brand.ink,
  background: Brand.paper,
  backgroundElement: '#EFE8DC',
  backgroundSelected: Brand.plumSoft,
  textSecondary: '#5C5668',

  // Semantic
  ink: Brand.ink,
  mist: '#5C5668',
  surface: '#EFE8DC',
  surfaceElevated: '#FFFBF5',
  border: '#D4CBBE',
  /** Plum — primary brand / main actions (not system blue) */
  accent: Brand.plum,
  accentMuted: Brand.plumSoft,
  accentContrast: Brand.paper,
  primary: Brand.plum,
  primaryPressed: Brand.plumPressed,
  /** Sage — calm metadata / secondary accents */
  secondary: Brand.sage,
  secondaryMuted: Brand.sageSoft,
  danger: '#A33B32',
  dangerMuted: '#F3DDDA',
  /** Antique gold — rare highlight / warning only */
  warning: Brand.gold,
  warningMuted: '#F3EAD8',
  gold: Brand.gold,
  overlay: 'rgba(25, 32, 51, 0.4)',
} as const;

const dark = {
  text: '#EDE6DF',
  background: '#14121A',
  backgroundElement: '#1E1B24',
  backgroundSelected: '#2A2430',
  textSecondary: '#A39AAB',

  ink: '#EDE6DF',
  mist: '#A39AAB',
  surface: '#1E1B24',
  surfaceElevated: '#282430',
  border: '#3A3542',
  accent: '#A890B0',
  accentMuted: '#2A2430',
  accentContrast: '#14121A',
  primary: '#A890B0',
  primaryPressed: '#7A687F',
  secondary: '#8FA898',
  secondaryMuted: '#243028',
  danger: '#E07A72',
  dangerMuted: '#3D2422',
  warning: '#C4A574',
  warningMuted: '#3A3226',
  gold: '#C4A574',
  overlay: 'rgba(0, 0, 0, 0.55)',
} as const;

export const Colors = {
  light,
  dark,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type AppTheme = (typeof Colors)[keyof typeof Colors];

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

export const Type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '600' as const },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '600' as const },
  subtitle: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const },
  bodyBold: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: '700' as const },
} as const;

export const BottomTabInset = Platform.select({ ios: 49, android: 56 }) ?? 49;
export const MaxContentWidth = 560;

/** Splash / brand atmospheric (plum, not Expo blue) */
export const BrandSplash = Brand.plum;
