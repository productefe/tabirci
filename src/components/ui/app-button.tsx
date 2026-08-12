import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Motion } from '@/constants/motion';
import { Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export type AppButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: Variant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({
  label,
  variant = 'primary',
  loading,
  disabled,
  style,
  accessibilityLabel,
  ...rest
}: AppButtonProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const isDisabled = Boolean(disabled || loading);

  const bg =
    variant === 'primary'
      ? theme.primary
      : variant === 'secondary'
        ? theme.surfaceElevated
        : variant === 'destructive'
          ? theme.danger
          : 'transparent';

  const textColor =
    variant === 'primary' || variant === 'destructive'
      ? theme.accentContrast
      : variant === 'ghost'
        ? theme.primary
        : theme.ink;

  const borderColor =
    variant === 'secondary' ? theme.border : variant === 'ghost' ? 'transparent' : bg;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor:
            variant === 'primary' && pressed && !isDisabled
              ? theme.primaryPressed
              : bg,
          borderColor,
          opacity: isDisabled ? 0.45 : 1,
          transform: [
            {
              scale:
                pressed && !isDisabled && !reduced ? Motion.pressScale : 1,
            },
          ],
        },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <AppText variant="label" style={{ color: textColor }}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

/** Back-compat */
export const Button = AppButton;

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
  },
});
