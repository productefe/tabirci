/**
 * What to show while the session and the profile are being read. Pure rules, no
 * runtime imports, so `node --test` can load it directly.
 */

export class TimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError()), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** The last answer for one account; `failed` means it has never been read. */
export type ProfileState<P> =
  | { userId: string; status: 'ready'; profile: P }
  | { userId: string; status: 'failed'; profile: null };

/** A failed read (`null`) never throws away a profile that is already known. */
export function settleProfile<P>(
  previous: ProfileState<P> | null,
  userId: string,
  profile: P | null,
): ProfileState<P> {
  if (profile) return { userId, status: 'ready', profile };
  if (previous?.userId === userId && previous.status === 'ready') return previous;
  return { userId, status: 'failed', profile: null };
}

export type ProfileStatus = 'loading' | 'ready' | 'failed';

/** An answer that belongs to another account counts as still loading. */
export function profileStatus(
  state: ProfileState<unknown> | null,
  userId: string | null,
): ProfileStatus {
  return state && state.userId === userId ? state.status : 'loading';
}

/** `unreachable`: a session is stored, but it could not be renewed. */
export type AuthStatus = 'loading' | 'ready' | 'unreachable';

export type LaunchView = 'loading' | 'offline' | 'sign-in' | 'onboarding' | 'app';

export function launchView(input: {
  auth: AuthStatus;
  signedIn: boolean;
  profile: ProfileStatus;
  onboarded: boolean;
}): LaunchView {
  if (input.auth === 'loading') return 'loading';
  if (input.auth === 'unreachable') return 'offline';
  if (!input.signedIn) return 'sign-in';
  if (input.profile === 'loading') return 'loading';
  if (input.profile === 'failed') return 'offline';
  return input.onboarded ? 'app' : 'onboarding';
}
