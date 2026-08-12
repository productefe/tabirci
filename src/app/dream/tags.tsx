import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { DreamTraceReveal } from '@/components/motifs/dream-trace-reveal';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { LoadingState } from '@/components/ui/loading-state';
import { EmotionChip } from '@/components/ui/symbol-chip';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { EMOTIONS, type Emotion } from '@/constants/taxonomies';
import { Motion } from '@/constants/motion';
import { Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { clearDreamDraft, getDreamDraft, hydrateDreamDraft, type DreamDraft } from '@/lib/dream-draft';
import { createDream, type DreamRow } from '@/lib/dreams';
import { hapticSuccess } from '@/lib/haptics';

const INTENSITY_LABELS = ['Çok hafif', 'Hafif', 'Orta', 'Yoğun', 'Çok yoğun'] as const;
const CLARITY_LABELS = ['Bulanık', 'Zayıf', 'Orta', 'Net', 'Çok net'] as const;

function ScalePicker({
  label,
  value,
  labels,
  onChange,
}: {
  label: string;
  value: number;
  labels: readonly string[];
  onChange: (n: number) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.scaleBlock}>
      <SectionHeader title={label} subtitle={labels[value - 1]} />
      <View style={styles.scaleRow}>
        {[1, 2, 3, 4, 5].map((n) => {
          const selected = value === n;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${n}, ${labels[n - 1]}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(n)}
              style={[
                styles.scaleChip,
                {
                  backgroundColor: selected ? theme.ink : theme.surface,
                  borderColor: selected ? theme.ink : theme.border,
                  borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                },
              ]}>
              <AppText
                variant="label"
                style={{ color: selected ? theme.accentContrast : theme.ink }}>
                {n}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TagsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [draft, setDraft] = useState<DreamDraft | null>(() => getDreamDraft());
  const [hydrating, setHydrating] = useState(() => !getDreamDraft());
  const isFeelingOnly = draft?.inputType === 'feeling_only';
  const [emotion, setEmotion] = useState<Emotion | null>(null);
  const [intensity, setIntensity] = useState(3);
  const [clarity, setClarity] = useState(3);
  const [isNightmare, setIsNightmare] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedDream, setSavedDream] = useState<DreamRow | null>(null);
  const navigatedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hydrated = (await hydrateDreamDraft()) ?? getDreamDraft();
      if (cancelled) return;
      setDraft(hydrated);
      setHydrating(false);
      if (!hydrated) {
        router.replace('/');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const finishReveal = useCallback(() => {
    if (!savedDream || navigatedRef.current) return;
    navigatedRef.current = true;
    if (savedDream.input_type === 'feeling_only') {
      router.replace('/');
      return;
    }
    router.replace(`/dream/interpretation/${savedDream.id}`);
  }, [router, savedDream]);

  useEffect(() => {
    if (!savedDream || reduced) return;
    const safety = setTimeout(() => {
      finishReveal();
    }, Motion.traceReveal + 300);
    return () => clearTimeout(safety);
  }, [finishReveal, reduced, savedDream]);

  async function handleSave() {
    if (!draft || loading || savedDream) {
      return;
    }
    if (!emotion) {
      setError('Ana duyguyu seç.');
      return;
    }

    setLoading(true);
    setError(null);

    const { data: dream, error: saveError } = await createDream({
      inputType: draft.inputType,
      transcript: draft.transcript ?? null,
      editedTranscript: draft.editedTranscript ?? null,
      mainEmotion: emotion,
      intensity,
      clarity,
      isNightmare,
    });

    if (saveError || !dream) {
      setLoading(false);
      setError(saveError?.message ?? 'Kayıt başarısız.');
      return;
    }

    clearDreamDraft();
    setLoading(false);
    void hapticSuccess();
    setSavedDream(dream);

    if (reduced) {
      if (dream.input_type === 'feeling_only') {
        router.replace('/');
      } else {
        router.replace(`/dream/interpretation/${dream.id}`);
      }
    }
  }

  if (savedDream && !reduced) {
    return (
      <Screen edges={['bottom']} contentStyle={styles.success}>
        <AppText variant="subtitle">Kaydedildi</AppText>
        <DreamTraceReveal width={200} tone="gold" onFinished={finishReveal} />
      </Screen>
    );
  }

  if (hydrating || !draft) {
    return (
      <Screen edges={['bottom']} contentStyle={styles.success}>
        <LoadingState label="Hazırlanıyor…" />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} scroll contentStyle={styles.content}>
      <View style={styles.intro}>
        <AppText variant="title">
          {isFeelingOnly ? 'His kaydı' : 'Etiketle'}
        </AppText>
        <AppText variant="body" tone="mist" style={styles.introBody}>
          {isFeelingOnly
            ? 'Bu da geçerli bir günlük kaydı. Ana duygunu seç; isteğe bağlı yoğunluk ve netlik ekle.'
            : 'Ana duygu zorunlu. Yoğunluk ve netlik yorumu zenginleştirir.'}
        </AppText>
      </View>

      <SectionHeader title="Ana duygu" subtitle="Tek seçim" />
      <View style={styles.emotionGrid}>
        {EMOTIONS.map((item) => (
          <EmotionChip
            key={item}
            emotion={item}
            selected={emotion === item}
            onPress={() => {
              setEmotion(item);
              if (error) setError(null);
            }}
          />
        ))}
      </View>

      <ScalePicker
        label="Yoğunluk"
        value={intensity}
        labels={INTENSITY_LABELS}
        onChange={setIntensity}
      />
      <ScalePicker
        label={isFeelingOnly ? 'Uyku netliği' : 'Netlik'}
        value={clarity}
        labels={CLARITY_LABELS}
        onChange={setClarity}
      />

      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: isNightmare }}
        accessibilityLabel="Kabus muydu"
        onPress={() => setIsNightmare((v) => !v)}
        style={styles.nightmareRow}>
        <View style={styles.nightmareCopy}>
          <AppText variant="bodyBold">Kabus muydu?</AppText>
          <AppText variant="caption" tone="mist">
            İşaretlersen arşivde ayrı görünür
          </AppText>
        </View>
        <Switch
          value={isNightmare}
          onValueChange={setIsNightmare}
          trackColor={{ true: theme.danger, false: theme.border }}
          thumbColor={theme.surfaceElevated}
          ios_backgroundColor={theme.border}
        />
      </Pressable>

      {error ? (
        <AppText variant="caption" style={{ color: theme.danger }} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <AppButton
        label={isFeelingOnly ? 'Kaydet' : 'Kaydet ve yorumla'}
        loading={loading}
        disabled={loading}
        accessibilityLabel={isFeelingOnly ? 'His kaydını kaydet' : 'Kaydet ve yoruma geç'}
        onPress={() => void handleSave()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: Spacing.five,
  },
  success: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.four,
  },
  intro: {
    gap: Spacing.two,
    marginBottom: Spacing.one,
  },
  introBody: {
    lineHeight: 24,
  },
  emotionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  scaleBlock: { gap: Spacing.two },
  scaleRow: { flexDirection: 'row', gap: Spacing.two },
  scaleChip: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nightmareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: 44,
    marginTop: Spacing.two,
  },
  nightmareCopy: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
});
