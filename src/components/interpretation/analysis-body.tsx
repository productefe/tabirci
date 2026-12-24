import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { RevealText } from '@/components/interpretation/reveal-text';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { SourceLine } from '@/components/ui/source-line';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { capitalizeTr } from '@/lib/dream-display';
import { traditionRequests } from '@/lib/tradition-requests';
import type { DreamTraditionAnalysis, MatchedTerm } from '@/lib/traditions';

function SymbolSheet({ term, onClose }: { term: MatchedTerm | null; onClose: () => void }) {
  // Kept while the sheet fades out, so it does not empty before it is gone.
  const [last, setLast] = useState(term);
  if (term && term !== last) setLast(term);
  const shown = term ?? last;

  const parts = shown
    ? [
        { title: shown.hassas ? null : 'Sözlükteki anlamı', body: shown.anlam },
        { title: 'Anlayış', body: shown.anlayis },
        { title: 'Rüyandaki yeri', body: shown.reason },
      ].filter((part) => part.body?.trim())
    : [];

  return (
    <BottomSheet
      visible={term !== null}
      title={shown ? capitalizeTr(shown.terim) : ''}
      closeLabel="Sembol açıklamasını kapat"
      onClose={onClose}>
      <View style={styles.sheet}>
        {parts.map((part, index) => (
          <View key={index} style={styles.part}>
            {part.title ? (
              <AppText variant="label" tone="gold">
                {part.title}
              </AppText>
            ) : null}
            <AppText variant="body">{part.body}</AppText>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

type AnalysisBodyProps = {
  analysis: DreamTraditionAnalysis;
  fresh: boolean;
  reduced: boolean;
  /** Shown right under the text. */
  note?: string;
};

/** Text, tappable symbols and the source line; missing parts of old records are left out. */
export function AnalysisBody({ analysis, fresh, reduced, note }: AnalysisBodyProps) {
  const theme = useTheme();
  const [term, setTerm] = useState<MatchedTerm | null>(null);
  const terms = (analysis.matched_terms ?? []).filter((item) => item?.terim?.trim());

  const { dream_id: dreamId, tradition } = analysis;
  const markSeen = useCallback(
    () => traditionRequests.markSeen(dreamId, tradition),
    [dreamId, tradition],
  );

  return (
    <View style={styles.wrap}>
      <RevealText
        text={analysis.interpretation_text ?? ''}
        fresh={fresh}
        reduced={reduced}
        onShown={markSeen}
      />
      {note ? (
        <AppText variant="bodyBold" tone="primary">
          {note}
        </AppText>
      ) : null}

      {terms.length > 0 ? (
        <View style={styles.symbols}>
          {terms.map((item, index) => (
            <Pressable
              key={`${item.terim}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`${item.terim} sembolü`}
              accessibilityHint="Açıklamasını açar"
              onPress={() => setTerm(item)}
              style={({ pressed }) => [
                styles.symbol,
                {
                  borderColor: theme.secondary,
                  backgroundColor: pressed ? theme.accentMuted : theme.card,
                },
              ]}>
              <AppText variant="label" tone="primary">
                {capitalizeTr(item.terim)}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      <SourceLine sources={analysis.sources} />
      <SymbolSheet term={term} onClose={() => setTerm(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  symbols: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  symbol: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderWidth: Border.hairline,
    borderRadius: Radius.full,
  },
  sheet: { gap: Spacing.three, paddingTop: Spacing.two },
  part: { gap: Spacing.one },
});
