import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { Surface } from '@/components/ui/surface';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setDreamDraft } from '@/lib/dream-draft';
import { hapticLight, hapticWarning } from '@/lib/haptics';
import { requestMicrophonePermission } from '@/lib/permissions';
import { transcribeDreamAudio, uploadDreamAudio } from '@/lib/dreams';
import { useAuth } from '@/providers/auth-provider';

export type VoiceCaptureStatus =
  | 'idle'
  | 'permission_denied'
  | 'recording'
  | 'processing'
  | 'failed';

type VoiceCaptureProps = {
  /** Dedicated Anlat screen vs compact Bugün embed */
  variant?: 'screen' | 'embedded';
};

function formatDuration(millis: number): string {
  const totalSeconds = Math.max(0, Math.floor(millis / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function statusAnnouncement(status: VoiceCaptureStatus, paused: boolean): string | null {
  switch (status) {
    case 'permission_denied':
      return 'Mikrofon izni yok';
    case 'recording':
      return paused ? 'Kayıt duraklatıldı' : 'Kayıt sürüyor';
    case 'processing':
      return 'Sesin yazıya çevriliyor';
    case 'failed':
      return 'Kayıt başarısız';
    default:
      return null;
  }
}

/**
 * Shared voice capture — same prepare / record / stop / upload / transcribe path
 * as the original /dream/record screen. No fabricated waveforms.
 */
export function VoiceCapture({ variant = 'embedded' }: VoiceCaptureProps) {
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuth();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const submittingRef = useRef(false);

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const status: VoiceCaptureStatus = permissionDenied
    ? 'permission_denied'
    : busy
      ? 'processing'
      : error && !started
        ? 'failed'
        : started
          ? 'recording'
          : 'idle';

  const announce = useCallback((message: string) => {
    void AccessibilityInfo.announceForAccessibility(message);
  }, []);

  useEffect(() => {
    void (async () => {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        setPermissionDenied(true);
        setError('Mikrofon izni gerekli. Ayarlardan izin verip yeniden deneyin.');
        announce('Mikrofon izni yok');
        return;
      }
      setPermissionDenied(false);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
    })();
  }, [announce]);


  useEffect(() => {
    const label = statusAnnouncement(status, paused);
    if (!label) return;
    announce(label);
  }, [status, paused, announce]);

  const discardRecording = useCallback(async () => {
    try {
      if (recorderState.isRecording || started) {
        await recorder.stop();
      }
    } catch {
      // discard best-effort
    }
    submittingRef.current = false;
    setBusy(false);
    setStarted(false);
    setPaused(false);
    setError(null);
    announce('Kayıt iptal edildi');
  }, [announce, recorder, recorderState.isRecording, started]);

  const confirmDiscard = useCallback(() => {
    void hapticWarning();
    Alert.alert('Kaydı iptal et', 'Bu ses kaydı silinir. Emin misin?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'İptal et',
        style: 'destructive',
        onPress: () => {
          void discardRecording();
        },
      },
    ]);
  }, [discardRecording]);

  useEffect(() => {
    if (!started || busy) return;

    const onBack = () => {
      confirmDiscard();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [started, busy, confirmDiscard]);

  async function retryPermission() {
    setError(null);
    const granted = await requestMicrophonePermission();
    if (granted) {
      setPermissionDenied(false);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      announce('Mikrofon hazır');
      return;
    }
    setPermissionDenied(true);
    setError('Mikrofon izni gerekli. Ayarlardan izin verip yeniden deneyin.');
    await Linking.openSettings();
  }

  async function startRecording() {
    if (permissionDenied) {
      await retryPermission();
      return;
    }
    if (submittingRef.current || busy) return;
    setError(null);
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
      setStarted(true);
      setPaused(false);
      void hapticLight();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kayıt başlatılamadı.');
      setStarted(false);
    }
  }

  function pauseRecording() {
    recorder.pause();
    setPaused(true);
  }

  function resumeRecording() {
    recorder.record();
    setPaused(false);
  }

  async function finishRecording() {
    if (!user) {
      setError('Oturum bulunamadı.');
      setStarted(false);
      return;
    }
    if (submittingRef.current || busy) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);

    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        throw new Error('Kayıt dosyası bulunamadı.');
      }

      const durationSeconds = Math.max(1, Math.round(recorderState.durationMillis / 1000));
      const { path, error: uploadError } = await uploadDreamAudio(uri, user.id);
      if (uploadError) {
        throw uploadError;
      }

      const { transcript, error: transcribeError } = await transcribeDreamAudio({
        path,
        durationSeconds,
      });
      if (transcribeError) {
        throw transcribeError;
      }

      const text = (transcript ?? '').trim();
      if (text.length < 3) {
        throw new Error('Ses anlaşılamadı. Daha net anlatıp yeniden dene veya yazarak devam et.');
      }

      setDreamDraft({
        inputType: 'voice',
        transcript: text,
        editedTranscript: text,
        durationSeconds,
      });
      submittingRef.current = false;
      setBusy(false);
      setStarted(false);
      setPaused(false);
      router.replace('/dream/transcript');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Transkripsiyon başarısız.');
      submittingRef.current = false;
      setBusy(false);
      setStarted(false);
      setPaused(false);
    }
  }

  const recording = recorderState.isRecording && !paused;
  const isScreen = variant === 'screen';
  const statusLabel = statusAnnouncement(status, paused);

  const idleHint =
    'Dokunup anlat. Bitince metni düzenleyebilirsin.';
  const hint =
    status === 'permission_denied'
      ? 'Mikrofon izni gerekli. İzni açıp yeniden dene.'
      : status === 'processing'
        ? 'Sesin yazıya çevriliyor. Bu ekranda kal.'
        : status === 'recording'
          ? 'Rüyanı rahatça anlat. Ses yalnızca senin hesabında işlenir.'
          : idleHint;

  const micLabel =
    status === 'permission_denied'
      ? 'İzin ver'
      : !started
        ? 'Başlat'
        : paused
          ? 'Devam'
          : 'Duraklat';

  return (
    <Surface
      variant={isScreen ? 'plain' : 'emphasized'}
      padded={!isScreen}
      style={[styles.wrap, isScreen && styles.screenWrap]}>
      <View style={styles.copy}>
        <AppText variant="caption" tone="mist" style={styles.hint}>
          {hint}
        </AppText>
      </View>

      {statusLabel ? (
        <View
          style={[
            styles.statusBadge,
            {
              borderColor:
                status === 'recording' && !paused
                  ? theme.danger
                  : status === 'processing'
                    ? theme.primary
                    : theme.border,
              backgroundColor:
                status === 'recording' && !paused
                  ? theme.dangerMuted
                  : status === 'processing'
                    ? theme.accentMuted
                    : theme.surface,
            },
          ]}
          accessibilityLiveRegion="polite"
          accessibilityRole="text">
          {status === 'recording' && !paused ? (
            <View style={[styles.recDot, { backgroundColor: theme.danger }]} />
          ) : null}
          <AppText
            variant="label"
            style={{
              color:
                status === 'recording' && !paused
                  ? theme.danger
                  : status === 'processing'
                    ? theme.primary
                    : theme.mist,
            }}>
            {statusLabel}
          </AppText>
        </View>
      ) : null}

      <AppText
        variant="bodyBold"
        style={styles.timer}
        accessibilityLabel={`Süre ${formatDuration(recorderState.durationMillis)}`}>
        {formatDuration(recorderState.durationMillis)}
      </AppText>

      <View style={styles.micStage}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              status === 'permission_denied'
                ? 'Mikrofon iznini aç'
                : !started
                  ? 'Ses kaydını başlat'
                  : paused
                    ? 'Kaydı devam ettir'
                    : 'Kaydı duraklat'
            }
            accessibilityState={{ disabled: busy, busy, selected: recording }}
            disabled={busy}
            hitSlop={HIT_SLOP}
            onPress={() => {
              if (status === 'permission_denied') {
                void retryPermission();
              } else if (!started) {
                void startRecording();
              } else if (paused) {
                resumeRecording();
              } else {
                pauseRecording();
              }
            }}
            style={[
              styles.micButton,
              {
                backgroundColor:
                  status === 'permission_denied' || status === 'failed'
                    ? theme.dangerMuted
                    : recording
                      ? theme.primaryPressed
                      : theme.primary,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.border,
                opacity: busy ? 0.55 : 1,
              },
            ]}>
            <Icon
              name="mic"
              size={28}
              color={
                status === 'permission_denied' || status === 'failed'
                  ? theme.danger
                  : theme.accentContrast
              }
            />
            <AppText
              variant="label"
              style={{
                color:
                  status === 'permission_denied' || status === 'failed'
                    ? theme.danger
                    : theme.accentContrast,
              }}>
              {micLabel}
            </AppText>
          </Pressable>
      </View>

      {started && !busy ? (
        <View style={styles.actions}>
          <AppButton
            label="Bitir ve yazıya çevir"
            variant="primary"
            accessibilityLabel="Kaydı bitir ve yazıya çevir"
            onPress={() => void finishRecording()}
          />
          <AppButton
            label="İptal et"
            variant="ghost"
            accessibilityLabel="Kaydı iptal et"
            onPress={confirmDiscard}
          />
        </View>
      ) : null}

      {busy ? (
        <View style={styles.processing} accessibilityLiveRegion="assertive">
          <AppText variant="bodyBold" style={{ color: theme.primary, textAlign: 'center' }}>
            Sesin yazıya çevriliyor
          </AppText>
          <AppButton label="İşleniyor…" loading disabled />
        </View>
      ) : null}

      {error ? (
        <AppText
          variant="caption"
          style={{ color: theme.danger, textAlign: 'center' }}
          accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      {status === 'permission_denied' ? (
        <View style={styles.actions}>
          <AppButton
            label="İzni yeniden dene"
            variant="secondary"
            onPress={() => void retryPermission()}
          />
          <AppButton
            label="Ayarları aç"
            variant="ghost"
            accessibilityLabel="Sistem ayarlarını aç"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}

      {status === 'failed' ? (
        <AppButton
          label="Yeniden dene"
          variant="secondary"
          onPress={() => {
            setError(null);
            void startRecording();
          }}
        />
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    width: '100%',
  },
  screenWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.three,
  },
  copy: {
    width: '100%',
    paddingHorizontal: Spacing.one,
  },
  hint: {
    textAlign: 'center',
    lineHeight: 20,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: MIN_TOUCH - 12,
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timer: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
    marginTop: Spacing.half,
  },
  micStage: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.one,
  },
  micButton: {
    width: 112,
    height: 112,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  actions: {
    width: '100%',
    gap: Spacing.two,
  },
  processing: {
    width: '100%',
    gap: Spacing.two,
    alignItems: 'stretch',
  },
});
