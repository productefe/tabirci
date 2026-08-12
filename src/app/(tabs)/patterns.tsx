import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PatternSealEntrance } from '@/components/motifs/pattern-seal-entrance';
import { ThresholdSealArtwork } from '@/components/motifs/threshold-seal';
import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { HeaderAction } from '@/components/ui/header-action';
import { InsightCard } from '@/components/ui/insight-card';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SectionHeader } from '@/components/ui/section-header';
import { StatBar } from '@/components/ui/stat-bar';
import { HIT_SLOP } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { claimNewPatternInsight } from '@/lib/pattern-insight-seen';
import {
  EMOTION_PREVIEW,
  fetchPatternsSnapshot,
  formatDisplayLabel,
  MIN_DREAMS_FOR_PATTERNS,
  SYMBOL_PREVIEW,
  type PatternsSnapshot,
} from '@/lib/patterns';

function monthSubtitle(): string {
  const now = new Date();
  const thisLabel = now.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  return `${thisLabel} · kendi arşivin`;
}

function buildPrimaryInsight(snapshot: PatternsSnapshot): { title: string; body: string } {
  const { thisMonthCount, lastMonthCount, topSymbols, emotionDistribution, dreamCount } =
    snapshot;

  if (dreamCount === 1) {
    return {
      title: 'İlk kayıt',
      body: 'Tek bir kayıtla desen henüz oluşmaz. Birkaç gece daha ekledikçe tekrarlar burada toplanır.',
    };
  }

  if (lastMonthCount === 0 && thisMonthCount > 0) {
    return {
      title: 'Bu ayın temposu',
      body: `Bu ay ${thisMonthCount} kayıt var. Geçen aya ait kayıt olmadığı için aylar arası karşılaştırma yapılamıyor.`,
    };
  }

  if (thisMonthCount > lastMonthCount && lastMonthCount > 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay kayıtların geçen aya göre arttı (${thisMonthCount} / ${lastMonthCount}). Bu bir neden değil — yalnızca sıklık farkı.`,
    };
  }

  if (thisMonthCount < lastMonthCount && thisMonthCount >= 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay geçen aya göre daha az kayıt var (${thisMonthCount} / ${lastMonthCount}). Tempo değişimi tek başına anlam taşımaz.`,
    };
  }

  if (thisMonthCount === lastMonthCount && thisMonthCount > 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay ve geçen ay aynı sayıda kayıt var (${thisMonthCount}). Tempo şimdilik dengeli görünüyor.`,
    };
  }

  const topSymbol = topSymbols[0];
  if (topSymbol && topSymbol.count >= 2) {
    return {
      title: 'Tekrarlayan sembol',
      body: `Arşivinde en sık eşleşen sembol: ${formatDisplayLabel(topSymbol.label)} (${topSymbol.count} eşleşme). Bu, gelenek yorumlarından sayılan tekrarları gösterir.`,
    };
  }

  const topEmotion = emotionDistribution[0];
  if (topEmotion && topEmotion.count >= 2) {
    return {
      title: 'Sık geçen duygu',
      body: `En sık işaretlediğin duygu: ${formatDisplayLabel(topEmotion.label)} (${topEmotion.count}). Bu klinik bir teşhis değil; senin etiketlerinden bir özet.`,
    };
  }

  return {
    title: 'Desenler birikiyor',
    body: `Arşivinde ${dreamCount} kayıt var. Tekrarlar netleştikçe burada sakin bir özet göreceksin.`,
  };
}

export default function PatternsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<PatternsSnapshot | null>(null);
  const [showAllSymbols, setShowAllSymbols] = useState(false);
  const [showAllEmotions, setShowAllEmotions] = useState(false);
  const [celebrateSeal, setCelebrateSeal] = useState(false);
  const [sealKey, setSealKey] = useState(0);
  const [barKey, setBarKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setSnapshot(await fetchPatternsSnapshot());
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setSealKey((k) => k + 1);
      setBarKey((k) => k + 1);
      setCelebrateSeal(false);
      void load();
    }, [load]),
  );

  const insight = useMemo(
    () => (snapshot && !snapshot.error ? buildPrimaryInsight(snapshot) : null),
    [snapshot],
  );

  useFocusEffect(
    useCallback(() => {
      if (!insight || !snapshot?.enoughData) return;
      let cancelled = false;
      void (async () => {
        const isNew = await claimNewPatternInsight(insight.title, insight.body);
        if (!cancelled) setCelebrateSeal(isNew);
      })();
      return () => {
        cancelled = true;
      };
    }, [insight, snapshot?.enoughData]),
  );

  const symbols = useMemo(() => {
    if (!snapshot) return [];
    return showAllSymbols
      ? snapshot.topSymbols
      : snapshot.topSymbols.slice(0, SYMBOL_PREVIEW);
  }, [snapshot, showAllSymbols]);

  const emotions = useMemo(() => {
    if (!snapshot) return [];
    return showAllEmotions
      ? snapshot.emotionDistribution
      : snapshot.emotionDistribution.slice(0, EMOTION_PREVIEW);
  }, [snapshot, showAllEmotions]);

  const subtitle = useMemo(() => monthSubtitle(), []);

  return (
    <Screen scroll edges={['top']} tabBar>
      <ScreenHeader
        variant="editorial"
        title="Desenler"
        subtitle={subtitle}
        right={
          <HeaderAction
            accessibilityLabel="Ayarlar"
            onPress={() => router.push('/profile')}
          />
        }
      />

      {loading ? (
        <LoadingState label="Desenler yükleniyor…" />
      ) : snapshot?.error && snapshot.dreamCount === 0 ? (
        <ErrorState message={snapshot.error} onRetry={() => void load()} />
      ) : !snapshot || snapshot.dreamCount === 0 ? (
        <EmptyState
          showArch
          title="Henüz arşiv yok"
          body="İlk rüyanı veya hissini kaydettiğinde desenler burada toplanmaya başlar."
        />
      ) : !snapshot.enoughData ? (
        <View style={styles.early}>
          {insight ? (
            <View style={styles.insightRow}>
              <PatternSealEntrance key={sealKey} celebrate={celebrateSeal}>
                <ThresholdSealArtwork size={36} tone="plum" testID="patterns-insight-seal" />
              </PatternSealEntrance>
              <View style={styles.insightCopy}>
                <InsightCard title={insight.title} body={insight.body} variant="emphasized" />
              </View>
            </View>
          ) : null}
          <EmptyState
            title="Henüz erken"
            body={`Kişisel desen için en az ${MIN_DREAMS_FOR_PATTERNS} kayıt gerekir — şimdi ${snapshot.dreamCount}/${MIN_DREAMS_FOR_PATTERNS}.`}
          />
          <MethodologyNote />
        </View>
      ) : (
        <View style={styles.stack}>
          {insight ? (
            <View style={styles.insightRow}>
              <PatternSealEntrance key={sealKey} celebrate={celebrateSeal}>
                <ThresholdSealArtwork size={36} tone="plum" testID="patterns-insight-seal" />
              </PatternSealEntrance>
              <View style={styles.insightCopy}>
                <InsightCard title={insight.title} body={insight.body} variant="emphasized" />
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeader
              title="Tekrarlayan semboller"
              subtitle="Gelenek yorumlarından eşleşen terimler"
            />
            {snapshot.error ? (
              <AppText variant="caption" tone="mist">
                {snapshot.error}
              </AppText>
            ) : null}
            {symbols.length === 0 ? (
              <AppText variant="body" tone="mist">
                Henüz eşleşmiş sembol yok. Bir rüyayı yorumladığında burada görünür.
              </AppText>
            ) : (
              <View style={styles.statBlock}>
                {symbols.map((item, index) => (
                  <StatBar
                    key={item.label.toLocaleLowerCase('tr-TR')}
                    label={formatDisplayLabel(item.label)}
                    count={item.count}
                    max={snapshot.topSymbols[0]?.count ?? 1}
                    emphasized={index === 0}
                    index={index}
                    animateKey={barKey}
                  />
                ))}
                {snapshot.topSymbols.length > SYMBOL_PREVIEW ? (
                  <Pressable
                    hitSlop={HIT_SLOP}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showAllSymbols ? 'Sembolleri daralt' : 'Tüm sembolleri gör'
                    }
                    onPress={() => setShowAllSymbols((v) => !v)}
                    style={styles.more}>
                    <AppText variant="link">
                      {showAllSymbols ? 'Daha az göster' : 'Tümünü gör'}
                    </AppText>
                  </Pressable>
                ) : null}
                {snapshot.symbolCaseVariantsMerged ? (
                  <AppText variant="caption" tone="mist" style={styles.note}>
                    Aynı sembolün farklı yazımları (ör. Gece / GECE) tek satırda birleştirildi.
                  </AppText>
                ) : null}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <SectionHeader
              title="Duygu özeti"
              subtitle="Senin seçtiğin etiketler — klinik anlam taşımaz"
            />
            {emotions.length === 0 ? (
              <AppText variant="body" tone="mist">
                Duygu etiketi henüz yok.
              </AppText>
            ) : (
              <View style={styles.statBlock}>
                {emotions.map((item, index) => (
                  <StatBar
                    key={item.label}
                    label={formatDisplayLabel(item.label)}
                    count={item.count}
                    max={snapshot.emotionDistribution[0]?.count ?? 1}
                    emphasized={index === 0}
                    index={index}
                    animateKey={barKey}
                  />
                ))}
                {snapshot.emotionDistribution.length > EMOTION_PREVIEW ? (
                  <Pressable
                    hitSlop={HIT_SLOP}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showAllEmotions ? 'Duyguları daralt' : 'Tüm duyguları gör'
                    }
                    onPress={() => setShowAllEmotions((v) => !v)}
                    style={styles.more}>
                    <AppText variant="link">
                      {showAllEmotions ? 'Daha az göster' : 'Tümünü gör'}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>

          {(snapshot.thisMonthCount > 0 || snapshot.lastMonthCount > 0) && (
            <View style={styles.section}>
              <SectionHeader title="Aylar arası" subtitle="Yalnızca kayıt sayısı" />
              <AppText variant="body">
                Bu ay {snapshot.thisMonthCount}
                {snapshot.lastMonthCount > 0
                  ? ` · Geçen ay ${snapshot.lastMonthCount}`
                  : ' · Geçen ay için karşılaştırılacak kayıt yok'}
              </AppText>
            </View>
          )}

          <MethodologyNote />
        </View>
      )}
    </Screen>
  );
}

function MethodologyNote() {
  return (
    <View style={styles.method} accessibilityRole="summary">
      <AppText variant="label" tone="mist">
        Nasıl hesaplanır?
      </AppText>
      <AppText variant="caption" tone="mist" style={styles.methodBody}>
        Bu ekran yalnızca senin arşivindeki kayıtlardan ve senin ürettiğin gelenek
        yorumlarından sayar. Başka kullanıcılardan veya genel istatistiklerden veri
        karışmaz. Duygu etiketleri senin seçimindir — teşhis veya klinik yorum değildir.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  early: {
    gap: Spacing.four,
  },
  stack: {
    gap: Spacing.five,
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
  section: {
    gap: Spacing.two,
  },
  statBlock: {
    gap: Spacing.two,
  },
  more: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: Spacing.one,
  },
  note: {
    lineHeight: 20,
    marginTop: Spacing.one,
  },
  method: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  methodBody: {
    lineHeight: 22,
  },
});
