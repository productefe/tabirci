import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';

/**
 * Native tab bar chrome height (icon + label), excluding home indicator / nav bar.
 * Safe-area bottom is added separately via useSafeAreaInsets().
 */
export const TabBarChromeHeight = Platform.select({ ios: 49, android: 56 }) ?? 49;

/**
 * Bottom content inset so the last scroll item clears the native tab bar
 * on iOS (home indicator) and Android (gesture/nav bar).
 */
export function useTabScreenBottomInset(extra: number = Spacing.three): number {
  const insets = useSafeAreaInsets();
  return TabBarChromeHeight + insets.bottom + extra;
}
