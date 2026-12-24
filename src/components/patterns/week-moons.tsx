import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { weekLabel, type RecentPatterns } from '@/lib/pattern-count';

const MOON = 14;

function formatStreak(streak: number): string {
  return streak > 0 ? `${streak} günlük seri` : 'Seri yok — bugün bir kayıtla başla';
}

/** Last seven days, oldest first: a full moon for a day with an entry, a ring without. */
export function WeekMoons({ week, streak }: { week: RecentPatterns['week']; streak: number }) {
  const theme = useTheme();
  const streakText = formatStreak(streak);
  return (
    <View accessible accessibilityLabel={`${weekLabel(week)}. ${streakText}`} style={styles.row}>
      <View style={styles.moons}>
        {week.map((day) => (
          <View
            key={day.date}
            style={[
              styles.moon,
              {
                borderColor: day.filled ? theme.primary : theme.mist,
                backgroundColor: day.filled ? theme.primary : 'transparent',
              },
            ]}
          />
        ))}
      </View>
      <AppText variant="caption" tone="mist" style={styles.streak}>
        {streakText}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.three,
    rowGap: Spacing.two,
  },
  moons: { flexDirection: 'row', gap: Spacing.two },
  moon: { width: MOON, height: MOON, borderRadius: Radius.full, borderWidth: 1 },
  streak: { flexShrink: 1 },
});
