/** Daily limit of new readings; the counting itself happens in Postgres. */

const DEFAULT_LIMIT = 40;
/** "No match" and failed readings are given back, so attempts have their own, higher limit. */
const ATTEMPTS_PER_READING = 3;

const POLL_MS = 1_500;
const MAX_WAIT_MS = 60_000;

export const DAILY_LIMIT_REACHED = {
  error: "Bugünlük yorum sınırına ulaştın, yarın devam edebilirsin.",
  code: "daily_limit",
};

/** `raw` is the DAILY_TRADITION_LIMIT secret; anything but a whole number means the default. */
export function dailyLimits(raw: string | undefined): { readings: number; attempts: number } {
  const value = raw?.trim() ?? "";
  const readings = /^\d{1,6}$/.test(value) ? Number(value) : DEFAULT_LIMIT;
  return { readings, attempts: readings * ATTEMPTS_PER_READING };
}

type RpcClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
};

export type Claim =
  | { status: "claimed"; token: string }
  /** `timeout`: another request for the same reading did not finish in time. */
  | { status: "exists" | "limit" | "timeout" };

/**
 * Reserves a reading before anything is sent to the model. While another request
 * writes the same one, waits for it and takes over if it fails.
 */
export async function claimReading(
  client: RpcClient,
  reading: { userId: string; dreamId: string; tradition: string },
  limits: { readings: number; attempts: number },
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<Claim> {
  for (let waited = 0; ; waited += POLL_MS) {
    const { data, error } = await client.rpc("claim_tradition_analysis", {
      p_user_id: reading.userId,
      p_dream_id: reading.dreamId,
      p_tradition: reading.tradition,
      p_limit: limits.readings,
      p_attempt_limit: limits.attempts,
    });
    const claim = data as { status?: string; token?: string } | null;
    if (error || !claim) throw new Error(`claim failed: ${error?.code ?? "empty"}`);

    if (claim.status === "claimed" && claim.token) {
      return { status: "claimed", token: claim.token };
    }
    if (claim.status === "exists" || claim.status === "limit") return { status: claim.status };
    if (claim.status !== "busy") throw new Error("claim failed: invalid status");
    if (waited >= MAX_WAIT_MS) return { status: "timeout" };
    await sleep(POLL_MS);
  }
}

/** Never throws: an unsettled claim expires and is cleaned up by the user's next one. */
export async function settleReading(
  client: RpcClient,
  token: string,
  keep: boolean,
): Promise<void> {
  try {
    const { error } = await client.rpc("settle_tradition_analysis", {
      p_token: token,
      p_keep: keep,
    });
    if (error) console.error("settle failed", error.code ?? "unknown");
  } catch {
    console.error("settle failed", "exception");
  }
}
