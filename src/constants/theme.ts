/**
 * Tabirci design tokens — B Suluboya.
 * Single source for color, type, radius, and border. No dark palette.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  text: '#282332',
  background: '#F8F5F0',
  backgroundElement: '#FFFFFF',
  backgroundSelected: '#F1EAF6',
  textSecondary: '#6F6874',

  ink: '#282332',
  mist: '#6F6874',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  card: '#FFFFFF',
  border: '#E6DFD6',
  accent: '#54426B',
  accentMuted: '#F1EAF6',
  accentContrast: '#FFFFFF',
  primary: '#54426B',
  primaryPressed: '#433454',
  secondary: '#B9A5CF',
  secondaryMuted: '#F1EAF6',
  danger: '#A33B32',
  dangerMuted: '#F3DDDA',
  warning: '#A47C49',
  warningMuted: '#F3EAD8',
  gold: '#A47C49',
  overlay: 'rgba(40, 35, 50, 0.4)',
} as const;

/** Calendar watercolor wash per dominant emotion; drawn at ~0.2 opacity. */
export const EmotionWash = {
  huzur: '#9C82C4',
  mutluluk: Colors.gold,
  korku: '#3E2F57',
  kaygı: '#3E2F57',
  nightmare: '#6E2433',
  fallback: Colors.secondary,
} as const;

export function emotionWashColor(emotion: string | null, isNightmare: boolean): string {
  if (isNightmare) return EmotionWash.nightmare;
  switch (emotion) {
    case 'huzur':
    case 'mutluluk':
    case 'korku':
    case 'kaygı':
      return EmotionWash[emotion];
    default:
      return EmotionWash.fallback;
  }
}

export type ThemeColor = keyof typeof Colors;
export type AppTheme = typeof Colors;

export const Fonts = {
  serif: 'Lora_400Regular',
  serifMedium: 'Lora_500Medium',
  serifSemiBold: 'Lora_600SemiBold',
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemiBold: 'DMSans_600SemiBold',
} as const;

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

export const Border = {
  hairline: 1,
} as const;

export const Type = {
  greeting: {
    fontSize: 33,
    lineHeight: 40,
    fontFamily: Fonts.serif,
  },
  prompt: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: Fonts.sans,
  },
  monthHeading: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: Fonts.serifMedium,
  },
  sectionHeading: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: Fonts.serifMedium,
  },
  entryTitle: {
    fontSize: 17,
    lineHeight: 23,
    fontFamily: Fonts.serifMedium,
  },
  dateDay: {
    fontSize: 26,
    lineHeight: 30,
    fontFamily: Fonts.serif,
  },
  dateMonth: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: Fonts.sansMedium,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontFamily: Fonts.serifSemiBold,
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: Fonts.serifSemiBold,
  },
  subtitle: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: Fonts.serifMedium,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: Fonts.sans,
  },
  bodyBold: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: Fonts.sansSemiBold,
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.sans,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.sansSemiBold,
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.sansMedium,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.sansSemiBold,
  },
} as const;

export const BottomTabInset = Platform.select({ ios: 49, android: 56 }) ?? 49;
export const MaxContentWidth = 560;

/** Native + JS splash background */
export const BrandSplash = Colors.background;

/** Placeholder until a credit ledger exists. Not wired to quotas. */
export const CREDIT_PLACEHOLDER = 5;
