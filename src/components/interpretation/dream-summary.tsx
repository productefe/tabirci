import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dreamText, storedTitle } from '@/lib/dream-display';
import type { DreamRow } from '@/lib/dreams';

const NARRATION_LINES = 3;

function formatDisplayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function Narration({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  return (
    <View>
      {/* Laid out in full but unseen: a clamped text does not report what it hides. */}
      <AppText
        variant="body"
        style={styles.measure}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onTextLayout={(event) => setLong(event.nativeEvent.lines.length > NARRATION_LINES)}>
        {text}
      </AppText>
      <AppText variant="body" numberOfLines={open ? undefined : NARRATION_LINES}>
        {text}
      </AppText>
      {long ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.more, { opacity: pressed ? 0.6 : 1 }]}>
          <AppText variant="label" tone="primary">
            {open ? 'Daha az göster' : 'Devamını gör'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Date, title, small labels and the user's own words. */
export function DreamSummary({ dream }: { dream: DreamRow }) {
  const theme = useTheme();
  const title = storedTitle(dream, dreamText(dream));
  const narration = (dream.edited_transcript ?? dream.transcript)?.trim();
  const labels = [
    dream.main_emotion,
    dream.is_nightmare ? 'kâbus' : null,
    dream.intensity != null ? `yoğunluk ${dream.intensity}` : null,
  ].filter((label): label is string => Boolean(label));

  return (
    <View style={styles.wrap}>
      <AppText variant="meta" tone="mist">
        {formatDisplayDate(dream.dream_date)}
      </AppText>
      {title ? (
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      {labels.length > 0 ? (
        <View accessible accessibilityLabel={labels.join(', ')} style={styles.labels}>
          {labels.map((label) => (
            <View key={label} style={[styles.label, { backgroundColor: theme.accentMuted }]}>
              <AppText variant="meta" tone="primary">
                {label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      {narration ? (
        <View style={styles.narration}>
          <AppText variant="label" tone="mist">
            Senin anlatımın
          </AppText>
          <Narration text={narration} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  label: {
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
    borderRadius: Radius.full,
  },
  narration: { gap: Spacing.one, marginTop: Spacing.two },
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  more: { alignSelf: 'flex-start', minHeight: MIN_TOUCH, justifyContent: 'center' },
});
