import { useIsFocused, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';

import { HomeScene } from '@/components/home-scene';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { formatDuration, inLastMinute, needsDiscardConfirm } from '@/lib/capture';
import { hapticWarning } from '@/lib/haptics';
import { useAiConsent } from '@/providers/ai-consent-provider';
import { useVoiceRecorder } from '@/providers/voice-recorder-provider';

/** Sesle anlat — the recording itself lives in VoiceRecorderProvider. */
export default function RecordScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { status, seconds, error, level, resume, finish, discard } = useVoiceRecorder();

  const consent = useAiConsent();

  const guarded = needsDiscardConfirm(status, seconds);

  const confirmDiscard = useCallback(() => {
    void hapticWarning();
    Alert.alert('Kaydı iptal et', 'Bu ses kaydı silinir. Emin misin?', [
      { text: 'Devam et', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: discard },
    ]);
  }, [discard]);

  const disablePrevention = usePreventRemove(guarded, confirmDiscard);

  // The only two ways out: a finished transcript, or nothing left to record.
  useEffect(() => {
    if (!focused) return;
    if (status === 'done') {
      disablePrevention();
      router.replace('/dream/transcript');
    } else if (status === 'idle') {
      disablePrevention();
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }
  }, [disablePrevention, focused, router, status]);

  // Swiping back within the first seconds leaves without asking.
  useEffect(() => discard, [discard]);

  /** Without consent the recording waits here; trying again asks for it first. */
  async function retry() {
    const refused = consent.status === 'refused' || consent.status === 'unasked';
    if (refused && !(await consent.ask())) return;
    void finish();
  }

  const paused = status === 'paused';
  const failed = status === 'failed';
  const processing = status === 'processing' || status === 'done';

  return (
    <Screen edges={['top', 'bottom']} padded={false}>
      <View style={styles.timerRow}>
        <AppText
          variant="brand"
          tone="primary"
          style={styles.timer}
          accessibilityLabel={`Süre ${formatDuration(seconds)}`}>
          {formatDuration(seconds)}
        </AppText>
        {inLastMinute(status, seconds) ? (
          <AppText
            variant="caption"
            tone="mist"
            style={styles.lastMinute}
            accessibilityLiveRegion="polite">
            Son 1 dakika
          </AppText>
        ) : null}
      </View>

      <View style={styles.scene}>
        <HomeScene
          width={Math.min(width, MaxContentWidth)}
          level={level}
          active={status === 'recording'}
        />
        {paused ? (
          <View style={styles.paused}>
            <AppText variant="bodyBold" tone="primary">
              Kayıt duraklatıldı
            </AppText>
            <AppButton
              label="Sürdür"
              accessibilityLabel="Kaydı sürdür"
              style={styles.resume}
              onPress={() => void resume()}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        {error ? (
          <AppText
            variant="caption"
            tone="danger"
            style={styles.message}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        {processing ? (
          <AppText variant="caption" tone="mist" style={styles.message}>
            Sesin yazıya çevriliyor
          </AppText>
        ) : null}
        <AppButton
          label={failed ? 'Yeniden dene' : 'Bitir'}
          variant={paused ? 'secondary' : 'primary'}
          accessibilityLabel={failed ? 'Yazıya çevirmeyi yeniden dene' : 'Kaydı bitir ve yazıya çevir'}
          loading={processing}
          disabled={status === 'starting' || status === 'idle'}
          style={styles.finish}
          onPress={() => void (failed ? retry() : finish())}
        />
        <AppButton
          label="İptal"
          variant="ghost"
          accessibilityLabel="Kaydı iptal et"
          disabled={processing}
          onPress={guarded ? confirmDiscard : discard}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  timerRow: {
    alignItems: 'center',
    paddingTop: Spacing.five,
  },
  timer: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  /** Out of the flow, so the lake does not move when it appears. */
  lastMinute: { position: 'absolute', bottom: -Spacing.four },
  scene: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paused: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  resume: {
    minWidth: 220,
    minHeight: 64,
  },
  actions: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  message: { textAlign: 'center' },
  finish: { minHeight: 60 },
});
