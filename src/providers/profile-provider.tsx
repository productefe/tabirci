import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  profileStatus,
  settleProfile,
  withTimeout,
  type ProfileState,
  type ProfileStatus,
} from '@/lib/connection';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type Profile = {
  id: string;
  display_name: string | null;
  notification_time: string | null;
  timezone: string | null;
  onboarding_completed: boolean;
  created_at: string;
};

type ProfileContextValue = {
  profile: Profile | null;
  /** `failed`: the profile has never been read, so nothing may be assumed about it. */
  status: ProfileStatus;
  refreshProfile: () => Promise<void>;
  completeOnboarding: (input: {
    notificationTime: string;
    timezone: string;
  }) => Promise<{ error: Error | null }>;
  updateProfileSettings: (input: {
    notificationTime: string;
  }) => Promise<{ error: Error | null }>;
};

const COLUMNS = 'id, display_name, notification_time, timezone, onboarding_completed, created_at';
const TIMEOUT_MS = 8000;

const NO_SESSION = 'Oturum bulunamadı.';
const NOT_SAVED = 'Kaydedilemedi. Bağlantına bakıp yeniden dene.';

/** Reads the profile, creating it on the first sign-in. Throws when it cannot. */
async function fetchProfile(userId: string, email: string | undefined): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data as Profile;

  const { data: created, error: createError } = await supabase
    .from('profiles')
    .insert({
      id: userId,
      display_name: email?.split('@')[0] ?? null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul',
    })
    .select(COLUMNS)
    .single();
  if (createError) throw createError;
  return created as Profile;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const email = user?.email;
  const [state, setState] = useState<ProfileState<Profile> | null>(null);
  /** Answers for an account that has since signed out are dropped. */
  const currentUser = useRef<string | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    let loaded: Profile | null = null;
    try {
      loaded = await withTimeout(fetchProfile(userId, email), TIMEOUT_MS);
    } catch (error) {
      console.warn('Failed to load profile', (error as Error).message);
    }
    if (currentUser.current !== userId) return;
    setState((previous) => settleProfile(previous, userId, loaded));
  }, [userId, email]);

  useEffect(() => {
    currentUser.current = userId;
    void refreshProfile();
  }, [refreshProfile, userId]);

  const save = useCallback(
    async (patch: Partial<Profile>) => {
      if (!userId) return { error: new Error(NO_SESSION) };
      try {
        const { data, error } = await withTimeout(
          supabase.from('profiles').update(patch).eq('id', userId).select(COLUMNS).single(),
          TIMEOUT_MS,
        );
        if (error) throw error;
        if (currentUser.current === userId) {
          setState((previous) => settleProfile(previous, userId, data as Profile));
        }
        return { error: null };
      } catch (error) {
        console.warn('Failed to save profile', (error as Error).message);
        return { error: new Error(NOT_SAVED) };
      }
    },
    [userId],
  );

  const completeOnboarding = useCallback(
    ({ notificationTime, timezone }: { notificationTime: string; timezone: string }) =>
      save({ notification_time: notificationTime, timezone, onboarding_completed: true }),
    [save],
  );

  const updateProfileSettings = useCallback(
    ({ notificationTime }: { notificationTime: string }) =>
      save({ notification_time: notificationTime }),
    [save],
  );

  const status = profileStatus(state, userId);
  const profile = state && state.userId === userId ? state.profile : null;

  const value = useMemo(
    () => ({ profile, status, refreshProfile, completeOnboarding, updateProfileSettings }),
    [profile, status, refreshProfile, completeOnboarding, updateProfileSettings],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return context;
}
