/** From an uploaded recording to its text. The quota is the caller's business. */
import {
  errorCode,
  isMissing,
  MAX_AUDIO_BYTES,
  type RemoveBucket,
  removeWithRetry,
  type StorageError,
} from "../_shared/audio.ts";
import { TranscriptionError } from "../_shared/llm.ts";

export type RecordingBucket = RemoveBucket & {
  info(path: string): PromiseLike<{ data: { size?: number } | null; error: StorageError }>;
  download(path: string): PromiseLike<{ data: Blob | null; error: StorageError }>;
};

export type Outcome =
  | { ok: true; transcript: string }
  | { ok: false; status: number; body: { error: string; code: string } };

/** The app reads these codes; see src/lib/dreams.ts. */
const failure = (status: number, code: string, error: string): Outcome => ({
  ok: false,
  status,
  body: { error, code },
});

function unreadable(error: StorageError): Outcome {
  if (isMissing(error)) {
    return failure(404, "audio_missing", "Ses dosyası sunucuda bulunamadı. Yeniden dene.");
  }
  console.error("audio read failed", errorCode(error));
  return failure(502, "audio_unreadable", "Ses dosyasına ulaşılamadı. Yeniden dene.");
}

async function tooLong(bucket: RecordingBucket, path: string): Promise<Outcome> {
  await removeWithRetry(bucket, path);
  return failure(413, "audio_too_long", "Kayıt çok uzun. Daha kısa bir kayıtla yeniden dene.");
}

export async function transcribeRecording(
  bucket: RecordingBucket,
  path: string,
  transcribe: (file: File) => Promise<string>,
): Promise<Outcome> {
  const { data: info, error: infoError } = await bucket.info(path);
  if (infoError) return unreadable(infoError);
  if ((info?.size ?? 0) > MAX_AUDIO_BYTES) return await tooLong(bucket, path);

  const { data: blob, error: downloadError } = await bucket.download(path);
  if (downloadError || !blob) return unreadable(downloadError);
  // Storage may leave the size out of its answer.
  if (blob.size > MAX_AUDIO_BYTES) return await tooLong(bucket, path);

  const file = new File([blob], path.split("/").pop() || "dream.m4a", {
    type: blob.type || "audio/mp4",
  });
  let transcript: string;
  try {
    transcript = await transcribe(file);
  } catch (error) {
    console.error("transcription failed", error instanceof TranscriptionError ? error.code : "unknown");
    return failure(502, "transcription_failed", "Ses yazıya çevrilemedi. Biraz sonra yeniden dene.");
  }

  await removeWithRetry(bucket, path);
  return { ok: true, transcript };
}
