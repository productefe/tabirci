import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CalendarDayMarker = {
  hasDream?: boolean;
  isNightmare?: boolean;
  isFeelingOnly?: boolean;
  multiple?: boolean;
};

type CalendarDayCellProps = {
  day: number;
  size: number;
  isToday?: boolean;
  marker?: CalendarDayMarker | null;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

function markerSummary(marker?: CalendarDayMarker | null): string {
  if (!marker?.hasDream) return 'kayıt yok';
  const parts: string[] = [];
  if (marker.isNightmare) parts.push('kâbus');
  else if (marker.isFeelingOnly) parts.push('sadece his');
  else parts.push('rüya');
  if (marker.multiple) parts.push('birden fazla kayıt');
  return parts.join(', ');
}

/**
 * Calendar day — selection/today via border + fill; category via shape + color
 * (color is never the only signal). Static chrome while Reanimated is stubbed.
 */
export function CalendarDayCell({
  day,
  size,
  isToday,
  marker,
  selected,
  disabled,
  onPress,
}: CalendarDayCellProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);
  const idleBg = isToday ? theme.surface : 'transparent';
  const idleBorder = isToday ? theme.primary : theme.border;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Gün ${day}, ${markerSummary(marker)}${isToday ? ', bugün' : ''}`}
      accessibilityState={{
        disabled: isDisabled,
        selected: Boolean(selected),
      }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: size,
          height: Math.max(size, MIN_TOUCH - 8),
          opacity: isDisabled ? 0.32 : pressed ? 0.72 : 1,
        },
      ]}>
      <View
        style={[
          styles.cell,
          {
            backgroundColor: selected ? theme.accentMuted : idleBg,
            borderColor: selected ? theme.ink : idleBorder,
            borderWidth: selected || isToday ? 1.5 : StyleSheet.hairlineWidth,
          },
        ]}>
        <AppText
          variant="label"
          style={{
            color: theme.ink,
            fontWeight: selected || isToday ? '700' : '500',
          }}>
          {day}
        </AppText>
        {marker?.hasDream ? (
          <View style={styles.marks} accessibilityElementsHidden>
            {marker.isNightmare ? (
              <View
                style={[
                  styles.diamond,
                  { backgroundColor: theme.danger, borderColor: theme.danger },
                ]}
              />
            ) : marker.isFeelingOnly ? (
              <View style={[styles.ring, { borderColor: theme.warning }]} />
            ) : (
              <View style={[styles.dot, { backgroundColor: theme.secondary }]} />
            )}
            {marker.multiple ? (
              <AppText variant="meta" tone="mist" style={styles.multi}>
                ··
              </AppText>
            ) : null}
          </View>
        ) : (
          <View style={styles.marksPlaceholder} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  marks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 8,
  },
  marksPlaceholder: {
    height: 8,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  ring: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  diamond: {
    width: 5,
    height: 5,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  multi: {
    fontSize: 9,
    lineHeight: 10,
    marginLeft: 1,
  },
});
