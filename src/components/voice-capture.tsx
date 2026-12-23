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
  /** Normalised 0–1 input level while actively recording; null otherwise. */
  onLevel?: (level: number | null) => void;
};

export const MIC_SIZE_EMBEDDED = 76;

const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
const METERING_FLOOR_DB = -50;
const METERING_UNKNOWN_LEVEL = 0.3;

function normalizeMetering(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return METERING_UNKNOWN_LEVEL;
  return Math.min(1, Math.max(0, (db - METERING_FLOOR_DB) / -METERING_FLOOR_DB));
}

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
export function VoiceCapture({ variant = 'embedded', onLevel }: VoiceCaptureProps) {
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuth();
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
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

  useEffect(() => {
    onLevel?.(recording ? normalizeMetering(recorderState.metering) : null);
  }, [onLevel, recording, recorderState.metering]);

  useEffect(() => () => onLevel?.(null), [onLevel]);
  const blocked = status === 'permission_denied' || status === 'failed';
  const statusMessage =
    status === 'permission_denied'
      ? 'Mikrofon izni gerekli. İzni açıp yeniden dene.'
      : status === 'processing'
        ? 'Sesin yazıya çevriliyor'
        : status === 'failed'
          ? (error ?? 'Kayıt başarısız. Yeniden dene.')
          : null;

  return (
    <View style={[styles.wrap, isScreen && styles.screenWrap]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          status === 'permission_denied'
            ? 'Mikrofon iznini aç'
            : !started
              ? 'Sesle anlat'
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
          } else if (status === 'failed') {
            setError(null);
            void startRecording();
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
          !isScreen && styles.micButtonEmbedded,
          {
            backgroundColor: blocked
              ? theme.dangerMuted
              : recording
                ? theme.primaryPressed
                : theme.primary,
            opacity: busy ? 0.55 : 1,
          },
        ]}>
        <Icon
          name="mic"
          size={28}
          color={blocked ? theme.danger : theme.accentContrast}
        />
      </Pressable>

      {started && !busy ? (
        <AppText
          variant="bodyBold"
          style={styles.timer}
          accessibilityLabel={`Süre ${formatDuration(recorderState.durationMillis)}`}>
          {formatDuration(recorderState.durationMillis)}
        </AppText>
      ) : null}

      {!started && !busy && !blocked ? (
        <AppText variant="label" tone="primary">
          Sesle anlat
        </AppText>
      ) : null}

      {statusMessage ? (
        <AppText
          variant="caption"
          style={{ color: blocked ? theme.danger : theme.mist, textAlign: 'center' }}
          accessibilityRole={blocked ? 'alert' : 'text'}
          accessibilityLiveRegion="polite">
          {statusMessage}
        </AppText>
      ) : null}

      {started && !busy ? (
        <View style={styles.actions}>
          <AppButton
            label="Bitir"
            variant="primary"
            accessibilityLabel="Kaydı bitir ve yazıya çevir"
            onPress={() => void finishRecording()}
          />
          <AppButton
            label="İptal"
            variant="ghost"
            accessibilityLabel="Kaydı iptal et"
            onPress={confirmDiscard}
          />
        </View>
      ) : null}

      {busy ? (
        <AppButton label="İşleniyor…" loading disabled />
      ) : null}

      {blocked ? (
        <View style={styles.actions}>
          <AppButton
            label="Yeniden dene"
            variant="secondary"
            onPress={() => {
              if (status === 'permission_denied') {
                void retryPermission();
                return;
              }
              setError(null);
              void startRecording();
            }}
          />
          {status === 'permission_denied' ? (
            <AppButton
              label="Ayarları aç"
              variant="ghost"
              accessibilityLabel="Sistem ayarlarını aç"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    width: '100%',
  },
  screenWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.three,
  },
  timer: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  micButton: {
    width: 88,
    height: 88,
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonEmbedded: {
    width: MIC_SIZE_EMBEDDED,
    height: MIC_SIZE_EMBEDDED,
  },
  actions: {
    width: '100%',
    gap: Spacing.two,
  },
});
