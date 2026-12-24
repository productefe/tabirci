import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Featured } from '@/lib/pattern-count';

/** Opacity steps that ease out to nothing, so the wash never shows an edge. */
const FADE = [
  [0, 0.5],
  [0.3, 0.34],
  [0.6, 0.13],
  [0.82, 0.03],
  [1, 0],
];

/** The screen's single accent: one serif sentence on a pale wash. */
export function FeaturedCard({ card }: { card: Featured }) {
  const theme = useTheme();
  return (
    <View
      accessible
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="featuredWash" cx="88%" cy="6%" r="95%">
              {FADE.map(([offset, opacity]) => (
                <Stop
                  key={offset}
                  offset={offset}
                  stopColor={theme.secondary}
                  stopOpacity={opacity}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#featuredWash)" />
        </Svg>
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
});
