import { isAuthRetryableFetchError, type Session, type User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { SignUpWithoutSessionError } from '@/lib/auth-errors';
import { TimeoutError, withTimeout, type AuthStatus } from '@/lib/connection';
import { pendingAudio } from '@/lib/dreams';
import { renewStoredSession, supabase } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  /** `unreachable`: signed in on this phone, but the session could not be renewed. */
  status: AuthStatus;
  /** Tries again after `unreachable`. */
  retry: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUpWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
};

/** Renewing an expired session without a connection would otherwise take half a minute. */
const RESTORE_TIMEOUT_MS = 8000;

type AuthState = { session: Session | null; status: AuthStatus };

async function restoreSession(): Promise<AuthState> {
  try {
    const { data, error } = await withTimeout(supabase.auth.getSession(), RESTORE_TIMEOUT_MS);
    const offline = !data.session && isAuthRetryableFetchError(error);
    return { session: data.session, status: offline ? 'unreachable' : 'ready' };
  } catch (error) {
    if (error instanceof TimeoutError) return { session: null, status: 'unreachable' };
    console.error('Failed to restore auth session', error);
    return { session: null, status: 'ready' };
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [{ session, status }, setAuth] = useState<AuthState>({ session: null, status: 'loading' });

  /** An answer that came by event in the meantime is newer than a failed read. */
  const settle = useCallback((next: AuthState) => {
    setAuth((current) =>
      next.status === 'unreachable' && current.status === 'ready' ? current : next,
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    void restoreSession().then((next) => {
      if (!cancelled) settle(next);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      // Also null when the session merely could not be renewed; restoreSession tells them apart.
      if (event === 'INITIAL_SESSION') return;
      setAuth({ session: next, status: 'ready' });
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [settle]);

  const retry = useCallback(async () => {
    await withTimeout(renewStoredSession(), RESTORE_TIMEOUT_MS).catch(() => {});
    settle(await restoreSession());
  }, [settle]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      status,
      retry,
      signInWithEmail: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error ?? null };
      },
      signUpWithEmail: async (email, password) => {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) {
          return { error };
        }
        // Email confirmation is disabled for now; signup should return a session immediately.
        if (!data.session) {
          return { error: new SignUpWithoutSessionError() };
        }
        return { error: null };
      },
      signOut: async () => {
        // First: once signed out, the storage rules no longer allow it.
        await pendingAudio.close();
        try {
          await supabase.auth.signOut();
        } finally {
          pendingAudio.reopen();
        }
      },
    }),
    [session, status, retry],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
