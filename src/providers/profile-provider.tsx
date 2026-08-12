import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { InterpretationPreference } from '@/constants/taxonomies';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type Profile = {
  id: string;
  display_name: string | null;
  notification_time: string | null;
  interpretation_preference: InterpretationPreference;
  timezone: string | null;
  onboarding_completed: boolean;
  created_at: string;
};

type ProfileContextValue = {
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  completeOnboarding: (input: {
    notificationTime: string;
    timezone: string;
  }) => Promise<{ error: Error | null }>;
  updateProfileSettings: (input: {
    notificationTime?: string;
    interpretationPreference?: InterpretationPreference;
  }) => Promise<{ error: Error | null }>;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, display_name, notification_time, interpretation_preference, timezone, onboarding_completed, created_at',
      )
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.error('Failed to load profile', error.message);
      setProfile(null);
      setLoading(false);
      return;
    }

    if (!data) {
      const { data: created, error: createError } = await supabase
        .from('profiles')
        .insert({
          id: user.id,
          display_name: user.email?.split('@')[0] ?? null,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul',
        })
        .select(
          'id, display_name, notification_time, interpretation_preference, timezone, onboarding_completed, created_at',
        )
        .single();

      if (createError) {
        console.error('Failed to create profile', createError.message);
        setProfile(null);
      } else {
        setProfile(created as Profile);
      }
      setLoading(false);
      return;
    }

    setProfile(data as Profile);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const completeOnboarding = useCallback(
    async ({ notificationTime, timezone }: { notificationTime: string; timezone: string }) => {
      if (!user) {
        return { error: new Error('Oturum bulunamadı.') };
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          notification_time: notificationTime,
          timezone,
          onboarding_completed: true,
        })
        .eq('id', user.id);

      if (error) {
        return { error: new Error(error.message) };
      }

      await refreshProfile();
      return { error: null };
    },
    [refreshProfile, user],
  );

  const updateProfileSettings = useCallback(
    async ({
      notificationTime,
      interpretationPreference,
    }: {
      notificationTime?: string;
      interpretationPreference?: InterpretationPreference;
    }) => {
      if (!user) {
        return { error: new Error('Oturum bulunamadı.') };
      }

      const patch: Record<string, string> = {};
      if (notificationTime) patch.notification_time = notificationTime;
      if (interpretationPreference) patch.interpretation_preference = interpretationPreference;

      const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
      if (error) {
        return { error: new Error(error.message) };
      }

      await refreshProfile();
      return { error: null };
    },
    [refreshProfile, user],
  );

  const value = useMemo(
    () => ({
      profile,
      loading,
      refreshProfile,
      completeOnboarding,
      updateProfileSettings,
    }),
    [profile, loading, refreshProfile, completeOnboarding, updateProfileSettings],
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
