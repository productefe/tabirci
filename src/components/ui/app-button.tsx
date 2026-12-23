import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Icon, type AppIconName } from '@/components/ui/icon';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Motion } from '@/constants/motion';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'icon' | 'mic' | 'pill';

export type AppButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label?: string;
  variant?: Variant;
  loading?: boolean;
  icon?: AppIconName;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({
  label,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
  accessibilityLabel,
  ...rest
}: AppButtonProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const isDisabled = Boolean(disabled || loading);
  const isIcon = variant === 'icon' || variant === 'mic';

  const bg =
    variant === 'primary' || variant === 'mic'
      ? theme.primary
      : variant === 'secondary'
        ? theme.card
        : variant === 'destructive'
          ? theme.danger
          : 'transparent';

  const textColor =
    variant === 'primary' || variant === 'destructive' || variant === 'mic'
      ? theme.accentContrast
      : variant === 'ghost' || variant === 'pill'
        ? theme.primary
        : theme.ink;

  const borderColor =
    variant === 'secondary' || variant === 'icon'
      ? theme.border
      : variant === 'pill'
        ? theme.secondary
        : variant === 'ghost'
          ? 'transparent'
          : bg;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label ?? icon ?? 'Düğme'}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [
        styles.base,
        isIcon && styles.icon,
        variant === 'mic' && styles.mic,
        variant === 'pill' && styles.pill,
        {
          backgroundColor:
            (variant === 'primary' || variant === 'mic') && pressed && !isDisabled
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
      ) : isIcon && icon ? (
        <Icon name={icon} size={variant === 'mic' ? 28 : 20} color={textColor} />
      ) : icon ? (
        <View style={styles.row}>
          <Icon name={icon} size={15} color={textColor} />
          <AppText variant="label" style={{ color: textColor }}>
            {label}
          </AppText>
        </View>
      ) : (
        <AppText variant="label" style={{ color: textColor }}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

export const Button = AppButton;

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH,
    borderRadius: Radius.md,
    borderWidth: Border.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
  },
  icon: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: 'transparent',
  },
  mic: {
    width: 88,
    height: 88,
    minHeight: 88,
    borderRadius: Radius.full,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
  },
  pill: {
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
