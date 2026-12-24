import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { WatercolorWash } from '@/components/watercolor-wash';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Featured } from '@/lib/pattern-count';

const WASH = 300;

/** The screen's single accent: one serif sentence on a pale wash. */
export function FeaturedCard({ card }: { card: Featured }) {
  const theme = useTheme();
  return (
    <View
      accessible
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.wash} pointerEvents="none">
        <WatercolorWash size={WASH} color={theme.secondary} seed="desenler" opacity={0.45} />
      </View>
      <AppText variant="subtitle">{card.sentence}</AppText>
      {card.detail ? <AppText variant="caption">{card.detail}</AppText> : null}
      {card.pending ? (
        <AppText variant="meta" tone="mist">
          {card.pending}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: Radius.lg,
    borderWidth: Border.hairline,
    overflow: 'hidden',
  },
  wash: { position: 'absolute', top: -WASH / 3, right: -WASH / 4 },
});
