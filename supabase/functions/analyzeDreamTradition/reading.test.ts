// Run: node --test supabase/functions/analyzeDreamTradition/reading.test.ts
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import type { LexiconRow } from "../_shared/lexicon.ts";
import { systemPrompt, type Tradition, userPrompt } from "./prompts.ts";
import { extractSymbols, interpretWithRules, TRADITION_MODS } from "./reading.ts";

// The functions run on Deno; here only its env and the network are stood in for.
const env: Record<string, string> = {};
Object.assign(globalThis, { Deno: { env: { get: (name: string) => env[name] } } });

type Sent = {
  model: string;
  temperature?: number;
  reasoning_effort?: string;
  messages: { role: string; content: string }[];
};
let sent: Sent[] = [];
let answers: unknown[] = [];
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  sent.push(JSON.parse(String(init.body)));
  init.signal?.throwIfAborted();
  const answer = answers.shift();
  if (answer === undefined) return new Response("down", { status: 500 });
  return Response.json({
    choices: [{ message: { content: typeof answer === "string" ? answer : JSON.stringify(answer) } }],
  });
}) as typeof fetch;

beforeEach(() => {
  sent = [];
  answers = [];
  for (const key of Object.keys(env)) delete env[key];
  env.OPENAI_API_KEY = "test";
});

const ROW: LexiconRow = {
  term: "yılan",
  mod: "geleneksel",
  id: "y",
  sembol: "Yılan",
  anlam: "Gizli düşmana yorulur.",
  source_name: "Nablusî, Ta'tîrü'l-enâm",
  source_ref: "«حية» maddesi",
  source_type: "klasik_metin",
  hassas: false,
};
const DREAM = { transcript: "Yılan beni ısırdı.", emotion: "korku", intensity: 5 };
const answer = (interpretation: string, neden = "Seni ısırdı.") => ({
  olaylar: ["yılan ısırdı"],
  used_rows: [{ satir: 1, uyan: "gizli düşman", neden }],
  interpretation,
  match_rationale: "Yılan geçiyor.",
});
const read = () => interpretWithRules("turk_islam", DREAM, [ROW], []);

const readPaid = () => interpretWithRules("mevlana", DREAM, [ROW], []);
const sentModels = () => sent.map((s) => [s.model, s.reasoning_effort, s.temperature]);

test("model adları ayrı secret'lardan okunur, yoksa varsayılan kullanılır", async () => {
  const ok = answer("Yılan sakin.");
  answers = [{ symbols: [] }, ok, ok, { symbols: [] }, ok, ok];
  await extractSymbols("x");
  assert.equal((await read()).model, "gpt-6-luna");
  assert.equal((await readPaid()).model, "gpt-6.2-sol");
  env.SYMBOL_MODEL = "gpt-6.1-terra";
  env.INTERPRETATION_MODEL_FREE = "gpt-4o-mini";
  env.INTERPRETATION_MODEL_PAID = "gpt-6-luna";
  await extractSymbols("x");
  await read();
  await readPaid();

  // Parameters follow the model, not the task.
  assert.deepEqual(sentModels(), [
    ["gpt-6-luna", "none", 0.1],
    ["gpt-6-luna", "none", 0.35],
    ["gpt-6.2-sol", "low", undefined],
    ["gpt-6.1-terra", "none", 0.1],
    ["gpt-4o-mini", undefined, 0.35],
    ["gpt-6-luna", "none", 0.35],
  ]);
  assert.ok(sent.every((s) => !("max_tokens" in s) && s.messages[0].role === "developer"));
});

test("yalnızca geleneksel ücretsiz modelle üretilir", async () => {
  for (const tradition of Object.keys(TRADITION_MODS) as Tradition[]) {
    answers = [answer("Su sakin.")];
    const { model } = await interpretWithRules(tradition, DREAM, [ROW], []);
    assert.equal(model, tradition === "turk_islam" ? "gpt-6-luna" : "gpt-6.2-sol");
  }
});

test("sol hata verirse aynı istek bir kez luna ile denenir", async () => {
  // HTTP error, then malformed JSON.
  for (const failure of [undefined, "{"]) {
    sent = [];
    answers = [failure, answer("Su sakin.")];
    const reading = await readPaid();
    assert.equal(reading.model, "gpt-6-luna");
    assert.equal(reading.interpretation, "Su sakin.");
    assert.deepEqual(sentModels(), [["gpt-6.2-sol", "low", undefined], ["gpt-6-luna", "none", 0.35]]);
    assert.deepEqual(sent[1].messages, sent[0].messages);
  }
});

test("sol zaman aşımına uğrarsa luna denenir", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("x", "TimeoutError")));
  answers = [answer("Su sakin.")];
  assert.equal((await readPaid()).model, "gpt-6-luna");
  assert.equal(sent.length, 2);
});

test("luna da olmazsa hata yükselir; ücretsiz istek ikinci kez denenmez", async () => {
  await assert.rejects(readPaid(), /LLM hatası: 500/);
  assert.deepEqual(sent.map((s) => s.model), ["gpt-6.2-sol", "gpt-6-luna"]);
  sent = [];
  await assert.rejects(read(), /LLM hatası: 500/);
  assert.equal(sent.length, 1);
});

test("temiz yorum tek çağrıyla döner", async () => {
  answers = [answer("Yılan gizli bir hasma yorulur.")];
  assert.equal((await read()).interpretation, "Yılan gizli bir hasma yorulur.");
  assert.equal(sent.length, 1);
});

test("dil ihlali bir kez yeniden ürettirir; daha az kusurlu olan kalır, cümle silinmez", async () => {
  answers = [answer("Rüyanız ve hayatınız değişir."), answer("Rüyanız hayırlıdır. Yılan hasımdır.")];
  assert.equal((await read()).interpretation, "Rüyanız hayırlıdır. Yılan hasımdır.");
  assert.equal(sent.length, 2);
  assert.match(sent[1].messages[1].content, /reddedildi.*"rüyanız", "hayatınız"/s);

  // A worse second attempt is dropped.
  answers = [answer("Rüyanız hayırlıdır."), answer("Rüyanız, hayatınız, yolunuz hayırlıdır.")];
  assert.equal((await read()).interpretation, "Rüyanız hayırlıdır.");
});

test("kullanıcının gördüğü gerekçe de denetlenir", async () => {
  answers = [answer("Yılan hasımdır.", "Rüyanızda yılan var."), answer("Yılan hasımdır.")];
  assert.equal((await read()).used[0].reason, "Seni ısırdı.");
});

test("kehanet dil kusurundan ağırdır ve kalırsa cümlesi silinir", async () => {
  answers = [answer("Yılan hasımdır. Yakında öleceksin."), answer("Rüyanız hayırlıdır.")];
  assert.equal((await read()).interpretation, "Rüyanız hayırlıdır.");

  answers = [answer("Yılan hasımdır. Yakında öleceksin."), answer("Sakin ol. Yakında öleceksin.")];
  assert.equal((await read()).interpretation, "Sakin ol.");
});

test("yeniden üretim hata verirse ilk yorum kalır, ilk çağrının hatası gizlenmez", async () => {
  answers = [answer("Rüyanız hayırlıdır.")];
  assert.equal((await read()).interpretation, "Rüyanız hayırlıdır.");
  await assert.rejects(read());
});

test("her modun kendi örneği vardır; örnek kurallara uyar", () => {
  const limits: Record<Tradition, [number, number]> = {
    turk_islam: [35, 90],
    mevlana: [35, 90],
    ibn_sina: [35, 90],
    uzak_dogu: [25, 55],
  };
  const banned =
    /beliriyor|yan yana duruyor|bu hâl|yer açıyor|bir araya getiriyor|kesin bir hüküm|belirtmediğin/i;
  const samples = new Set<string>();
  for (const [tradition, [min, max]] of Object.entries(limits) as [Tradition, [number, number]][]) {
    const prompt = systemPrompt(tradition, "Yılan gördüm");
    const sample = prompt.match(/\nYorum: "([^"]+)"\n/)?.[1] ?? "";
    samples.add(sample);
    assert.ok(prompt.includes(`UZUNLUK: ${min}-${max} kelime`), tradition);
    // The samples are given texts and may run slightly short, never long.
    assert.ok(sample && sample.split(/\s+/).length <= max, tradition);
    assert.doesNotMatch(sample, banned);
    assert.match(prompt, /bitirişini kopyalama/);
    assert.doesNotMatch(prompt, /yılan|köprü/i);
  }
  assert.equal(samples.size, 4);
});

test("duygu ve yoğunluk modele gider, kaynak adı gitmez", () => {
  const prompt = (emotion: string | null, intensity: number | null) =>
    userPrompt({ transcript: "x", emotion, intensity }, [ROW], [], null);
  assert.match(prompt("korku", 5), /duygu: korku \(güçlü\)\n/);
  assert.match(prompt("huzur", 1), /duygu: huzur \(hafif\)\n/);
  // 3 is the untouched slider.
  assert.match(prompt("huzur", 3), /duygu: huzur\n/);
  // A missing emotion is not mentioned at all, so the reading does not comment on it.
  assert.doesNotMatch(prompt(null, 5), /duygu|belirtilmedi/);
  assert.doesNotMatch(prompt("korku", 5), /Nablus|حية/);
});
