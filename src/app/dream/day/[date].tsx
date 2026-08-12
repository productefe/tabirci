import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchDreamsForDate, type DreamRow } from '@/lib/dreams';
import { fetchAnalysesForDream } from '@/lib/traditions';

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
  if (dream.input_type === 'voice') return 'Ses';
  return 'Yazı';
}

function analysisLabel(has: boolean | undefined, feeling: boolean): string {
  if (feeling) return 'AI yorumu yok (his kaydı)';
  if (has) return 'Yorum hazır';
  return 'Yorum henüz yok';
}

/** Day journal detail — user content primary; open analysis via existing route. */
export default function DayDetailScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [dreams, setDreams] = useState<DreamRow[]>([]);
  const [hasInterpretation, setHasInterpretation] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!date) return;
    setLoading(true);
    const rows = await fetchDreamsForDate(date);
    setDreams(rows);
    const map: Record<string, boolean> = {};
    await Promise.all(
      rows.map(async (dream) => {
        if (dream.input_type === 'feeling_only') {
          map[dream.id] = false;
          return;
        }
        const analyses = await fetchAnalysesForDream(dream.id);
        map[dream.id] = analyses.length > 0;
      }),
    );
    setHasInterpretation(map);
    if (rows.length === 1) setExpandedId(rows[0].id);
    setLoading(false);
  }, [date]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!date) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState title="Tarih yok" body="Geçerli bir gün seçilmedi." />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} scroll contentStyle={styles.content}>
      <View style={styles.header} accessibilityRole="header">
        <AppText variant="meta" tone="mist" style={styles.date}>
          {formatDisplayDate(date)}
        </AppText>
        <AppText variant="title">Gün kaydı</AppText>
      </View>

      {loading ? (
        <LoadingState label="Kayıtlar yükleniyor…" />
      ) : dreams.length === 0 ? (
        <EmptyState title="Kayıt yok" body="Bu güne ait rüya veya his bulunamadı." />
      ) : (
        dreams.map((dream) => {
          const feeling = dream.input_type === 'feeling_only';
          const expanded = expandedId === dream.id;
          const narration = (dream.edited_transcript ?? dream.transcript)?.trim();

          return (
            <View
              key={dream.id}
              style={[
                styles.entry,
                {
                  borderColor: theme.border,
                  backgroundColor: feeling ? theme.surface : 'transparent',
                },
              ]}>
              <DreamListItem
                title={
                  feeling
                    ? dream.main_emotion
                      ? dream.main_emotion
                      : 'His kaydı'
                    : (dream.title ?? 'Rüya')
                }
                date={dream.dream_date}
                meta={[
                  inputTypeLabel(dream),
                  dream.main_emotion,
                  dream.is_nightmare ? 'kâbus' : null,
                  analysisLabel(hasInterpretation[dream.id], feeling),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                entryKind={feeling ? 'feeling' : 'dream'}
                onPress={() => setExpandedId(expanded ? null : dream.id)}
              />

              {expanded ? (
                <View style={styles.detail}>
                  <SectionHeader title="Anlatım" subtitle="Senin kaydın" />
                  {feeling ? (
                    <AppText variant="body" tone="mist" style={styles.body}>
                      Metin yok — bu geçerli bir his kaydıdır.
                      {dream.main_emotion ? ` Duygu: ${dream.main_emotion}.` : ''}
                      {dream.intensity != null ? ` Yoğunluk: ${dream.intensity}.` : ''}
                      {dream.clarity != null ? ` Netlik: ${dream.clarity}.` : ''}
                    </AppText>
                  ) : narration ? (
                    <AppText variant="body" style={styles.body}>
                      {narration}
                    </AppText>
                  ) : (
                    <AppText variant="body" tone="mist">
                      Anlatım metni yok.
                    </AppText>
                  )}

                  {!feeling ? (
                    <AppButton
                      label={hasInterpretation[dream.id] ? 'Yorumu gör' : 'Yorumla'}
                      variant="secondary"
                      onPress={() => router.push(`/dream/interpretation/${dream.id}`)}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  header: {
    gap: Spacing.one,
  },
  date: {
    textTransform: 'capitalize',
  },
  entry: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: Spacing.three,
  },
  detail: {
    gap: Spacing.three,
    paddingBottom: Spacing.three,
  },
  body: {
    lineHeight: 26,
    fontSize: 16,
  },
});
