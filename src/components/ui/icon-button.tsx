import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type AppIconName } from '@/components/ui/icon';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: AppIconName;
  accessibilityLabel: string;
  size?: number;
  tinted?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({
  icon,
  accessibilityLabel,
  size = 20,
  tinted = true,
  selected,
  disabled,
  style,
  ...rest
}: IconButtonProps) {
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
          backgroundColor: tinted
            ? selected
              ? theme.accentMuted
              : theme.surface
            : 'transparent',
          borderColor: tinted ? theme.border : 'transparent',
          opacity: isDisabled ? 0.4 : pressed ? 0.75 : 1,
        },
        style,
      ]}
      {...rest}>
      <Icon name={icon} size={size} color={selected ? theme.primary : theme.ink} />
    </Pressable>
  );
}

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
