/**
 * Consent to send recordings and dream texts to the AI provider. Pure state and
 * rules; `consent-store.ts` connects it to the account. No runtime imports, so
 * `node --test` can load it directly.
 */

/** Raise when the consent text changes in substance: everyone is asked once more. */
export const CONSENT_VERSION = 2;

const TIMEOUT_MS = 6000;

export type ConsentAnswer = 'granted' | 'declined' | 'withdrawn';

export type ConsentRecord = {
  version: number;
  status: ConsentAnswer;
  /** ISO date of the answer. */
  at: string;
};

export type ConsentSnapshot = {
  /** `unknown` until the account has been read once in this session. */
  status: 'unknown' | 'unasked' | 'granted' | 'refused';
  record: ConsentRecord | null;
};

export class ConsentError extends Error {
  readonly reason: 'refused' | 'unreadable';

  constructor(reason: 'refused' | 'unreadable') {
    super(
      reason === 'refused'
        ? 'Yapay zekâ onayın yok, bu yüzden gönderilmedi.'
        : 'Yapay zekâ onayın kontrol edilemedi. Bağlantına bakıp yeniden dene.',
    );
    this.name = 'ConsentError';
    this.reason = reason;
  }
}

const ANSWERS: readonly unknown[] = ['granted', 'declined', 'withdrawn'];

/** Anything malformed counts as no answer. */
export function parseConsent(value: unknown): ConsentRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const { version, status, at } = value as Record<string, unknown>;
  if (typeof version !== 'number' || typeof at !== 'string' || !ANSWERS.includes(status)) {
    return null;
  }
  return { version, status: status as ConsentAnswer, at };
}

export function consentSnapshot(record: ConsentRecord | null): ConsentSnapshot {
  if (!record || record.version < CONSENT_VERSION) return { status: 'unasked', record };
  return { status: record.status === 'granted' ? 'granted' : 'refused', record };
}

const UNKNOWN: ConsentSnapshot = { status: 'unknown', record: null };

type ConsentDeps = {
  /** Reads the stored value from the server; throws when it cannot. */
  read: () => Promise<unknown>;
  write: (record: ConsentRecord) => Promise<void>;
  now?: () => Date;
  timeoutMs?: number;
};

export type ConsentStore = ReturnType<typeof createConsentStore>;

export function createConsentStore({
  read,
  write,
  now = () => new Date(),
  timeoutMs = TIMEOUT_MS,
}: ConsentDeps) {
  let account: string | null = null;
  let snapshot = UNKNOWN;
  /** Bumped by every change; a read begun under an older number is outdated. */
  let revision = 0;
  let reading: Promise<ConsentSnapshot> | null = null;
  const listeners = new Set<() => void>();

  function change(next: ConsentSnapshot) {
    revision += 1;
    reading = null;
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function limited<T>(work: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ConsentError('unreadable')), timeoutMs);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }

  async function readFresh(): Promise<ConsentSnapshot> {
    const from = revision;
    let value: unknown;
    try {
      value = await limited(read());
    } catch {
      throw new ConsentError('unreadable');
    }
    if (from !== revision) return refresh();
    change(consentSnapshot(parseConsent(value)));
    return snapshot;
  }

  /** Reads the account again. On failure throws and keeps what was known. */
  function refresh(): Promise<ConsentSnapshot> {
    if (reading) return reading;
    const current = readFresh().finally(() => {
      if (reading === current) reading = null;
    });
    reading = current;
    return current;
  }

  async function save(status: ConsentAnswer): Promise<void> {
    const record: ConsentRecord = {
      version: CONSENT_VERSION,
      status,
      at: now().toISOString(),
    };
    const owner = account;
    await limited(write(record));
    if (owner === account) change(consentSnapshot(record));
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Forgets everything read for the previous account. */
    setAccount(next: string | null) {
      if (next === account) return;
      account = next;
      change(UNKNOWN);
    },
    refresh,
    /** Call right before anything is sent: only a consent read just now counts. */
    async assertFresh(): Promise<void> {
      if ((await refresh()).status !== 'granted') throw new ConsentError('refused');
    },
    /** Consent counts only once it is stored; throws when it cannot be. */
    grant: () => save('granted'),
    /** Throws when it cannot be stored, so the user learns it is still in force. */
    withdraw: () => save('withdrawn'),
    /** Holds for this session at once, even if storing it fails. */
    async decline(): Promise<void> {
      change({
        status: 'refused',
        record: { version: CONSENT_VERSION, status: 'declined', at: now().toISOString() },
      });
      await save('declined').catch(() => {});
    },
  };
}
