import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Icon, type AppIconName } from '@/components/ui/icon';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SymbolChipProps = {
  label: string;
  icon?: AppIconName;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function SymbolChip({
  label,
  icon,
  selected,
  disabled,
  onPress,
}: SymbolChipProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled || !onPress}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.accentMuted : 'transparent',
          borderColor: selected ? theme.primary : theme.border,
          opacity: isDisabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}>
      {icon ? (
        <Icon name={icon} size={14} color={selected ? theme.primary : theme.mist} />
      ) : null}
      <AppText variant="label" style={{ color: selected ? theme.primary : theme.ink }}>
        {label}
      </AppText>
    </Pressable>
  );
}

type EmotionChipProps = {
  emotion: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function EmotionChip({
  emotion,
  selected,
  disabled,
  onPress,
}: EmotionChipProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={emotion}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled || !onPress}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.emotion,
        {
          backgroundColor: selected ? theme.accentMuted : 'transparent',
          borderColor: selected ? theme.primary : theme.border,
          opacity: isDisabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}>
      <View style={[styles.dot, { backgroundColor: selected ? theme.primary : theme.mist }]} />
      <AppText
        variant="label"
        style={{
          color: selected ? theme.primary : theme.ink,
          textTransform: 'capitalize',
        }}>
        {emotion}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    minHeight: MIN_TOUCH - 8,
  },
  emotion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    minHeight: MIN_TOUCH - 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
