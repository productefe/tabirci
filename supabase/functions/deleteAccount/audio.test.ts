// Run: node --test supabase/functions/deleteAccount/audio.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";

import { type AudioBucket, PAGE_SIZE } from "../_shared/audio.ts";
import { removeAllAudio } from "./audio.ts";

/** Behaves like Storage: one level per listing, capped pages, folders without an id. */
function fakeBucket(paths: string[], broken: { list?: boolean; remove?: boolean; ignore?: boolean } = {}) {
  const files = new Set(paths);
  const removals: number[] = [];
  const bucket: AudioBucket = {
    list(folder, { limit, offset }) {
      if (broken.list) return Promise.resolve({ data: null, error: { message: "list failed" } });
      const names = new Map<string, string | null>();
      for (const path of files) {
        if (!path.startsWith(`${folder}/`)) continue;
        const [name, ...rest] = path.slice(folder.length + 1).split("/");
        names.set(name, rest.length > 0 ? null : path);
      }
      const page = [...names].sort(([a], [b]) => (a < b ? -1 : 1))
        .slice(offset, offset + Math.min(limit, 1000))
        .map(([name, id]) => ({ name, id }));
      return Promise.resolve({ data: page, error: null });
    },
    remove(targets) {
      if (broken.remove) return Promise.resolve({ error: { message: "remove failed" } });
      assert.ok(targets.length <= 1000);
      removals.push(targets.length);
      if (!broken.ignore) targets.forEach((path) => files.delete(path));
      return Promise.resolve({ error: null });
    },
  };
  return { bucket, files, removals };
}

const recordings = (user: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${user}/${1_700_000_000_000 + i}.m4a`);

test("removes every page and nobody else's files", async () => {
  const other = recordings("u2", 3);
  const { bucket, files, removals } = fakeBucket([...recordings("u1", 2 * PAGE_SIZE + 5), ...other]);
  assert.equal(await removeAllAudio(bucket, "u1"), 2 * PAGE_SIZE + 5);
  assert.deepEqual([...files], other);
  assert.deepEqual(removals, [PAGE_SIZE, PAGE_SIZE, 5]);
});

test("a full last page and an empty folder both end", async () => {
  const full = fakeBucket(recordings("u1", PAGE_SIZE));
  assert.equal(await removeAllAudio(full.bucket, "u1"), PAGE_SIZE);
  const empty = fakeBucket([]);
  assert.equal(await removeAllAudio(empty.bucket, "u1"), 0);
  assert.deepEqual(empty.removals, []);
});

test("files in subfolders are removed too", async () => {
  const { bucket, files } = fakeBucket(["u1/a.m4a", "u1/old/b.m4a", "u1/old/older/c.m4a"]);
  assert.equal(await removeAllAudio(bucket, "u1"), 3);
  assert.equal(files.size, 0);
});

test("any failure is thrown, so the account is not deleted with files left", async () => {
  const paths = recordings("u1", 2);
  await assert.rejects(removeAllAudio(fakeBucket(paths, { list: true }).bucket, "u1"), /list failed/);
  await assert.rejects(removeAllAudio(fakeBucket(paths, { remove: true }).bucket, "u1"), /remove failed/);
  await assert.rejects(removeAllAudio(fakeBucket(paths, { ignore: true }).bucket, "u1"), /left behind/);
});
