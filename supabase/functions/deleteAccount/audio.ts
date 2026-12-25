/** Removes every recording of one account. No imports, so `node --test` can load it. */

/** Storage lists and removes at most 1000 files per request. */
export const PAGE_SIZE = 1000;

type StorageError = { message: string } | null;

export type AudioBucket = {
  list(
    path: string,
    options: { limit: number; offset: number; sortBy: { column: string; order: string } },
  ): PromiseLike<{ data: { id: string | null; name: string }[] | null; error: StorageError }>;
  remove(paths: string[]): PromiseLike<{ error: StorageError }>;
};

async function listFiles(bucket: AudioBucket, folder: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await bucket.list(folder, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error(error.message);
    const entries = data ?? [];
    for (const entry of entries) {
      const path = `${folder}/${entry.name}`;
      // Folders have no id of their own.
      if (entry.id === null) files.push(...await listFiles(bucket, path));
      else files.push(path);
    }
    if (entries.length < PAGE_SIZE) return files;
  }
}

/** Throws when any file could not be listed or is still there afterwards. */
export async function removeAllAudio(bucket: AudioBucket, userId: string): Promise<number> {
  const files = await listFiles(bucket, userId);
  for (let start = 0; start < files.length; start += PAGE_SIZE) {
    const { error } = await bucket.remove(files.slice(start, start + PAGE_SIZE));
    if (error) throw new Error(error.message);
  }
  if (files.length > 0 && (await listFiles(bucket, userId)).length > 0) {
    throw new Error("audio files left behind");
  }
  return files.length;
}
