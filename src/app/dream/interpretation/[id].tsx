import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DreamSummary } from '@/components/interpretation/dream-summary';
import { RetryNotice } from '@/components/interpretation/retry-notice';
import { TraditionCard } from '@/components/interpretation/tradition-card';
import { TraditionalSection } from '@/components/interpretation/traditional-section';
import { Pearl } from '@/components/pearl';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Disclaimer } from '@/components/ui/disclaimer';
import { Icon } from '@/components/ui/icon';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { CREDITS_UI_ENABLED } from '@/constants/features';
import { Spacing } from '@/constants/theme';
import { useCredits } from '@/hooks/use-credits';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { canInterpret, isUnreadableBy, suggestTradition } from '@/lib/analysis-requests';
import { fetchDreamPage, type DreamPage } from '@/lib/interpretations';
import { useTraditionRequest } from '@/lib/tradition-requests';
import { OTHER_TRADITIONS } from '@/lib/traditions';

const AI_DISCLAIMER =
  'Tabirler yapay zekâ ile hazırlanır. Sembolik ve öz farkındalık amaçlıdır; psikolojik veya tıbbi değerlendirme değildir.';

type PageState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'missing' }
  | { status: 'ready'; page: DreamPage };

/** Drawn here because this is usually the first page of its stack, where none appears. */
function BackButton() {
  const router = useRouter();
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Geri"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={styles.back}>
      <Icon name="chevronLeft" size={20} color={theme.primary} />
    </Pressable>
  );
}

function CreditBadge() {
  const { balance } = useCredits();
  return (
    <View accessible accessibilityLabel={`${balance} kredi`} style={styles.credits}>
      <Pearl kind="dreamless" size={14} />
      <AppText variant="label" tone="gold">
        {`${balance} kredi`}
      </AppText>
    </View>
  );
}

export default function InterpretationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A different dream starts from a clean page.
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Yorum',
          headerLeft: () => <BackButton />,
          headerRight: CREDITS_UI_ENABLED ? () => <CreditBadge /> : undefined,
        }}
      />
      <Interpretation key={id} id={id} />
    </>
  );
}

function Interpretation({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<PageState>({ status: 'loading' });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    fetchDreamPage(id).then(
      (page) => {
        if (current) setState(page ? { status: 'ready', page } : { status: 'missing' });
      },
      (e: Error) => {
        console.warn('dream page', e.message);
        if (current) setState({ status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt, id]);

  if (state.status === 'ready') return <DreamReading page={state.page} />;

  return (
    <Screen edges={['bottom']} contentStyle={styles.center}>
      {state.status === 'loading' ? (
        <LoadingState label="Rüya yükleniyor…" />
      ) : state.status === 'failed' ? (
        <RetryNotice
          message="Rüyan yüklenemedi. Bağlantına bakıp yeniden dene."
          onRetry={() => {
            setState({ status: 'loading' });
            setAttempt(attempt + 1);
          }}
        />
      ) : (
        <>
          <AppText variant="body" tone="mist" style={styles.centered}>
            Rüya bulunamadı.
          </AppText>
          <AppButton label="Geri dön" onPress={() => router.back()} />
        </>
      )}
    </Screen>
  );
}

function DreamReading({ page }: { page: DreamPage }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const { dream, analyses, legacyText } = page;
  const savedFor = (tradition: string) => analyses.find((row) => row.tradition === tradition);

  const request = useTraditionRequest(dream.id, 'turk_islam');
  const traditional = request.status === 'done' ? request.analysis : savedFor('turk_islam');
  const suggested = traditional ? suggestTradition(traditional)?.id : undefined;
  const cards = [...OTHER_TRADITIONS].sort(
    (a, b) => Number(b.id === suggested) - Number(a.id === suggested),
  );

  const readable = canInterpret(dream) || analyses.length > 0 || legacyText !== null;

  return (
    <Screen edges={[]} scroll fadeEdges contentStyle={styles.content}>
      <DreamSummary dream={dream} />

      {readable ? (
        <>
          <TraditionalSection
            dream={dream}
            saved={savedFor('turk_islam')}
            legacyText={legacyText}
            reduced={reduced}
          />
          <View style={styles.cards}>
            <AppText variant="subtitle" accessibilityRole="header">
              Başka bir gözle bak
            </AppText>
            {cards.map((tradition) => (
              <TraditionCard
                key={tradition.id}
                dream={dream}
                tradition={tradition}
                saved={savedFor(tradition.id)}
                featured={tradition.id === suggested}
                unreadable={isUnreadableBy(traditional, tradition.id)}
                reduced={reduced}
              />
            ))}
          </View>
          <Disclaimer text={AI_DISCLAIMER} />
        </>
      ) : (
        <AppText variant="body" tone="mist">
          {dream.input_type === 'feeling_only'
            ? 'Sadece his kayıtları için tabir hazırlanmaz; bu da geçerli bir günlük kaydıdır.'
            : 'Bu kayıtta tabir için yeterli metin yok.'}
        </AppText>
      )}

      <AppButton label="Günlüğe dön" onPress={() => router.dismissTo('/archive')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  credits: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingHorizontal: Spacing.two,
  },
  center: { justifyContent: 'center' },
  centered: { textAlign: 'center' },
  content: { paddingTop: Spacing.three },
  cards: { gap: Spacing.three },
});
