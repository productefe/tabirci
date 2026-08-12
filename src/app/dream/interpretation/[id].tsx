import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DreamTraceArtwork } from '@/components/motifs/dream-trace';
import { MotifAppear } from '@/components/motifs/motif-appear';
import { ThresholdSealArtwork } from '@/components/motifs/threshold-seal';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Disclaimer } from '@/components/ui/disclaimer';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { SymbolChip } from '@/components/ui/symbol-chip';
import { TraditionPanel } from '@/components/ui/tradition-panel';
import { HIT_SLOP } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticSelection } from '@/lib/haptics';
import { fetchDreamById, fetchInterpretationForDream } from '@/lib/interpretations';
import type { DreamRow } from '@/lib/dreams';
import { fetchPatternsSnapshot } from '@/lib/patterns';
import {
  TRADITIONS,
  analyzeTradition,
  fetchAnalysesForDream,
  type DreamTraditionAnalysis,
  type MatchedTerm,
  type TraditionId,
} from '@/lib/traditions';

const TRADITIONAL_LENSES = new Set<TraditionId>(['turk_islam', 'mevlana']);

const LENS_LABELS: Record<TraditionId, string> = {
  turk_islam: 'Geleneksel',
  mevlana: 'Mevlânâ',
  ibn_sina: 'Psikoloji',
  uzak_dogu: 'Uzak Doğu',
};

function formatDisplayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function inputTypeLabel(dream: DreamRow): string {
  if (dream.input_type === 'feeling_only') return 'Sadece his';
  if (dream.input_type === 'voice') return 'Ses kaydı';
  return 'Yazılı anlatım';
}

/** First 2–4 sentences for editorial summary — presentation only. */
function editorialSummary(text: string, maxSentences = 3): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const parts = trimmed.split(/(?<=[.!?…])\s+/).filter((p) => p.length > 0);
  if (parts.length <= maxSentences) return trimmed;
  return parts.slice(0, maxSentences).join(' ');
}

function collectSymbols(
  analyses: Partial<Record<TraditionId, DreamTraditionAnalysis>>,
): MatchedTerm[] {
  const map = new Map<string, MatchedTerm>();
  for (const analysis of Object.values(analyses)) {
    if (!analysis?.matched_terms) continue;
    for (const term of analysis.matched_terms) {
      if (!term?.terim) continue;
      const key = term.terim.trim().toLocaleLowerCase('tr-TR');
      if (!map.has(key)) map.set(key, term);
    }
  }
  return [...map.values()];
}

function analysisStatusLabel(
  analyses: Partial<Record<TraditionId, DreamTraditionAnalysis>>,
  loading: boolean,
  errors: Partial<Record<TraditionId, string | null>>,
): string {
  const ready = TRADITIONS.filter((t) => analyses[t.id]).length;
  const failed = TRADITIONS.filter((t) => errors[t.id]).length;
  if (loading) return 'Analiz sürüyor…';
  if (ready === 0 && failed === 0) return 'Henüz gelenek analizi yok';
  if (ready === 0 && failed > 0) return 'Analiz başarısız — yeniden deneyebilirsin';
  return `${ready}/${TRADITIONS.length} gelenek hazır`;
}

export default function InterpretationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const sourcesY = useRef(0);

  const [dream, setDream] = useState<DreamRow | null>(null);
  const [analyses, setAnalyses] = useState<Partial<Record<TraditionId, DreamTraditionAnalysis>>>(
    {},
  );
  const [activeLens, setActiveLens] = useState<TraditionId>('turk_islam');
  const [loadingBoxes, setLoadingBoxes] = useState<Partial<Record<TraditionId, boolean>>>({});
  const [boxErrors, setBoxErrors] = useState<Partial<Record<TraditionId, string | null>>>({});
  const [pageLoading, setPageLoading] = useState(true);
  const [highlightedTerm, setHighlightedTerm] = useState<string | null>(null);
  const [archiveHits, setArchiveHits] = useState<string[]>([]);
  const [reflectionQuestion, setReflectionQuestion] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    void (async () => {
      setPageLoading(true);
      const dreamRow = await fetchDreamById(id);
      setDream(dreamRow);

      if (dreamRow && dreamRow.input_type !== 'feeling_only') {
        const rows = await fetchAnalysesForDream(id);
        const map: Partial<Record<TraditionId, DreamTraditionAnalysis>> = {};
        for (const row of rows) {
          map[row.tradition] = row;
        }
        setAnalyses(map);

        const firstReady = TRADITIONS.find((t) => map[t.id]);
        if (firstReady) setActiveLens(firstReady.id);

        const legacy = await fetchInterpretationForDream(id);
        if (legacy?.reflection_question?.trim()) {
          setReflectionQuestion(legacy.reflection_question.trim());
        }

        const patterns = await fetchPatternsSnapshot();
        if (patterns.enoughData && patterns.topSymbols.length > 0) {
          const dreamTerms = new Set(
            rows
              .flatMap((r) => r.matched_terms ?? [])
              .map((t) => t.terim.trim().toLocaleLowerCase('tr-TR')),
          );
          const hits = patterns.topSymbols
            .filter((s) => dreamTerms.has(s.label.trim().toLocaleLowerCase('tr-TR')))
            .filter((s) => s.count >= 2)
            .slice(0, 3)
            .map((s) => `${s.label} (arşivinde ${s.count})`);
          setArchiveHits(hits);
        }
      }

      setPageLoading(false);
    })();
  }, [id]);

  const ensureAnalysis = useCallback(
    async (tradition: TraditionId) => {
      if (!id || analyses[tradition] || loadingBoxes[tradition]) {
        return;
      }

      setLoadingBoxes((current) => ({ ...current, [tradition]: true }));
      setBoxErrors((current) => ({ ...current, [tradition]: null }));

      const { data, error } = await analyzeTradition(id, tradition);
      if (error) {
        setBoxErrors((current) => ({ ...current, [tradition]: error.message }));
      } else if (data) {
        setAnalyses((current) => ({ ...current, [tradition]: data }));
      }

      setLoadingBoxes((current) => ({ ...current, [tradition]: false }));
    },
    [analyses, id, loadingBoxes],
  );

  function selectLens(tradition: TraditionId) {
    if (tradition !== activeLens) {
      void hapticSelection();
    }
    setActiveLens(tradition);
    if (dream?.input_type !== 'feeling_only') {
      void ensureAnalysis(tradition);
    }
  }

  const symbols = useMemo(() => collectSymbols(analyses), [analyses]);
  const anyLoading = TRADITIONS.some((t) => loadingBoxes[t.id]);
  const status = analysisStatusLabel(analyses, anyLoading, boxErrors);

  const summarySource = useMemo(() => {
    const active = analyses[activeLens]?.interpretation_text;
    if (active) return active;
    for (const t of TRADITIONS) {
      const text = analyses[t.id]?.interpretation_text;
      if (text) return text;
    }
    return null;
  }, [analyses, activeLens]);

  const feelingOnly = dream?.input_type === 'feeling_only';

  function onSymbolPress(term: string) {
    setHighlightedTerm(term);
    const owner = TRADITIONS.find((t) =>
      analyses[t.id]?.matched_terms?.some(
        (m) => m.terim.toLocaleLowerCase('tr-TR') === term.toLocaleLowerCase('tr-TR'),
      ),
    );
    if (owner) {
      setActiveLens(owner.id);
      void ensureAnalysis(owner.id);
    }
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, sourcesY.current - 24), animated: true });
    });
  }

  if (pageLoading) {
    return (
      <Screen edges={['bottom']}>
        <LoadingState label="Rüya yükleniyor…" />
      </Screen>
    );
  }

  if (!dream) {
    return (
      <Screen edges={['bottom']}>
        <View style={styles.center}>
          <AppText variant="body" tone="mist" style={styles.centerText}>
            Rüya bulunamadı.
          </AppText>
          <AppButton label="Geri dön" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  if (feelingOnly) {
    return (
      <Screen edges={['bottom']} scroll>
        <DreamNarrationBlock dream={dream} />
        <AppText variant="body" tone="mist" style={styles.centerText}>
          Sadece his kayıtları için AI yorumu üretilmez — bu da geçerli bir günlük kaydıdır.
        </AppText>
        <AppButton label="Bugün’e dön" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const activeAnalysis = analyses[activeLens];
  const activeTradition = TRADITIONS.find((t) => t.id === activeLens)!;

  return (
    <Screen edges={['bottom']} padded={false} style={styles.root}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.stack}>
          <View>
            <DreamNarrationBlock dream={dream} />
          </View>

          <View style={styles.trace} accessibilityElementsHidden>
            <DreamTraceArtwork width={168} tone="plum" opacity={0.85} />
          </View>

          <View style={styles.section}>
            <SectionHeader title="Analiz durumu" />
            <AppText variant="meta" tone="mist">
              {status}
            </AppText>
          </View>

          {symbols.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader
                title="Eşleşen semboller"
                subtitle="Dokununca ilgili kaynağa gider"
              />
              <View style={styles.chipRow}>
                {symbols.map((term) => (
                  <SymbolChip
                    key={term.terim}
                    label={term.terim}
                    selected={
                      highlightedTerm?.toLocaleLowerCase('tr-TR') ===
                      term.terim.toLocaleLowerCase('tr-TR')
                    }
                    onPress={() => onSymbolPress(term.terim)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {summarySource ? (
            <View style={styles.section}>
              <View style={styles.summaryHead}>
                {!TRADITIONAL_LENSES.has(activeLens) ? (
                  <MotifAppear>
                    <ThresholdSealArtwork size={28} tone="plum" />
                  </MotifAppear>
                ) : null}
                <View style={styles.summaryHeadCopy}>
                  <SectionHeader title="Özet" subtitle="Seçili veya hazır yorumdan" />
                </View>
              </View>
              <AppText variant="summary" style={styles.summary}>
                {editorialSummary(summarySource)}
              </AppText>
              <Disclaimer />
            </View>
          ) : (
            <View style={styles.section}>
              <SectionHeader title="Özet" />
              <AppText variant="body" tone="mist">
                Bir gelenek seçerek yorum iste. Özet, hazır olduğunda burada görünür.
              </AppText>
              <Disclaimer />
            </View>
          )}

          {archiveHits.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader
                title="Arşiv bağlantısı"
                subtitle="Yalnızca senin önceki kayıtlarından"
              />
              {archiveHits.map((hit) => (
                <AppText key={hit} variant="body" tone="mist">
                  · {hit}
                </AppText>
              ))}
            </View>
          ) : null}

          <View
            style={styles.section}
            onLayout={(e) => {
              sourcesY.current = e.nativeEvent.layout.y;
            }}>
            <SectionHeader title="Yorum mercekleri" subtitle="Tek seferde bir gelenek" />
            <View style={styles.lensRow}>
              {TRADITIONS.map((item) => {
                const selected = activeLens === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    hitSlop={HIT_SLOP}
                    onPress={() => selectLens(item.id)}
                    style={[
                      styles.lensChip,
                      {
                        borderColor: selected ? theme.primary : theme.border,
                        backgroundColor: selected ? theme.accentMuted : 'transparent',
                      },
                    ]}>
                    <AppText
                      variant="label"
                      style={{ color: selected ? theme.ink : theme.mist }}
                      numberOfLines={1}>
                      {LENS_LABELS[item.id]}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <View key={activeLens}>
              <TraditionPanel
                key={`${activeLens}-${highlightedTerm ?? 'none'}`}
                title={activeTradition.title}
                creditLabel={activeTradition.creditLabel}
                open
                loading={!!loadingBoxes[activeLens]}
                error={boxErrors[activeLens] ?? null}
                interpretation={activeAnalysis?.interpretation_text}
                matchRationale={activeAnalysis?.match_rationale}
                matchedTerms={activeAnalysis?.matched_terms}
                ready={!!activeAnalysis}
                highlightedTerm={highlightedTerm}
                showTraditionalMark={
                  TRADITIONAL_LENSES.has(activeLens) && !loadingBoxes[activeLens]
                }
                onToggle={() => {
                  if (!activeAnalysis) void ensureAnalysis(activeLens);
                }}
              />
            </View>
          </View>

          {reflectionQuestion ? (
            <View style={styles.section}>
              <SectionHeader title="Düşünmek için" />
              <AppText variant="editorial" style={styles.reflection}>
                {reflectionQuestion}
              </AppText>
            </View>
          ) : null}

          <AppButton label="Tamam" onPress={() => router.replace('/')} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function DreamNarrationBlock({ dream }: { dream: DreamRow }) {
  const theme = useTheme();
  const narration = (dream.edited_transcript ?? dream.transcript)?.trim();

  return (
    <View style={styles.dreamBlock} accessibilityRole="summary">
      <AppText variant="meta" tone="mist" style={styles.date}>
        {formatDisplayDate(dream.dream_date)}
      </AppText>
      {dream.title ? (
        <AppText variant="dreamTitle">{dream.title}</AppText>
      ) : null}

      <View
        style={[
          styles.userContent,
          { borderColor: theme.border, backgroundColor: theme.surface },
        ]}>
        <AppText variant="label" tone="mist">
          Senin anlatımın
        </AppText>
        {narration ? (
          <AppText variant="body" style={styles.narration}>
            {narration}
          </AppText>
        ) : (
          <AppText variant="body" tone="mist">
            {dream.input_type === 'feeling_only'
              ? 'Metin yok — yalnızca his kaydı.'
              : 'Anlatım metni yok.'}
          </AppText>
        )}
      </View>

      <AppText variant="meta" tone="mist">
        {[
          inputTypeLabel(dream),
          dream.main_emotion,
          dream.is_nightmare ? 'kâbus' : null,
          dream.intensity != null ? `yoğunluk ${dream.intensity}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  stack: {
    gap: Spacing.five,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  trace: {
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  dreamBlock: {
    gap: Spacing.three,
  },
  date: {
    textTransform: 'capitalize',
  },
  userContent: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  narration: {
    lineHeight: 26,
    fontSize: 17,
  },
  section: {
    gap: Spacing.three,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  summaryHeadCopy: {
    flex: 1,
    minWidth: 0,
  },
  summary: {
    lineHeight: 28,
    fontSize: 18,
  },
  lensRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  lensChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 40,
    justifyContent: 'center',
  },
  reflection: {
    lineHeight: 28,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
    lineHeight: 24,
  },
});
