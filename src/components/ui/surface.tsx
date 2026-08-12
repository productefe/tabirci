import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SurfaceVariant = 'plain' | 'bordered' | 'emphasized' | 'selected' | 'tint';

type SurfaceProps = PropsWithChildren<{
  variant?: SurfaceVariant;
  style?: ViewProps['style'];
  padded?: boolean;
}>;

/**
 * Multiple surface treatments — not every section needs a beige card.
 * plain: no container chrome
 * bordered: hairline border, transparent fill
 * emphasized: soft elevated fill + border
 * selected: accent-muted tint
 * tint: very light accent wash
 */
export function Surface({
  children,
  variant = 'plain',
  style,
  padded = false,
}: SurfaceProps) {
  const theme = useTheme();

  if (variant === 'plain') {
    return (
      <View style={[padded && styles.padded, style]}>{children}</View>
    );
  }

  const bg =
    variant === 'emphasized'
      ? theme.surfaceElevated
      : variant === 'selected'
        ? theme.accentMuted
        : variant === 'tint'
          ? theme.accentMuted
          : 'transparent';

  const border =
    variant === 'bordered' || variant === 'emphasized' || variant === 'selected'
      ? theme.border
      : 'transparent';

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: bg,
          borderColor: border,
          borderWidth: variant === 'tint' ? 0 : StyleSheet.hairlineWidth,
        },
        padded && styles.padded,
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  padded: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
