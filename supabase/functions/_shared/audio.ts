/** Rules for the `dream-audio` bucket. No imports, so `node --test` can load it. */

/** Larger recordings are never sent to OpenAI; 10 real minutes come to about 5 MB. */
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

/** Storage lists and removes at most 1000 files per request. */
export const PAGE_SIZE = 1000;

const REMOVE_TIMEOUT_MS = 5_000;

export type StorageError = {
  message: string;
  status?: number;
  statusCode?: string;
} | null;

export type RemoveBucket = {
  remove(paths: string[]): PromiseLike<{ data?: unknown[] | null; error: StorageError }>;
};

export type AudioBucket = RemoveBucket & {
  list(
    path: string,
    options: { limit: number; offset: number; sortBy: { column: string; order: string } },
  ): PromiseLike<{
    data: { id: string | null; name: string; created_at?: string | null }[] | null;
    error: StorageError;
  }>;
};

export type AudioEntry = { path: string; isFolder: boolean; createdAt: string | null };

/** The only part of a storage error that may be logged. */
export function errorCode(error: unknown): string {
  const { statusCode, status } = (error ?? {}) as { statusCode?: unknown; status?: unknown };
  return String(statusCode ?? status ?? "unknown");
}

/** Storage answers a missing file with HTTP 400 or 404, depending on its version. */
export function isMissing(error: StorageError): boolean {
  if (!error) return false;
  return error.status === 404 || error.statusCode === "404" || error.statusCode === "NoSuchKey";
}

/** One level of a folder, every page of it; "" is the top of the bucket. */
export async function listEntries(bucket: AudioBucket, folder: string): Promise<AudioEntry[]> {
  const entries: AudioEntry[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await bucket.list(folder, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw Object.assign(new Error(error.message), { statusCode: errorCode(error) });
    const page = data ?? [];
    for (const entry of page) {
      entries.push({
        path: folder ? `${folder}/${entry.name}` : entry.name,
        // Folders have no id of their own.
        isFolder: entry.id === null,
        createdAt: entry.created_at ?? null,
      });
    }
    if (page.length < PAGE_SIZE) return entries;
  }
}

/** Every file below a folder, subfolders included. */
export async function listFiles(bucket: AudioBucket, folder: string): Promise<AudioEntry[]> {
  const files: AudioEntry[] = [];
  for (const entry of await listEntries(bucket, folder)) {
    if (entry.isFolder) files.push(...await listFiles(bucket, entry.path));
    else files.push(entry);
  }
  return files;
}

/** Null when the file is gone, otherwise the error code. */
async function tryRemove(
  bucket: RemoveBucket,
  path: string,
  timeoutMs: number,
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  const removal = (async () => {
    try {
      const { error } = await bucket.remove([path]);
      return error ? errorCode(error) : null;
    } catch (error) {
      return errorCode(error);
    }
  })();
  try {
    return await Promise.race([removal, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Tries twice and never throws; what is left behind is collected by cleanupDreamAudio. */
export async function removeWithRetry(
  bucket: RemoveBucket,
  path: string,
  timeoutMs = REMOVE_TIMEOUT_MS,
): Promise<boolean> {
  if ((await tryRemove(bucket, path, timeoutMs)) === null) return true;
  const code = await tryRemove(bucket, path, timeoutMs);
  if (code === null) return true;
  console.error("audio remove failed", code);
  return false;
}
