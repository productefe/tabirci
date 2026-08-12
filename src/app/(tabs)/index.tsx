import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PatternSealEntrance } from '@/components/motifs/pattern-seal-entrance';
import { ThresholdSealArtwork } from '@/components/motifs/threshold-seal';
import { VoiceCapture } from '@/components/voice-capture';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { HeaderAction } from '@/components/ui/header-action';
import { InsightCard } from '@/components/ui/insight-card';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import {
  computeStreak,
  fetchDreamsForMonth,
  fetchRecentDream,
  type DreamRow,
} from '@/lib/dreams';
import { claimNewPatternInsight } from '@/lib/pattern-insight-seen';
import { fetchPatternsSnapshot, type PatternsSnapshot } from '@/lib/patterns';

function formatGreetingDate(date: Date): string {
  return date.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function formatStreak(streak: number): string {
  if (streak <= 0) {
    return 'Seri yok — bugün bir kayıtla başla';
  }
  return `${streak} günlük seri`;
}

function recentMeta(dream: DreamRow): string {
  const parts: string[] = [];
  if (dream.input_type === 'feeling_only') {
    parts.push('His kaydı');
  } else if (dream.input_type === 'voice') {
    parts.push('Ses');
  } else {
    parts.push('Yazı');
  }
  if (dream.main_emotion) {
    parts.push(dream.main_emotion);
  }
  if (dream.is_nightmare) {
    parts.push('kabus');
  }
  return parts.join(' · ');
}

export default function TodayScreen() {
  const router = useRouter();
  const [recent, setRecent] = useState<DreamRow | null>(null);
  const [streak, setStreak] = useState(0);
  const [patterns, setPatterns] = useState<PatternsSnapshot | null>(null);
  const [celebrateSeal, setCelebrateSeal] = useState(false);
  const [sealKey, setSealKey] = useState(0);

  const todayLabel = useMemo(() => formatGreetingDate(new Date()), []);

  useFocusEffect(
    useCallback(() => {
      setSealKey((k) => k + 1);
      setCelebrateSeal(false);
      void (async () => {
        const now = new Date();
        const monthDreams = await fetchDreamsForMonth(now.getFullYear(), now.getMonth());
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const prevDreams = await fetchDreamsForMonth(prev.getFullYear(), prev.getMonth());
        setStreak(computeStreak([...prevDreams, ...monthDreams].map((d) => d.dream_date)));

        const latest = await fetchRecentDream(1);
        setRecent(latest[0] ?? null);

        const snap = await fetchPatternsSnapshot();
        setPatterns(snap);
      })();
    }, []),
  );

  const insight = useMemo(() => {
    if (!patterns?.enoughData) {
      return null;
    }
    const top = patterns.topSymbols[0];
    if (top) {
      return {
        title: 'Kişisel desen',
        body: `Son kayıtlarda sık geçen sembol: ${top.label} (${top.count}).`,
      };
    }
    const emotion = patterns.emotionDistribution[0];
    if (emotion) {
      return {
        title: 'Kişisel desen',
        body: `En sık duygu: ${emotion.label} (${emotion.count}).`,
      };
    }
    return null;
  }, [patterns]);

  useFocusEffect(
    useCallback(() => {
      if (!insight) return;
      let cancelled = false;
      void (async () => {
        const isNew = await claimNewPatternInsight(insight.title, insight.body);
        if (!cancelled) setCelebrateSeal(isNew);
      })();
      return () => {
        cancelled = true;
      };
    }, [insight]),
  );
  return (
    <Screen scroll edges={['top']} tabBar contentStyle={{ paddingTop: Spacing.three }}>
      <View style={styles.header} accessibilityRole="header">
        <View style={styles.headerCopy}>
          <AppText variant="brand">Tabirci</AppText>
          <AppText variant="meta" tone="mist" style={styles.date}>
            {todayLabel}
          </AppText>
        </View>
        <HeaderAction
          accessibilityLabel="Ayarlar"
          onPress={() => router.push('/profile')}
        />
      </View>

      <View style={styles.prompt} accessibilityRole="header">
        <AppText variant="editorial">Dün gece ne gördün?</AppText>
        <AppText variant="caption" tone="mist" style={styles.promptSupport}>
          Sesle anlat, yaz, ya da yalnızca hissini bırak.
        </AppText>
      </View>

      <VoiceCapture />

      <View style={styles.secondary}>
        <AppButton
          label="Yazarak anlat"
          variant="secondary"
          accessibilityLabel="Yazarak rüya anlat"
          onPress={() => router.push('/dream/text')}
        />
        <AppButton
          label="Sadece his ekle"
          variant="secondary"
          accessibilityLabel="Sadece his kaydı ekle"
          onPress={() => router.push('/dream/feeling')}
          style={styles.feelingButton}
        />
      </View>

      <AppText variant="meta" tone="mist" style={styles.streak}>
        {formatStreak(streak)}
      </AppText>

      <View style={styles.section}>
        <AppText variant="label" tone="mist" style={styles.sectionLabel}>
          Son kayıt
        </AppText>
        {recent ? (
          <View style={styles.memoryBleed}>
            <DreamListItem
              title={
                recent.input_type === 'feeling_only'
                  ? recent.main_emotion
                    ? `${recent.main_emotion.charAt(0).toLocaleUpperCase('tr-TR')}${recent.main_emotion.slice(1)}`
                    : 'His kaydı'
                  : (recent.title ?? 'Rüya')
              }
              date={recent.dream_date}
              meta={recentMeta(recent)}
              preview={
                recent.input_type === 'feeling_only'
                  ? null
                  : (recent.edited_transcript ?? recent.transcript)?.slice(0, 90) ?? null
              }
              entryKind={recent.input_type === 'feeling_only' ? 'feeling' : 'dream'}
              onPress={() => {
                if (recent.input_type === 'feeling_only') {
                  router.push(`/dream/day/${recent.dream_date}`);
                } else {
                  router.push(`/dream/interpretation/${recent.id}`);
                }
              }}
            />
          </View>
        ) : (
          <AppText variant="body" tone="mist">
            İlk rüyanı veya hissini kaydettiğinde burada görünecek.
          </AppText>
        )}
      </View>

      <View style={styles.section}>
        {insight ? (
          <View style={styles.insightRow}>
            <PatternSealEntrance key={sealKey} celebrate={celebrateSeal}>
              <ThresholdSealArtwork size={32} tone="plum" testID="today-insight-seal" />
            </PatternSealEntrance>
            <View style={styles.insightCopy}>
              <InsightCard title={insight.title} body={insight.body} variant="plain" />
            </View>
          </View>
        ) : (
          <View style={styles.insightEmpty} accessibilityRole="summary">
            <AppText variant="label" tone="mist">
              Kişisel desen
            </AppText>
            <AppText variant="caption" tone="mist">
              Birkaç kayıt birikince burada tek bir kişisel not göreceksin.
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  date: {
    textTransform: 'capitalize',
  },
  prompt: {
    gap: Spacing.one,
    paddingRight: Spacing.two,
  },
  promptSupport: {
    lineHeight: 20,
  },
  secondary: {
    gap: Spacing.two,
  },
  feelingButton: {
    backgroundColor: 'transparent',
  },
  streak: {
    textAlign: 'center',
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    paddingHorizontal: 0,
  },
  /** Cancel Screen’s 24px pad; keep a single 16px gutter for memory rows. */
  memoryBleed: {
    marginHorizontal: -Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  insightEmpty: {
    gap: Spacing.one,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  insightCopy: {
    flex: 1,
    minWidth: 0,
  },
});
