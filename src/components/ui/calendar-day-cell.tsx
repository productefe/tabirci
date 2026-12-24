import { Pressable, StyleSheet, View } from 'react-native';

import { Pearl } from '@/components/pearl';
import { WatercolorWash } from '@/components/watercolor-wash';
import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CalendarDayMarker = {
  /** Wash colour from the day's dominant emotion */
  washColor: string;
  isNightmare: boolean;
  isFeelingOnly: boolean;
  count: number;
};

type CalendarDayCellProps = {
  dateKey: string;
  day: number;
  size: number;
  isToday?: boolean;
  marker?: CalendarDayMarker | null;
  /** Marked as a dreamless night; an entry on the same day hides it. */
  dreamless?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

const WASH_OPACITY = 0.22;
const PEARL = 8;

function markerSummary(marker?: CalendarDayMarker | null, dreamless?: boolean): string {
  if (!marker) return dreamless ? 'rüyasız gece' : 'kayıt yok';
  const parts: string[] = [];
  if (marker.isNightmare) parts.push('kâbus');
  else if (marker.isFeelingOnly) parts.push('sadece his');
  else parts.push('rüya');
  if (marker.count > 1) parts.push(`${marker.count} kayıt`);
  return parts.join(', ');
}

/** Number-only day; today = thin ring, selected = filled disc, entries = watercolor wash. */
export function CalendarDayCell({
  dateKey,
  day,
  size,
  isToday,
  marker,
  dreamless,
  selected,
  disabled,
  onPress,
}: CalendarDayCellProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);
  const height = Math.max(size, MIN_TOUCH - 4);
  const disc = Math.min(size, height) * 0.74;
  const wash = Math.min(size, height) * 0.98;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Gün ${day}, ${markerSummary(marker, dreamless)}${isToday ? ', bugün' : ''}`}
      accessibilityState={{ disabled: isDisabled, selected: Boolean(selected) }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        { width: size, height, opacity: isDisabled ? 0.32 : pressed ? 0.72 : 1 },
      ]}>
      {marker ? (
        <View style={styles.center} accessibilityElementsHidden>
          <WatercolorWash
            size={wash}
            color={marker.washColor}
            seed={dateKey}
            opacity={WASH_OPACITY}
          />
        </View>
      ) : null}
      <View
        style={[
          styles.disc,
          {
            width: disc,
            height: disc,
            backgroundColor: selected ? theme.primary : 'transparent',
            borderColor: selected || isToday ? theme.primary : 'transparent',
          },
        ]}>
        <AppText
          variant="label"
          style={{ color: selected ? theme.accentContrast : theme.ink }}>
          {day}
        </AppText>
      </View>
      {dreamless && !marker ? (
        <View style={styles.pearl} pointerEvents="none">
          <Pearl kind="dreamless" size={PEARL} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pearl: { position: 'absolute', bottom: 0 },
  disc: {
    borderRadius: Radius.full,
    borderWidth: Border.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
