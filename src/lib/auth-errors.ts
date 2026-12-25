/** Turkish texts for sign-in and sign-up errors. No runtime imports, so `node --test` can load it. */

const OFFLINE = 'Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.';
const UNKNOWN = 'Bir sorun oluştu. Yeniden dene.';
const REGISTERED = 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.';
const INVALID_EMAIL = 'Geçerli bir e-posta adresi yaz.';
const TOO_MANY = 'Çok fazla deneme yapıldı. Biraz bekleyip yeniden dene.';

const BY_CODE: Record<string, string> = {
  invalid_credentials: 'E-posta veya şifre yanlış.',
  user_already_exists: REGISTERED,
  email_exists: REGISTERED,
  email_address_invalid: INVALID_EMAIL,
  validation_failed: INVALID_EMAIL,
  weak_password: 'Bu şifre çok zayıf. Daha uzun ve tahmin edilmesi zor bir şifre seç.',
  over_request_rate_limit: TOO_MANY,
  over_email_send_rate_limit: TOO_MANY,
  email_not_confirmed: 'E-postan henüz doğrulanmadı. Gelen kutundaki bağlantıya dokun.',
  request_timeout: OFFLINE,
};

const CREATED = 'Hesabın oluşturuldu ama giriş yapılamadı. Giriş sekmesinden yeniden dene.';

/** The account exists, but the server did not sign it in. */
export class SignUpWithoutSessionError extends Error {
  constructor() {
    super('sign-up returned no session');
    this.name = 'SignUpWithoutSessionError';
  }
}

/** Never shows the server's own text: it is English and meant for developers. */
export function authErrorMessage(error: unknown): string {
  if (typeof error !== 'object' || error === null) return UNKNOWN;
  if (error instanceof SignUpWithoutSessionError) return CREATED;
  const { name, code, status } = error as { name?: unknown; code?: unknown; status?: unknown };
  if (typeof code === 'string' && Object.hasOwn(BY_CODE, code)) return BY_CODE[code];
  // supabase-js uses this for a request that never arrived and for a server that is down.
  if (name === 'AuthRetryableFetchError' || name === 'TimeoutError') return OFFLINE;
  if (status === 429) return TOO_MANY;
  return UNKNOWN;
}
