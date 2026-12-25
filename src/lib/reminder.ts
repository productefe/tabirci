/**
 * Rules of the daily morning reminder. `morning-reminder.ts` connects them to the
 * phone. No runtime imports, so `node --test` can load it directly.
 */

export const REMINDER_ID = 'morning-reminder';
export const REMINDER_TEXT = 'Günaydın. Rüyan aklındayken anlat.';

export type ReminderPermission = 'granted' | 'denied' | 'undetermined';

export type ReminderSnapshot = {
  /** The user's choice on this phone; it only takes effect with the permission. */
  enabled: boolean;
  permission: ReminderPermission;
};

/** Account and time of day (`HH:MM:SS`) the reminder belongs to. */
export type ReminderTarget = { userId: string; time: string };

export function parseReminderTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

type ReminderDeps = {
  /** Reads only; must never open the system's permission dialog. */
  readPermission: () => Promise<ReminderPermission>;
  /** `null` when the user has not chosen yet; that counts as on. */
  readEnabled: (userId: string) => Promise<boolean | null>;
  writeEnabled: (userId: string, enabled: boolean) => Promise<void>;
  cancel: () => Promise<void>;
  schedule: (time: { hour: number; minute: number }) => Promise<void>;
};

export function createReminder(deps: ReminderDeps) {
  /** `undefined` until the account is known: an earlier reminder is left alone. */
  let target: ReminderTarget | null | undefined;
  let snapshot: ReminderSnapshot = { enabled: true, permission: 'undetermined' };
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();

  function publish(next: ReminderSnapshot) {
    if (next.enabled === snapshot.enabled && next.permission === snapshot.permission) return;
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  async function apply(): Promise<void> {
    const current = target;
    if (current === undefined) return;
    if (current === null) {
      await deps.cancel();
      return;
    }
    const permission = await deps.readPermission();
    const enabled = (await deps.readEnabled(current.userId)) ?? true;
    // Changed meanwhile: the sync queued by that change does the work.
    if (current !== target) return;
    publish({ enabled, permission });

    await deps.cancel();
    const time = parseReminderTime(current.time);
    if (enabled && permission === 'granted' && time) await deps.schedule(time);
  }

  /** One at a time, so there is never more than one reminder. False when it failed. */
  function sync(): Promise<boolean> {
    const run = queue.then(apply).then(
      () => true,
      (error) => {
        console.warn('morning reminder', error);
        return false;
      },
    );
    queue = run;
    return run;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** `null` when signed out. Do not call while the account cannot be read. */
    setTarget(next: ReminderTarget | null): Promise<boolean> {
      target = next;
      return sync();
    },
    sync,
    async setEnabled(userId: string, enabled: boolean): Promise<boolean> {
      try {
        await deps.writeEnabled(userId, enabled);
      } catch {
        return false;
      }
      return sync();
    },
  };
}
