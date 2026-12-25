/**
 * Uploads a recording and has it transcribed. No runtime imports, so `node --test`
 * can load it directly.
 */

export const RECORDING_GONE =
  'Ses kaydına artık ulaşılamıyor. Rüyanı yeniden kaydet veya yazarak ekle.';

export type TranscriptionResult = {
  transcript: string | null;
  error: Error | null;
  /** Set by the server; see supabase/functions/transcribeDream/transcription.ts. */
  code: string | null;
};

/** After these the server no longer has the file. */
export function isGoneFromServer(code: string | null): boolean {
  return code === 'audio_missing' || code === 'audio_too_long';
}

type Steps = {
  hasLocalCopy: () => Promise<boolean>;
  upload: () => Promise<{ path: string; error: Error | null }>;
  transcribe: (path: string) => Promise<TranscriptionResult>;
  /** Deletes an uploaded copy nobody needs any more. */
  discard: (path: string) => void;
  /** False once the recording has been thrown away. */
  isCurrent: () => boolean;
};

/**
 * Null when the recording was thrown away meanwhile. `take.path` is the uploaded copy
 * a retry can reuse; if the server has lost it, the one on the phone is sent once more.
 */
export async function sendRecording(
  take: { path: string | null },
  steps: Steps,
): Promise<string | null> {
  for (let attempt = 1; ; attempt += 1) {
    if (!take.path) {
      const exists = await steps.hasLocalCopy();
      if (!steps.isCurrent()) return null;
      if (!exists) throw new Error(RECORDING_GONE);

      const { path, error } = await steps.upload();
      if (!steps.isCurrent()) {
        if (path) steps.discard(path);
        return null;
      }
      if (error) throw error;
      take.path = path;
    }

    const path = take.path;
    const { transcript, error, code } = await steps.transcribe(path);
    if (!steps.isCurrent()) {
      if (error) steps.discard(path);
      return null;
    }
    if (!error || isGoneFromServer(code)) take.path = null;
    if (!error) return transcript ?? '';
    if (code !== 'audio_missing' || attempt > 1) throw error;
  }
}
