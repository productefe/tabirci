import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type AppIconName } from '@/components/ui/icon';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Restrained header action — replaces floating bright-blue settings FAB.
 * Subtle rounded-square tinted surface, theme-aware, ≥44×44.
 */
type HeaderActionProps = Omit<PressableProps, 'children' | 'style'> & {
  icon?: AppIconName;
  accessibilityLabel: string;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function HeaderAction({
  icon = 'settings',
  accessibilityLabel,
  selected,
  disabled,
  style,
  ...rest
}: HeaderActionProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: selected ? theme.accentMuted : theme.surfaceElevated,
          borderColor: theme.border,
          opacity: isDisabled ? 0.4 : pressed ? 0.8 : 1,
        },
        style,
      ]}
      {...rest}>
      <Icon name={icon} size={18} color={theme.ink} />
    </Pressable>
  );
}

/** Alias */
export const SettingsButton = HeaderAction;

const styles = StyleSheet.create({
  base: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
