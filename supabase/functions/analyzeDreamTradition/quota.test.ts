// Run: node --test supabase/functions/analyzeDreamTradition/quota.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";

import { CONSENT_VERSION as APP_CONSENT_VERSION } from "../../../src/lib/ai-consent.ts";
import { CONSENT_VERSION, hasAiConsent } from "../_shared/consent.ts";
import { claimReading, dailyLimits, settleReading } from "./quota.ts";

const READING = { userId: "u1", dreamId: "d1", tradition: "mevlana" };
const LIMITS = { readings: 40, attempts: 120 };

/** Answers each call with the next result; the last one repeats. */
function fakeClient(...results: { data?: unknown; error?: { code?: string } }[]) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    rpc(fn: string, args: Record<string, unknown>) {
      const result = results[Math.min(calls.length, results.length - 1)];
      calls.push({ fn, args });
      return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
    },
  };
}

function fakeSleep() {
  const slept: number[] = [];
  return { slept, sleep: (ms: number) => Promise.resolve(void slept.push(ms)) };
}

test("sınır secret'tan okunur, deneme sınırı 3 katıdır", () => {
  assert.deepEqual(dailyLimits("15"), { readings: 15, attempts: 45 });
  assert.deepEqual(dailyLimits(" 5 "), { readings: 5, attempts: 15 });
  assert.deepEqual(dailyLimits("0"), { readings: 0, attempts: 0 });
  for (const raw of [undefined, "", "abc", "-1", "2.5", "1e3", "99999999"]) {
    assert.deepEqual(dailyLimits(raw), LIMITS);
  }
});

test("hak iki sınırla birlikte tek çağrıda ayrılır", async () => {
  const client = fakeClient({ data: { status: "claimed", token: "t1" } });
  assert.deepEqual(await claimReading(client, READING, LIMITS), { status: "claimed", token: "t1" });
  assert.deepEqual(client.calls, [{
    fn: "claim_tradition_analysis",
    args: {
      p_user_id: "u1",
      p_dream_id: "d1",
      p_tradition: "mevlana",
      p_limit: 40,
      p_attempt_limit: 120,
    },
  }]);
});

test("süren üretim beklenir: biterse kayıtlı olan, başarısızsa devralma", async () => {
  const busy = { data: { status: "busy" } };
  const { slept, sleep } = fakeSleep();
  const finished = fakeClient(busy, busy, { data: { status: "exists" } });
  assert.deepEqual(await claimReading(finished, READING, LIMITS, sleep), { status: "exists" });
  assert.deepEqual(slept, [1500, 1500]);

  const failed = fakeClient(busy, { data: { status: "claimed", token: "t2" } });
  assert.deepEqual(await claimReading(failed, READING, LIMITS, sleep), {
    status: "claimed",
    token: "t2",
  });
});

test("bekleme 60 saniyede biter, sınır beklemez", async () => {
  const { slept, sleep } = fakeSleep();
  const stuck = fakeClient({ data: { status: "busy" } });
  assert.deepEqual(await claimReading(stuck, READING, LIMITS, sleep), { status: "timeout" });
  assert.equal(slept.reduce((sum, ms) => sum + ms, 0), 60_000);

  const full = fakeClient({ data: { status: "limit" } });
  assert.deepEqual(await claimReading(full, READING, LIMITS, sleep), { status: "limit" });
  assert.equal(full.calls.length, 1);
});

test("sayaç okunamazsa üretim başlamaz", async () => {
  await assert.rejects(claimReading(fakeClient({ error: { code: "42501" } }), READING, LIMITS));
  await assert.rejects(claimReading(fakeClient({}), READING, LIMITS));
  await assert.rejects(claimReading(fakeClient({ data: { status: "claimed" } }), READING, LIMITS));
});

test("kapanış hatası yanıtı bozmaz", async (t) => {
  t.mock.method(console, "error", () => {});
  await settleReading(fakeClient({ error: { code: "57014" } }), "t1", true);
  await settleReading({ rpc: () => Promise.reject(new Error("offline")) }, "t1", false);
});

test("onay: yalnızca güncel sürümde verilmiş onay geçer", () => {
  const user = (ai_consent?: unknown) => ({ user_metadata: { ai_consent } });
  const at = "2026-12-25T00:00:00.000Z";
  assert.equal(CONSENT_VERSION, APP_CONSENT_VERSION);
  assert.equal(hasAiConsent(user({ version: CONSENT_VERSION, status: "granted", at })), true);
  assert.equal(hasAiConsent(user({ version: CONSENT_VERSION - 1, status: "granted", at })), false);
  assert.equal(hasAiConsent(user({ version: CONSENT_VERSION, status: "withdrawn", at })), false);
  assert.equal(hasAiConsent(user({ version: "2", status: "granted", at })), false);
  for (const value of [undefined, null, true, "granted", {}]) {
    assert.equal(hasAiConsent(user(value)), false);
  }
  assert.equal(hasAiConsent({}), false);
});
