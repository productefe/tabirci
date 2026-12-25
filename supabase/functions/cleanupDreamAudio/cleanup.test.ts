// Run: node --test supabase/functions/cleanupDreamAudio/cleanup.test.ts
import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

import { type AudioBucket, PAGE_SIZE } from "../_shared/audio.ts";
import { handleCleanup, keyMatches, MAX_AGE_MS, removeExpiredAudio } from "./cleanup.ts";

let logged: string[] = [];
mock.method(console, "error", (...parts: unknown[]) => logged.push(parts.join(" ")));
beforeEach(() => {
  logged = [];
});

const NOW = Date.parse("2026-12-25T15:17:00Z");
const OLD = new Date(NOW - MAX_AGE_MS - 1000).toISOString();
const FRESH = new Date(NOW - MAX_AGE_MS + 1000).toISOString();
const DOWN = { message: "secret detail", status: 503, statusCode: "503" };

/** Behaves like Storage: one level per listing, capped pages, folders without an id. */
function fakeBucket(
  initial: Record<string, string | null>,
  broken: { list?: string; removeCall?: number } = {},
) {
  const files = new Map(Object.entries(initial));
  let removeCalls = 0;
  const bucket: AudioBucket = {
    list(folder, { limit, offset }) {
      if (broken.list === folder) return Promise.resolve({ data: null, error: DOWN });
      const prefix = folder ? `${folder}/` : "";
      const names = new Map<string, { id: string | null; created_at: string | null }>();
      for (const [path, createdAt] of files) {
        if (!path.startsWith(prefix)) continue;
        const [name, ...rest] = path.slice(prefix.length).split("/");
        names.set(name, rest.length > 0
          ? { id: null, created_at: null }
          : { id: path, created_at: createdAt });
      }
      const page = [...names].sort(([a], [b]) => (a < b ? -1 : 1))
        .slice(offset, offset + Math.min(limit, 1000))
        .map(([name, rest]) => ({ name, ...rest }));
      return Promise.resolve({ data: page, error: null });
    },
    remove(paths) {
      assert.ok(paths.length <= 1000);
      removeCalls += 1;
      if (broken.removeCall === removeCalls) return Promise.resolve({ data: null, error: DOWN });
      const gone = paths.filter((path) => files.delete(path));
      return Promise.resolve({ data: gone, error: null });
    },
  };
  return { bucket, files };
}

test("only files older than 24 hours go, in every account", async () => {
  const { bucket, files } = fakeBucket({
    "u1/old.m4a": OLD,
    "u1/fresh.m4a": FRESH,
    "u2/sub/old.m4a": OLD,
    "u3/undated.m4a": null,
    "stray.m4a": OLD,
  });
  assert.deepEqual(await removeExpiredAudio(bucket, NOW), { expired: 3, deleted: 3, errors: 0 });
  assert.deepEqual([...files.keys()], ["u1/fresh.m4a", "u3/undated.m4a"]);
});

test("more than one page of folders and of files", async () => {
  const many: Record<string, string> = {};
  for (let i = 0; i < PAGE_SIZE + 5; i += 1) many[`user${i}/a.m4a`] = OLD;
  for (let i = 0; i < PAGE_SIZE + 5; i += 1) many[`one/${i}.m4a`] = OLD;
  const { bucket, files } = fakeBucket(many);
  const total = 2 * (PAGE_SIZE + 5);
  assert.deepEqual(await removeExpiredAudio(bucket, NOW), { expired: total, deleted: total, errors: 0 });
  assert.equal(files.size, 0);
});

test("one failure does not stop the rest, and only its code is logged", async () => {
  const folder = fakeBucket({ "u1/a.m4a": OLD, "u2/a.m4a": OLD }, { list: "u1" });
  assert.deepEqual(await removeExpiredAudio(folder.bucket, NOW), { expired: 1, deleted: 1, errors: 1 });

  const many: Record<string, string> = {};
  for (let i = 0; i < PAGE_SIZE + 5; i += 1) many[`u1/${i}.m4a`] = OLD;
  const batch = fakeBucket(many, { removeCall: 1 });
  assert.deepEqual(await removeExpiredAudio(batch.bucket, NOW), {
    expired: PAGE_SIZE + 5,
    deleted: 5,
    errors: 1,
  });
  assert.deepEqual(logged, ["audio cleanup list failed 503", "audio cleanup remove failed 503"]);
});

test("the key must be set on both sides and equal", () => {
  assert.equal(keyMatches("abc", "abc"), true);
  assert.equal(keyMatches("abd", "abc"), false);
  assert.equal(keyMatches("ab", "abc"), false);
  assert.equal(keyMatches(null, "abc"), false);
  assert.equal(keyMatches("", ""), false);
  assert.equal(keyMatches("abc", undefined), false);
});

test("without the key: 401, and storage is never opened", async () => {
  const closed = () => assert.fail("opened");
  const call = (headers: Record<string, string>, expected?: string) =>
    handleCleanup(new Request("https://x.test", { method: "POST", headers }), expected, closed, NOW);
  assert.equal((await call({}, "abc")).status, 401);
  assert.equal((await call({ "x-cleanup-key": "wrong" }, "abc")).status, 401);
  assert.equal((await call({ "x-cleanup-key": "abc" })).status, 401);
});

test("with the key: the counts, and 500 when something failed", async () => {
  const call = (bucket: AudioBucket) =>
    handleCleanup(
      new Request("https://x.test", { method: "POST", headers: { "x-cleanup-key": "abc" } }),
      "abc",
      () => bucket,
      NOW,
    );
  const fine = await call(fakeBucket({ "u1/a.m4a": OLD }).bucket);
  assert.equal(fine.status, 200);
  assert.deepEqual(await fine.json(), { expired: 1, deleted: 1, errors: 0 });
  assert.equal((await call(fakeBucket({}, { list: "" }).bucket)).status, 500);
});
