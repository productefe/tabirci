import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Border, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SurfaceVariant = 'plain' | 'bordered' | 'emphasized' | 'selected' | 'tint';

type SurfaceProps = PropsWithChildren<{
  variant?: SurfaceVariant;
  style?: ViewProps['style'];
  padded?: boolean;
}>;

/**
 * White card, 1px border, no shadow.
 * plain: no container chrome
 * bordered / emphasized / selected / tint: card chrome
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
    variant === 'selected' || variant === 'tint' ? theme.accentMuted : theme.card;

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: bg,
          borderColor: theme.border,
          borderWidth: Border.hairline,
        },
        padded && styles.padded,
        style,
      ]}>
      {children}
    </View>
  );
}

export const Card = Surface;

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
