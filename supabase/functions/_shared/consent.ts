/** Server-side check of the AI consent the app stores in `user_metadata.ai_consent`. */

/** Same value as `CONSENT_VERSION` in src/lib/ai-consent.ts; a test compares them. */
export const CONSENT_VERSION = 2;

export const CONSENT_REQUIRED = {
  error: "Yapay zekâ onayın yok, bu yüzden gönderilmedi.",
  code: "consent_required",
};

/** Pass the user from `auth.getUser()`, which is read from the account and not from the token. */
export function hasAiConsent(user: { user_metadata?: Record<string, unknown> }): boolean {
  const consent = user.user_metadata?.ai_consent;
  if (typeof consent !== "object" || consent === null) return false;
  const { version, status } = consent as Record<string, unknown>;
  return typeof version === "number" && version >= CONSENT_VERSION && status === "granted";
}
