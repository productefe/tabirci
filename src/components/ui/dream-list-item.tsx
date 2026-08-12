import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DreamListItemProps = {
  title: string;
  date: string;
  meta?: string;
  preview?: string | null;
  /** Feeling-only rows are distinct but equally valid journal entries */
  entryKind?: 'dream' | 'feeling';
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
};

/**
 * Journal archive / day list row.
 * Date never clips (own row, flexShrink: 0). No cramped right-edge numbers.
 * Feeling entries stay distinct via badge only — same title typography as dreams.
 */
export function DreamListItem({
  title,
  date,
  meta,
  preview,
  entryKind = 'dream',
  onPress,
  selected,
  disabled,
}: DreamListItemProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);
  const isFeeling = entryKind === 'feeling';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isFeeling ? 'His kaydı' : 'Rüya'}: ${title}, ${date}${meta ? `, ${meta}` : ''}`}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled || !onPress}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: theme.border,
          backgroundColor: selected ? theme.accentMuted : 'transparent',
          opacity: isDisabled ? 0.45 : pressed ? 0.82 : 1,
        },
      ]}>
      <View style={styles.top}>
        <AppText variant="meta" tone="mist" style={styles.date} numberOfLines={1}>
          {date}
        </AppText>
        {isFeeling ? (
          <View
            style={[
              styles.badge,
              { borderColor: theme.warning, backgroundColor: theme.warningMuted },
            ]}>
            <AppText variant="meta" style={{ color: theme.warning }}>
              His
            </AppText>
          </View>
        ) : null}
      </View>

      <AppText variant="dreamTitle" style={styles.title} numberOfLines={2}>
        {title}
      </AppText>

      {meta ? (
        <AppText variant="meta" tone="mist" numberOfLines={2} style={styles.meta}>
          {meta}
        </AppText>
      ) : null}

      {preview ? (
        <AppText variant="caption" tone="mist" numberOfLines={2} style={styles.preview}>
          {preview}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  date: {
    flexShrink: 0,
  },
  badge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  title: {
    flexShrink: 1,
    minWidth: 0,
  },
  meta: {
    flexShrink: 1,
  },
  preview: {
    marginTop: Spacing.half,
    lineHeight: 20,
  },
});
