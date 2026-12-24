import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet } from '@/components/patterns/bottom-sheet';
import { EmotionEbru } from '@/components/patterns/emotion-ebru';
import { FeaturedCard } from '@/components/patterns/featured-card';
import { PearlString } from '@/components/patterns/pearl-string';
import { SymbolBlobs } from '@/components/patterns/symbol-blobs';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SectionHeader } from '@/components/ui/section-header';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useFocusRefresh } from '@/hooks/use-focus-refresh';
import { useTheme } from '@/hooks/use-theme';
import { dreamEmotionLabel, dreamPreview, dreamTitle } from '@/lib/dream-display';
import {
  BLOB_LIMIT,
  comparisonLine,
  featured,
  MIN_DREAMS,
  repeatingSymbols,
  type NightString,
  type SymbolCount,
} from '@/lib/pattern-count';
import { claimNewPatternInsight } from '@/lib/pattern-insight-seen';
import { fetchNightString, fetchRecentPatterns, type PatternsData } from '@/lib/patterns';
import { useAuth } from '@/providers/auth-provider';

type Sheet = { kind: 'symbol'; symbol: SymbolCount } | { kind: 'all' } | { kind: 'method' };

const METHOD = [
  'Sayılar bugün dahil son 30 günden ve yalnızca senin kayıtlarından gelir. Başka kullanıcıların verisi karışmaz.',
  'Semboller, yorumlattığın rüyalardaki eşleşmelerden sayılır. Bir sembol aynı rüyanın birden çok yorumunda geçse de o rüya için bir kez sayılır. Listede en az 2 rüyada geçenler görünür.',
  'Duygu şeridi, seçtiğin duygu etiketlerinin sayısına göre bölünür. Her kayıtta tek bir ana duygu vardır.',
  'Dizide rüya, “sadece his” veya rüyasız gece olan her gün bir inci sayılır. Bugün henüz boşsa dizi bozulmaz.',
  '“Sadece his” kayıtları dizide ve duygularda sayılır; rüya sayısına girmez. Rüyasız geceler yalnızca dizide sayılır; rüya sayısını, sembolleri ve duyguları etkilemez.',
  'Bu özet teşhis veya klinik yorum değildir.',
];

function sheetTitle(sheet: Sheet): string {
  if (sheet.kind === 'symbol') return sheet.symbol.label;
  return sheet.kind === 'all' ? 'Tekrarlayan semboller' : 'Nasıl hesaplanır?';
}

function dateColumn(date: string): { day: string; month: string } {
  const [y, m, d] = date.split('-').map(Number);
  const month = new Date(y, m - 1, d)
    .toLocaleDateString('tr-TR', { month: 'short' })
    .replace('.', '')
    .toLocaleUpperCase('tr-TR');
  return { day: String(d), month };
}

/** Keyed by account, so one user's numbers never show under another. */
export default function PatternsScreen() {
  const { user } = useAuth();
  return user ? <Patterns key={user.id} userId={user.id} /> : null;
}

function Patterns({ userId }: { userId: string }) {
  const router = useRouter();
  const theme = useTheme();
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * Spacing.four, MaxContentWidth);

  const [data, setData] = useState<PatternsData | null>(null);
  const [nights, setNights] = useState<NightString | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The sheet keeps its content while it fades out, so visibility is separate.
  const [sheet, setSheet] = useState<Sheet>({ kind: 'method' });
  const [sheetOpen, setSheetOpen] = useState(false);

  const latest = useRef(0);
  const load = useCallback(async () => {
    latest.current += 1;
    const started = latest.current;
    setError(null);
    const now = new Date();
    const [result, string] = await Promise.all([
      fetchRecentPatterns(now),
      fetchNightString(now, userId),
    ]);
    if (started !== latest.current) return;
    // A failed refresh keeps the last good numbers on screen.
    if (result.data) setData(result.data);
    if (string) setNights(string);
    setError(result.error);
  }, [userId]);

  useFocusRefresh(load);

  const enough = data !== null && data.patterns.dreamCount >= MIN_DREAMS;
  const card = useMemo(() => (data && enough ? featured(data.patterns) : null), [data, enough]);
  const repeating = useMemo(() => (data ? repeatingSymbols(data.patterns) : []), [data]);
  const shown = useMemo(() => repeating.slice(0, BLOB_LIMIT), [repeating]);
  const comparison = data ? comparisonLine(data.patterns) : null;

  useFocusEffect(
    useCallback(() => {
      if (card?.hasSymbol) void claimNewPatternInsight(card.sentence, '');
    }, [card]),
  );

  function openSheet(next: Sheet) {
    setSheet(next);
    setSheetOpen(true);
  }

  function openDream(id: string) {
    setSheetOpen(false);
    router.push(`/dream/interpretation/${id}`);
  }

  function renderSheet() {
    if (sheet.kind === 'method') {
      return METHOD.map((text) => (
        <AppText key={text} variant="body">
          {text}
        </AppText>
      ));
    }
    if (sheet.kind === 'all') {
      return (
        <View>
          {repeating.map((symbol) => (
            <Pressable
              key={symbol.key}
              accessibilityRole="button"
              accessibilityLabel={`${symbol.label}, ${symbol.count} rüyada`}
              onPress={() => openSheet({ kind: 'symbol', symbol })}
              style={({ pressed }) => [
                styles.symbolRow,
                { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 },
              ]}>
              <AppText variant="bodyBold" style={styles.symbolName}>
                {symbol.label}
              </AppText>
              <AppText variant="caption" tone="mist">
                {symbol.count} rüyada
              </AppText>
            </Pressable>
          ))}
        </View>
      );
    }
    const ids = new Set(sheet.symbol.dreamIds);
    return (
      <View>
        {(data?.dreams ?? [])
          .filter((dream) => ids.has(dream.id))
          .map((dream) => (
            <DreamListItem
              key={dream.id}
              title={dreamTitle(dream)}
              preview={dreamPreview(dream)}
              emotion={dreamEmotionLabel(dream)}
              nightmare={dream.is_nightmare}
              dateColumn={dateColumn(dream.dream_date)}
              onPress={() => openDream(dream.id)}
            />
          ))}
      </View>
    );
  }

  return (
    <Screen scroll edges={['top']} tabBar>
      <ScreenHeader variant="editorial" title="Desenler" />

      {!data ? (
        error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : (
          <LoadingState label="Desenler yükleniyor…" />
        )
      ) : (
        <View style={styles.stack}>
          <PearlString nights={nights} userId={userId} width={width} />

          {card ? (
            <>
              <FeaturedCard card={card} />

              {shown.length > 0 ? (
                <View style={styles.section}>
                  <SectionHeader title="Tekrarlayan semboller" />
                  <SymbolBlobs
                    symbols={shown}
                    width={width}
                    onPress={(symbol) => openSheet({ kind: 'symbol', symbol })}
                  />
                  {repeating.length > BLOB_LIMIT ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tüm tekrarlayan sembolleri gör"
                      hitSlop={HIT_SLOP}
                      onPress={() => openSheet({ kind: 'all' })}
                      style={styles.link}>
                      <AppText variant="link">Tümünü gör</AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {data.patterns.emotions.length > 0 ? (
                <View style={styles.section}>
                  <SectionHeader title="Duygular" />
                  <EmotionEbru emotions={data.patterns.emotions} width={width} />
                </View>
              ) : null}

              {comparison ? (
                <AppText variant="caption" tone="mist">
                  {comparison}
                </AppText>
              ) : null}
            </>
          ) : (
            <View style={styles.empty}>
              <AppText variant="subtitle">
                Birkaç rüya daha yaz, desenlerin burada belirsin.
              </AppText>
              <AppButton label="Rüyanı anlat" onPress={() => router.navigate('/')} />
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            hitSlop={HIT_SLOP}
            onPress={() => openSheet({ kind: 'method' })}
            style={styles.link}>
            <AppText variant="meta" tone="mist" style={styles.methodLink}>
              Nasıl hesaplanır?
            </AppText>
          </Pressable>
        </View>
      )}

      <BottomSheet
        visible={sheetOpen}
        title={sheetTitle(sheet)}
        onClose={() => setSheetOpen(false)}>
        {renderSheet()}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.five },
  section: { gap: Spacing.three },
  empty: { gap: Spacing.four, paddingVertical: Spacing.four },
  link: { alignSelf: 'flex-start', minHeight: MIN_TOUCH, justifyContent: 'center' },
  methodLink: { textDecorationLine: 'underline' },
  symbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: MIN_TOUCH + Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  symbolName: { flex: 1, minWidth: 0 },
});
