import { RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { useKeepAwake } from 'expo-keep-awake';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { normalizeMetering, reachedRecordingLimit, type VoiceStatus } from '@/lib/capture';
import { consentStore } from '@/lib/consent-store';
import { clearDreamDraft, getDreamDraft, setDreamDraft } from '@/lib/dream-draft';
import { removeDreamAudio, transcribeDreamAudio, uploadDreamAudio } from '@/lib/dreams';
import { hapticLight } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** Speech needs no stereo: mono AAC at 64 kbit/s, still .m4a at 44.1 kHz. */
const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
};
const AUDIO_MODE = { allowsRecording: true, playsInSilentMode: true };
const TICK_MS = 100;

const ANNOUNCEMENTS: Partial<Record<VoiceStatus, string>> = {
  recording: 'Kayıt sürüyor',
  paused: 'Kayıt duraklatıldı',
  processing: 'Sesin yazıya çevriliyor',
  failed: 'Ses yazıya çevrilemedi',
};

/** The one recording in progress, bound to the account that started it. */
type Take = {
  owner: string;
  uri: string | null;
  millis: number;
  /** Uploaded copy that a retry can reuse. */
  path: string | null;
};

type VoiceRecorderValue = {
  status: VoiceStatus;
  /** Whole seconds recorded; stands still while paused. */
  seconds: number;
  error: string | null;
  /** 0–1 microphone level; 0 whenever nothing is being recorded. */
  level: SharedValue<number>;
  /** Microphone permission must already be granted. */
  start: () => Promise<void>;
  resume: () => Promise<void>;
  /** Stops and transcribes; after a failure, sends the same audio again. */
  finish: () => Promise<void>;
  /** Stops and deletes the recording. Safe to call at any time. */
  discard: () => void;
};

const VoiceRecorderContext = createContext<VoiceRecorderValue | null>(null);

export function useVoiceRecorder(): VoiceRecorderValue {
  const value = useContext(VoiceRecorderContext);
  if (!value) throw new Error('useVoiceRecorder must be used inside VoiceRecorderProvider');
  return value;
}

function KeepAwake() {
  useKeepAwake();
  return null;
}

async function deleteLocal(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // The cache directory is cleaned by the system anyway.
  }
}

/** Owns the recorder above the navigator, so recording can start before its page opens. */
export function VoiceRecorderProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const level = useSharedValue(0);
  const [status, setStatusState] = useState<VoiceStatus>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  /** Read synchronously, so a second tap in the same frame is already locked out. */
  const statusRef = useRef<VoiceStatus>('idle');
  const take = useRef<Take | null>(null);
  /** Bumped on start and discard; work begun under an older number is dropped. */
  const run = useRef(0);

  const setStatus = useCallback((next: VoiceStatus) => {
    if (statusRef.current === next) return;
    statusRef.current = next;
    setStatusState(next);
    const message = ANNOUNCEMENTS[next];
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, []);

  const readDuration = useCallback(() => {
    const current = take.current;
    if (!current) return;
    // The recorder reports 0 once stopped, so the last known length wins.
    current.millis = Math.max(current.millis, recorder.getStatus().durationMillis);
    setSeconds(Math.floor(current.millis / 1000));
  }, [recorder]);

  const holdForSystem = useCallback(() => {
    if (statusRef.current !== 'recording') return;
    readDuration();
    try {
      // Also cancels expo-audio's own resume when the app returns.
      recorder.pause();
    } catch {
      // Already stopped by the system.
    }
    level.set(0);
    setStatus('paused');
  }, [level, readDuration, recorder, setStatus]);

  const start = useCallback(async () => {
    if (!userId || (statusRef.current !== 'idle' && statusRef.current !== 'done')) return;
    run.current += 1;
    const id = run.current;
    const current: Take = { owner: userId, uri: null, millis: 0, path: null };
    take.current = current;
    setError(null);
    setSeconds(0);
    setStatus('starting');
    try {
      await setAudioModeAsync(AUDIO_MODE);
      await recorder.prepareToRecordAsync();
      if (id !== run.current) return;
      recorder.record();
      current.uri = recorder.uri;
      setStatus('recording');
      void hapticLight();
    } catch (e) {
      if (id !== run.current) return;
      take.current = null;
      setError(e instanceof Error ? e.message : 'Kayıt başlatılamadı.');
      setStatus('idle');
    }
  }, [recorder, setStatus, userId]);

  const resume = useCallback(async () => {
    if (statusRef.current !== 'paused') return;
    const id = run.current;
    const stillPaused = () => id === run.current && statusRef.current === 'paused';
    try {
      // A call deactivates the audio session.
      await setAudioModeAsync(AUDIO_MODE);
      if (!stillPaused()) return;
      recorder.record();
      if (!recorder.getStatus().isRecording) throw new Error('not recording');
      setError(null);
      setStatus('recording');
    } catch {
      if (stillPaused()) {
        setError('Kayıt sürdürülemedi. Yeniden dene veya buraya kadarını Bitir ile gönder.');
      }
    }
  }, [recorder, setStatus]);

  const finish = useCallback(async () => {
    const current = take.current;
    const from = statusRef.current;
    if (!current || (from !== 'recording' && from !== 'paused' && from !== 'failed')) return;
    const id = run.current;
    if (from !== 'failed') readDuration();
    level.set(0);
    setError(null);
    setStatus('processing');

    try {
      if (from !== 'failed') {
        try {
          await recorder.stop();
        } catch {
          // Already stopped by the system; the file is what matters.
        }
      }
      if (id !== run.current) return;
      if (!current.uri) throw new Error('Kayıt dosyası bulunamadı.');

      // Read from the account now: it may have been withdrawn on another phone.
      await consentStore.assertFresh();
      if (id !== run.current) return;

      const durationSeconds = Math.max(1, Math.round(current.millis / 1000));
      const reused = current.path;
      if (!current.path) {
        const { path, error: uploadError } = await uploadDreamAudio(current.uri, current.owner);
        if (id !== run.current) {
          if (path) void removeDreamAudio(path);
          return;
        }
        if (uploadError) throw uploadError;
        current.path = path;
      }

      const { transcript, error: transcribeError } = await transcribeDreamAudio({
        path: current.path,
        durationSeconds,
      });
      if (id !== run.current) return;
      if (transcribeError) {
        if (reused) {
          // The copy may be gone from the server: upload afresh next time.
          void removeDreamAudio(reused);
          current.path = null;
        }
        throw transcribeError;
      }
      // The function deletes the uploaded copy once it has been read.
      current.path = null;

      const text = (transcript ?? '').trim();
      if (text.length < 3) {
        throw new Error('Ses anlaşılamadı. Yeniden dene veya yazarak devam et.');
      }

      setDreamDraft({
        inputType: 'voice',
        transcript: text,
        editedTranscript: text,
        durationSeconds,
      });
      take.current = null;
      void deleteLocal(current.uri);
      setStatus('done');
    } catch (e) {
      if (id !== run.current) return;
      setError(e instanceof Error ? e.message : 'Transkripsiyon başarısız.');
      setStatus('failed');
    }
  }, [level, readDuration, recorder, setStatus]);

  useEffect(() => {
    if (status !== 'recording') return;
    const timer = setInterval(() => {
      const state = recorder.getStatus();
      if (!state.isRecording || AppState.currentState === 'background') {
        holdForSystem();
        return;
      }
      readDuration();
      if (take.current && reachedRecordingLimit(take.current.millis)) {
        // Same path and same lock as the button, so only one of them gets through.
        void finish();
        return;
      }
      level.set(withTiming(normalizeMetering(state.metering), { duration: TICK_MS }));
    }, TICK_MS);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') holdForSystem();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [finish, holdForSystem, level, readDuration, recorder, status]);

  const discard = useCallback(() => {
    const current = take.current;
    const from = statusRef.current;
    if (from === 'idle' || from === 'done') return;
    run.current += 1;
    take.current = null;
    level.set(0);
    setError(null);
    setStatus('idle');
    void (async () => {
      if (from === 'starting' || from === 'recording' || from === 'paused') {
        try {
          await recorder.stop();
        } catch {
          // Nothing was running.
        }
      }
      if (current?.uri) await deleteLocal(current.uri);
      if (current?.path && from === 'failed') await removeDreamAudio(current.path);
    })();
  }, [level, recorder, setStatus]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (take.current && take.current.owner !== session?.user.id) discard();
      if (event === 'SIGNED_OUT' && getDreamDraft()?.inputType === 'voice') clearDreamDraft();
    });
    return () => subscription.unsubscribe();
  }, [discard]);

  const value = useMemo(
    () => ({ status, seconds, error, level, start, resume, finish, discard }),
    [status, seconds, error, level, start, resume, finish, discard],
  );

  return (
    <VoiceRecorderContext.Provider value={value}>
      {children}
      {status === 'recording' ? <KeepAwake /> : null}
    </VoiceRecorderContext.Provider>
  );
}
