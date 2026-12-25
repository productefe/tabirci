/**
 * Uploaded recordings that may still be on the server, kept in memory so signing out
 * can delete them while the account still may. No runtime imports, so `node --test`
 * can load it directly.
 */

/** Signing out never waits longer; cleanupDreamAudio collects the rest. */
export const SIGN_OUT_WAIT_MS = 3000;

/** `remove` answers whether the file is gone. */
export function createPendingAudio(remove: (path: string) => Promise<boolean>) {
  /** The upload or transcription using the file right now, or null. */
  const entries = new Map<string, Promise<unknown> | null>();
  let closing = false;

  /** Runs work on a file that must not be deleted meanwhile. */
  async function hold<T>(path: string, start: () => PromiseLike<T>): Promise<T> {
    // Otherwise a new upload could slip in behind the clean-up.
    if (closing) throw new Error('Kayıt gönderilemedi. Yeniden dene.');
    const work = Promise.resolve(start());
    entries.set(path, work);
    try {
      return await work;
    } finally {
      if (entries.get(path) === work) entries.set(path, null);
    }
  }

  /** The server has deleted the file itself. */
  function forget(path: string): void {
    entries.delete(path);
  }

  /** Never throws. A file that could not be deleted is tried again when signing out. */
  async function discard(path: string): Promise<void> {
    if (!entries.has(path)) return;
    if (await remove(path).catch(() => false)) entries.delete(path);
  }

  async function discardWhenIdle(path: string): Promise<void> {
    for (let work = entries.get(path); work; work = entries.get(path)) {
      await work.catch(() => {});
      // Lets `hold` and its caller take note of the result first.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await discard(path);
  }

  /** Call before signing out, and `reopen` afterwards. Never throws. */
  async function close(waitMs = SIGN_OUT_WAIT_MS): Promise<void> {
    closing = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, waitMs);
    });
    await Promise.race([Promise.all([...entries.keys()].map(discardWhenIdle)), timeout]);
    clearTimeout(timer);
  }

  function reopen(): void {
    closing = false;
  }

  return { hold, forget, discard, close, reopen };
}
