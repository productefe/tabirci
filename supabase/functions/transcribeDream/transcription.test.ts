// Run: node --test supabase/functions/transcribeDream/transcription.test.ts
import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

import { MAX_AUDIO_BYTES, removeWithRetry, type StorageError } from "../_shared/audio.ts";
import { transcribeAudio, TranscriptionError } from "../_shared/llm.ts";
import { type RecordingBucket, transcribeRecording } from "./transcription.ts";

// The functions run on Deno; here only its env and the network are stood in for.
const env: Record<string, string> = {};
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] } } });

let logged: string[] = [];
mock.method(console, "error", (...parts: unknown[]) => logged.push(parts.join(" ")));

let sent: FormData[] = [];
let respond: (init: RequestInit) => Promise<Response> | Response;
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  sent.push(init.body as FormData);
  return await respond(init);
}) as typeof fetch;

beforeEach(() => {
  logged = [];
  sent = [];
  respond = () => Response.json({ text: " Yılan gördüm. " });
  for (const key of Object.keys(env)) delete env[key];
  env.OPENAI_API_KEY = "test";
});

const PATH = "u1/1700000000000.m4a";
const MISSING: StorageError = { message: "Object not found", status: 400, statusCode: "404" };
const DOWN: StorageError = { message: `secret detail ${PATH}`, status: 503, statusCode: "503" };

type Removal = StorageError | "throw" | "hang";

function fakeBucket(options: {
  reported?: number;
  size?: number;
  infoError?: StorageError;
  downloadError?: StorageError;
  removals?: Removal[];
} = {}) {
  const calls: string[] = [];
  const removals = [...(options.removals ?? [])];
  const bucket: RecordingBucket = {
    info() {
      calls.push("info");
      if (options.infoError) return Promise.resolve({ data: null, error: options.infoError });
      return Promise.resolve({ data: { size: options.reported }, error: null });
    },
    download() {
      calls.push("download");
      if (options.downloadError) return Promise.resolve({ data: null, error: options.downloadError });
      const blob = new Blob([new Uint8Array(options.size ?? 10)], { type: "audio/mp4" });
      return Promise.resolve({ data: blob, error: null });
    },
    remove(paths) {
      calls.push(`remove ${paths.join()}`);
      const next = removals.shift() ?? null;
      if (next === "throw") return Promise.reject(new Error("boom"));
      if (next === "hang") return new Promise(() => {});
      return Promise.resolve({ error: next });
    },
  };
  return { bucket, calls };
}

const failed = (outcome: Awaited<ReturnType<typeof transcribeRecording>>) => {
  assert.ok(!outcome.ok);
  return outcome;
};

test("Turkish and the model go out in the form each model expects", async () => {
  const file = new File(["x"], "a.m4a", { type: "audio/mp4" });
  assert.equal(await transcribeAudio(file), "Yılan gördüm.");
  env.TRANSCRIPTION_MODEL = "whisper-1";
  await transcribeAudio(file);
  assert.deepEqual(
    sent.map((form) => [form.get("model"), form.get("languages[]"), form.get("language")]),
    [["gpt-transcribe", "tr", null], ["whisper-1", null, "tr"]],
  );
  assert.equal(sent[0].get("response_format"), "json");
  assert.equal((sent[0].get("file") as File).name, "a.m4a");
});

test("every provider failure becomes a short code", async () => {
  const file = new File(["x"], "a.m4a");
  const code = async (timeoutMs?: number) => {
    const error = await transcribeAudio(file, timeoutMs).catch((e) => e);
    assert.ok(error instanceof TranscriptionError);
    return error.code;
  };
  respond = () => new Response("private text", { status: 429 });
  assert.equal(await code(), "429");
  respond = () => new Response("<html>");
  assert.equal(await code(), "invalid_response");
  respond = () => Response.json({});
  assert.equal(await code(), "invalid_response");
  respond = () => Promise.reject(new TypeError("fetch failed"));
  assert.equal(await code(), "network");
  respond = (init) =>
    new Promise((_, reject) => {
      const alive = setTimeout(() => {}, 1000);
      init.signal!.addEventListener("abort", () => {
        clearTimeout(alive);
        reject(init.signal!.reason);
      });
    });
  assert.equal(await code(10), "timeout");
});

test("a recording is transcribed and then deleted", async () => {
  const { bucket, calls } = fakeBucket({ reported: 10 });
  assert.deepEqual(await transcribeRecording(bucket, PATH, transcribeAudio), {
    ok: true,
    transcript: "Yılan gördüm.",
  });
  assert.deepEqual(calls, ["info", "download", `remove ${PATH}`]);
});

test("too large by its listed size: neither downloaded nor sent, but deleted", async () => {
  const { bucket, calls } = fakeBucket({ reported: MAX_AUDIO_BYTES + 1 });
  const outcome = failed(await transcribeRecording(bucket, PATH, transcribeAudio));
  assert.equal(outcome.status, 413);
  assert.deepEqual(outcome.body, {
    error: "Kayıt çok uzun. Daha kısa bir kayıtla yeniden dene.",
    code: "audio_too_long",
  });
  assert.deepEqual(calls, ["info", `remove ${PATH}`]);
  assert.equal(sent.length, 0);
});

test("too large only after the download: still not sent", async () => {
  const { bucket, calls } = fakeBucket({ size: MAX_AUDIO_BYTES + 1 });
  const outcome = failed(await transcribeRecording(bucket, PATH, transcribeAudio));
  assert.equal(outcome.body.code, "audio_too_long");
  assert.deepEqual(calls, ["info", "download", `remove ${PATH}`]);
  assert.equal(sent.length, 0);
});

test("exactly 8 MB is accepted", async () => {
  assert.equal(MAX_AUDIO_BYTES, 8_388_608);
  const { bucket } = fakeBucket({ reported: MAX_AUDIO_BYTES, size: MAX_AUDIO_BYTES });
  assert.ok((await transcribeRecording(bucket, PATH, transcribeAudio)).ok);
});

test("a missing file has its own code, at either step", async () => {
  for (const options of [{ infoError: MISSING }, { downloadError: MISSING }]) {
    const outcome = failed(await transcribeRecording(fakeBucket(options).bucket, PATH, transcribeAudio));
    assert.equal(outcome.body.code, "audio_missing");
  }
  const down = failed(await transcribeRecording(fakeBucket({ infoError: DOWN }).bucket, PATH, transcribeAudio));
  assert.equal(down.body.code, "audio_unreadable");
  assert.deepEqual(logged, ["audio read failed 503"]);
});

test("a failed transcription keeps the file and hides the provider's text", async () => {
  respond = () => new Response("private text", { status: 500 });
  const { bucket, calls } = fakeBucket();
  const outcome = failed(await transcribeRecording(bucket, PATH, transcribeAudio));
  assert.equal(outcome.body.code, "transcription_failed");
  assert.deepEqual(calls, ["info", "download"]);
  assert.deepEqual(logged, ["transcription failed 500"]);
});

test("deleting is tried twice, and the text is returned either way", async () => {
  const second = fakeBucket({ removals: [DOWN, null] });
  assert.ok((await transcribeRecording(second.bucket, PATH, transcribeAudio)).ok);
  assert.deepEqual(logged, []);

  for (const removals of [[DOWN, DOWN], ["throw", "throw"]] as Removal[][]) {
    const { bucket, calls } = fakeBucket({ removals });
    assert.ok((await transcribeRecording(bucket, PATH, transcribeAudio)).ok);
    assert.equal(calls.filter((call) => call.startsWith("remove")).length, 2);
  }
  assert.deepEqual(logged, ["audio remove failed 503", "audio remove failed unknown"]);
});

test("a deletion that hangs is given up", async () => {
  const { bucket } = fakeBucket({ removals: ["hang", "hang"] });
  assert.equal(await removeWithRetry(bucket, PATH, 10), false);
  assert.deepEqual(logged, ["audio remove failed timeout"]);
});
