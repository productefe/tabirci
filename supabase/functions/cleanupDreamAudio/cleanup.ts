/** Deletes recordings that were never transcribed, for every account. */
import { createHash, timingSafeEqual } from "node:crypto";

import {
  type AudioBucket,
  type AudioEntry,
  errorCode,
  listEntries,
  listFiles,
  PAGE_SIZE,
} from "../_shared/audio.ts";

export const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** `errors` counts folders that could not be read and batches that could not be deleted. */
export type CleanupResult = { expired: number; deleted: number; errors: number };

/** A file without a readable date is kept: its age is unknown. */
function isExpired(file: AudioEntry, now: number): boolean {
  return file.createdAt !== null && now - Date.parse(file.createdAt) > MAX_AGE_MS;
}

/** One failing folder or batch does not stop the others. */
export async function removeExpiredAudio(bucket: AudioBucket, now: number): Promise<CleanupResult> {
  const result: CleanupResult = { expired: 0, deleted: 0, errors: 0 };
  const failed = (step: string, error: unknown) => {
    result.errors += 1;
    console.error(`audio cleanup ${step} failed`, errorCode(error));
  };

  let top: AudioEntry[] = [];
  try {
    top = await listEntries(bucket, "");
  } catch (error) {
    failed("list", error);
  }

  const expired: string[] = [];
  for (const entry of top) {
    try {
      const files = entry.isFolder ? await listFiles(bucket, entry.path) : [entry];
      for (const file of files) if (isExpired(file, now)) expired.push(file.path);
    } catch (error) {
      failed("list", error);
    }
  }
  result.expired = expired.length;

  for (let start = 0; start < expired.length; start += PAGE_SIZE) {
    try {
      const { data, error } = await bucket.remove(expired.slice(start, start + PAGE_SIZE));
      if (error) failed("remove", error);
      else result.deleted += data?.length ?? 0;
    } catch (error) {
      failed("remove", error);
    }
  }
  return result;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Constant time; hashing first gives both sides the same length. */
export function keyMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

export async function handleCleanup(
  req: Request,
  expectedKey: string | undefined,
  openBucket: () => AudioBucket,
  now = Date.now(),
): Promise<Response> {
  if (!keyMatches(req.headers.get("x-cleanup-key"), expectedKey)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await removeExpiredAudio(openBucket(), now);
  return Response.json(result, { status: result.errors > 0 ? 500 : 200 });
}
