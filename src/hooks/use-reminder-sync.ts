import { useEffect } from 'react';
import { AppState } from 'react-native';

import { morningReminder } from '@/lib/morning-reminder';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

/** Keeps the scheduled reminder in step with the account, its time and the permission. */
export function useReminderSync() {
  const { user, status } = useAuth();
  const { profile } = useProfile();
  const userId = user?.id;
  const signedOut = status === 'ready' && !userId;
  const known = profile !== null;
  const time = profile?.onboarding_completed ? profile.notification_time : null;

  useEffect(() => {
    if (signedOut) void morningReminder.setTarget(null);
    // Without a connection the profile is unknown and the reminder stays as it is.
    else if (userId && known) void morningReminder.setTarget(time ? { userId, time } : null);
  }, [signedOut, userId, known, time]);

  useEffect(() => {
    // The permission may have been changed in Settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void morningReminder.sync();
    });
    return () => subscription.remove();
  }, []);
}
