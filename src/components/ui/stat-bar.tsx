import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type StatBarProps = {
  label: string;
  count: number;
  max: number;
  /** Emphasize top-ranked rows slightly */
  emphasized?: boolean;
  /** Kept for API compatibility; stagger unused while motion is stubbed. */
  index?: number;
  animateKey?: string | number;
};

export function StatBar({ label, count, max, emphasized }: StatBarProps) {
  const theme = useTheme();
  const widthPct = max > 0 ? Math.max(6, Math.round((count / max) * 100)) : 6;

  return (
    <View
      style={[styles.row, emphasized && styles.emphasized]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${count}`}>
      <View style={styles.labelWrap}>
        <AppText variant="meta" style={styles.label} numberOfLines={2}>
          {label}
        </AppText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${widthPct}%`,
              backgroundColor: emphasized ? theme.primary : theme.secondary,
              opacity: emphasized ? 1 : 0.85,
            },
          ]}
        />
      </View>
      <AppText variant="meta" tone="mist" style={styles.count}>
        {count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 28,
  },
  emphasized: {
    minHeight: 32,
  },
  labelWrap: {
    width: 100,
    flexShrink: 0,
  },
  label: {
    width: '100%',
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: Radius.sm,
  },
  count: {
    minWidth: 28,
    textAlign: 'right',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
});
