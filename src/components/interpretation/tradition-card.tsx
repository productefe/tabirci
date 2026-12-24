import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnalysisBody } from '@/components/interpretation/analysis-body';
import { RetryNotice } from '@/components/interpretation/retry-notice';
import { TraditionMotif } from '@/components/interpretation/tradition-motif';
import { WaterRing } from '@/components/interpretation/water-ring';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useCredits } from '@/hooks/use-credits';
import { useTheme } from '@/hooks/use-theme';
import type { DreamRow } from '@/lib/dreams';
import { traditionRequests, useTraditionRequest } from '@/lib/tradition-requests';
import type { DreamTraditionAnalysis, OtherTraditionId } from '@/lib/traditions';
import { useAiConsent } from '@/providers/ai-consent-provider';

type TraditionCardProps = {
  dream: DreamRow;
  tradition: { id: OtherTraditionId; title: string; summary: string };
  /** Already in the archive when the page opened. */
  saved?: DreamTraditionAnalysis;
  /** Stands out as the next step. */
  featured: boolean;
  reduced: boolean;
};

/** One other way to read the dream: locked, being written, or open in place. */
export function TraditionCard({ dream, tradition, saved, featured, reduced }: TraditionCardProps) {
  const theme = useTheme();
  const consent = useAiConsent();
  const { balance, cost } = useCredits();
  const request = useTraditionRequest(dream.id, tradition.id);
  const [expanded, setExpanded] = useState(false);
  const [offering, setOffering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analysis = request.status === 'done' ? request.analysis : (saved ?? null);
  const locked = !analysis && request.status === 'idle';
  // Under way or failed: shown without another tap, also after coming back to the page.
  const pending = !analysis && !locked;
  const open = pending || (expanded && !locked);

  async function press() {
    if (!locked) {
      setExpanded(!expanded);
      return;
    }
    setError(null);
    try {
      if (await consent.ensure()) setOffering(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function unlock() {
    setOffering(false);
    setExpanded(true);
    traditionRequests.start(dream, tradition.id);
  }

  const state = analysis ? 'Açıldı' : locked ? `${cost} kredi` : null;

  return (
    <View
      style={[
        styles.card,
        featured
          ? { backgroundColor: theme.accentMuted, borderColor: theme.gold }
          : { backgroundColor: theme.card, borderColor: theme.border },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[tradition.title, tradition.summary, state].filter(Boolean).join('. ')}
        accessibilityState={{ expanded: open, busy: request.status === 'running' }}
        disabled={pending}
        onPress={() => void press()}
        style={({ pressed }) => [styles.head, { opacity: pressed ? 0.7 : 1 }]}>
        <TraditionMotif tradition={tradition.id} />
        <View style={styles.copy}>
          <AppText variant="dreamTitle">{tradition.title}</AppText>
          <AppText variant="caption" tone="mist">
            {tradition.summary}
          </AppText>
        </View>
        {state ? (
          <AppText variant="label" tone={analysis ? 'primary' : 'gold'}>
            {state}
          </AppText>
        ) : null}
      </Pressable>

      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      {open ? (
        <View style={[styles.body, { borderTopColor: theme.border }]}>
          {analysis ? (
            <AnalysisBody
              analysis={analysis}
              fresh={request.status === 'done' && !request.seen}
              reduced={reduced}
            />
          ) : request.status === 'running' ? (
            <WaterRing startedAt={request.startedAt} reduced={reduced} />
          ) : request.status === 'failed' ? (
            <RetryNotice
              message={request.message}
              onRetry={() => {
                setExpanded(true);
                traditionRequests.retry(dream, tradition.id);
              }}
            />
          ) : null}
        </View>
      ) : null}

      <BottomSheet visible={offering} title={tradition.title} onClose={() => setOffering(false)}>
        <View style={styles.offer}>
          <View>
            <AppText variant="body">{`Bu tabiri açmak için ${cost} kredi gerekiyor.`}</AppText>
            <AppText variant="body" tone="mist">{`${balance} kredin var.`}</AppText>
          </View>
          <AppButton label={`${cost} kredi ile aç`} onPress={unlock} />
          <AppButton label="Vazgeç" variant="ghost" onPress={() => setOffering(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.three,
    borderWidth: Border.hairline,
    borderRadius: Radius.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MIN_TOUCH,
    paddingVertical: Spacing.three,
  },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
  body: {
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  offer: { gap: Spacing.two, paddingTop: Spacing.two },
});
