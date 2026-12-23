import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DreamListItemProps = {
  title: string;
  preview?: string | null;
  /** Capitalised emotion label, shown as a small pill */
  emotion?: string | null;
  nightmare?: boolean;
  /** Left date column; omit where the date is already shown above the list */
  dateColumn?: { day: string; month: string };
  /** Extra secondary line (e.g. analysis state) */
  meta?: string | null;
  /** Feeling-only rows are distinct but equally valid journal entries */
  entryKind?: 'dream' | 'feeling';
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
};

function SmallPill({ label, color, border }: { label: string; color: string; border: string }) {
  return (
    <View style={[styles.pill, { borderColor: border }]}>
      <AppText variant="meta" style={[styles.pillText, { color }]}>
        {label}
      </AppText>
    </View>
  );
}

/** Journal row: optional fixed date column, serif title, two-line preview, emotion pill. */
export function DreamListItem({
  title,
  preview,
  emotion,
  nightmare,
  dateColumn,
  meta,
  entryKind = 'dream',
  onPress,
  selected,
  disabled,
}: DreamListItemProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);
  const isFeeling = entryKind === 'feeling';
  const a11yDate = dateColumn ? `, ${dateColumn.day} ${dateColumn.month}` : '';
  const a11yTags = [emotion, nightmare ? 'kâbus' : null, meta].filter(Boolean).join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isFeeling ? 'His kaydı' : 'Rüya'}: ${title}${a11yDate}${a11yTags ? `, ${a11yTags}` : ''}`}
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
      {dateColumn ? (
        <View style={styles.dateColumn} accessibilityElementsHidden>
          <Text style={[Type.dateDay, { color: theme.ink }]}>{dateColumn.day}</Text>
          <Text style={[Type.dateMonth, { color: theme.secondary }]}>{dateColumn.month}</Text>
        </View>
      ) : null}

      <View style={styles.body}>
        <Text style={[Type.entryTitle, { color: theme.ink }]} numberOfLines={2}>
          {title}
        </Text>

        {preview ? (
          <AppText variant="caption" tone="mist" numberOfLines={2} style={styles.preview}>
            {preview}
          </AppText>
        ) : null}

        {meta ? (
          <AppText variant="meta" tone="mist" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}

        {emotion || nightmare || isFeeling ? (
          <View style={styles.pills}>
            {emotion ? (
              <SmallPill label={emotion} color={theme.primary} border={theme.secondary} />
            ) : null}
            {nightmare ? (
              <SmallPill label="Kâbus" color={theme.danger} border={theme.danger} />
            ) : null}
            {isFeeling ? (
              <SmallPill label="His" color={theme.gold} border={theme.gold} />
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: 'row',
    gap: Spacing.three,
    borderBottomWidth: Border.hairline,
  },
  dateColumn: {
    width: 44,
    flexShrink: 0,
    alignItems: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  preview: {
    lineHeight: 20,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + Spacing.half,
    marginTop: Spacing.one,
  },
  pill: {
    borderWidth: Border.hairline,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  pillText: {
    fontSize: 12,
    lineHeight: 16,
  },
});
