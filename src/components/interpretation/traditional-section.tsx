import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnalysisBody } from '@/components/interpretation/analysis-body';
import { RetryNotice } from '@/components/interpretation/retry-notice';
import { RevealText } from '@/components/interpretation/reveal-text';
import { WaterRing } from '@/components/interpretation/water-ring';
import { TezhipDivider } from '@/components/tezhip-divider';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { WatercolorWash } from '@/components/watercolor-wash';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hasNoMatch } from '@/lib/analysis-requests';
import { consentStore } from '@/lib/consent-store';
import type { DreamRow } from '@/lib/dreams';
import { traditionRequests, useTraditionRequest } from '@/lib/tradition-requests';
import type { DreamTraditionAnalysis } from '@/lib/traditions';
import { useAiConsent } from '@/providers/ai-consent-provider';

type TraditionalSectionProps = {
  dream: DreamRow;
  saved?: DreamTraditionAnalysis;
  /** Text from before traditions existed; shown as it is, never written again. */
  legacyText: string | null;
  reduced: boolean;
};

/** The reading every dream opens with: the saved one, or a new one written once. */
export function TraditionalSection({ dream, saved, legacyText, reduced }: TraditionalSectionProps) {
  const theme = useTheme();
  const { status, ask } = useAiConsent();
  const request = useTraditionRequest(dream.id, 'turk_islam');
  const [unreadable, setUnreadable] = useState<string | null>(null);

  const analysis = request.status === 'done' ? request.analysis : (saved ?? null);
  const missing = !analysis && !legacyText;

  useEffect(() => {
    if (!missing || request.status !== 'idle' || unreadable) return;
    if (status === 'granted') traditionRequests.start(dream, 'turk_islam');
    else if (status === 'unasked') void ask();
    else if (status === 'unknown') {
      consentStore.refresh().catch((e: Error) => setUnreadable(e.message));
    }
  }, [ask, dream, missing, request.status, status, unreadable]);

  function content() {
    if (analysis) {
      return (
        <AnalysisBody
          analysis={analysis}
          fresh={request.status === 'done' && !request.seen}
          reduced={reduced}
          note={hasNoMatch(analysis) ? 'Bu rüyaya Psikoloji gözüyle bakabilirsin.' : undefined}
        />
      );
    }
    if (legacyText) return <RevealText text={legacyText} fresh={false} reduced={reduced} />;
    if (request.status === 'running') {
      return <WaterRing startedAt={request.startedAt} reduced={reduced} />;
    }
    if (request.status === 'failed') {
      return (
        <RetryNotice
          message={request.message}
          onRetry={() => traditionRequests.retry(dream, 'turk_islam')}
        />
      );
    }
    if (status === 'refused') {
      return (
        <View style={styles.refused}>
          <AppText variant="body" tone="mist" style={styles.centered}>
            Tabir için rüya metninin yapay zekâya gönderilmesine onay vermen gerekiyor.
          </AppText>
          <AppButton label="Tabiri hazırla" onPress={() => void ask()} />
        </View>
      );
    }
    if (unreadable) {
      return <RetryNotice message={unreadable} onRetry={() => setUnreadable(null)} />;
    }
    return <View style={styles.waiting} />;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.washTop} pointerEvents="none">
        <WatercolorWash size={340} color={theme.secondary} seed={dream.id} opacity={0.26} />
      </View>
      <View style={styles.washBottom} pointerEvents="none">
        <WatercolorWash size={220} color={theme.gold} seed={`${dream.id}-gold`} opacity={0.12} />
      </View>
      <View style={styles.head}>
        <TezhipDivider />
        <AppText variant="title" accessibilityRole="header" style={styles.centered}>
          Geleneksel Tabir
        </AppText>
      </View>
      {content()}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.four, paddingVertical: Spacing.four },
  washTop: { position: 'absolute', top: -60, right: -130 },
  washBottom: { position: 'absolute', bottom: -40, left: -110 },
  head: { alignItems: 'center', gap: Spacing.two },
  centered: { textAlign: 'center' },
  refused: { gap: Spacing.three },
  waiting: { minHeight: 160 },
});
