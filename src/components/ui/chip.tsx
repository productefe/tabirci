import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ChipProps = {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

export function Chip({
  label,
  selected,
  disabled,
  onPress,
  accessibilityLabel,
}: ChipProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled || !onPress}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: MIN_TOUCH - 8,
          backgroundColor: selected ? theme.accentMuted : 'transparent',
          borderColor: selected ? theme.primary : theme.border,
          opacity: isDisabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}>
      <AppText
        variant="label"
        style={{ color: selected ? theme.primary : theme.ink, textTransform: 'capitalize' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

type SegmentProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: SegmentProps<T>) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tablist"
      style={[
        styles.segment,
        { backgroundColor: theme.surface, borderColor: theme.border },
        disabled && { opacity: 0.45 },
      ]}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled: Boolean(disabled) }}
            disabled={disabled}
            hitSlop={HIT_SLOP}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.segmentItem,
              selected && { backgroundColor: theme.surfaceElevated },
              pressed && !disabled && { opacity: 0.85 },
            ]}>
            <AppText variant="label" style={{ color: selected ? theme.ink : theme.mist }}>
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.half,
    gap: Spacing.half,
    minHeight: MIN_TOUCH,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.sm,
    minHeight: MIN_TOUCH - 8,
  },
});
