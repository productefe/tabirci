/** Removes every recording of one account. */
import { type AudioBucket, listFiles, PAGE_SIZE } from "../_shared/audio.ts";

/** Throws when any file could not be listed or is still there afterwards. */
export async function removeAllAudio(bucket: AudioBucket, userId: string): Promise<number> {
  const files = (await listFiles(bucket, userId)).map(({ path }) => path);
  for (let start = 0; start < files.length; start += PAGE_SIZE) {
    const { error } = await bucket.remove(files.slice(start, start + PAGE_SIZE));
    if (error) throw new Error(error.message);
  }
  if (files.length > 0 && (await listFiles(bucket, userId)).length > 0) {
    throw new Error("audio files left behind");
  }
  return files.length;
}
