import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform, type AppStateStatus } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase env vars. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY in .env.local',
  );
}

/** Expo web static rendering runs this module in Node, where AsyncStorage touches `window`. */
const isWebSsr = Platform.OS === 'web' && typeof window === 'undefined';

const storage = isWebSsr ? undefined : AsyncStorage;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage,
    autoRefreshToken: !isWebSsr,
    persistSession: !isWebSsr,
    detectSessionInUrl: false,
  },
});

if (!isWebSsr) {
  AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

let renewing: Promise<unknown> | null = null;

/**
 * Renews the stored session right now. After a failure the shared client repeats
 * that failure for a minute without asking the server, so "Yeniden dene" needs a
 * client without that memory; the shared one then finds the new session in storage.
 */
export function renewStoredSession(): Promise<unknown> {
  renewing ??= createClient(supabaseUrl!, supabaseKey!, {
    auth: { storage, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false },
  })
    .auth.getSession()
    .finally(() => {
      renewing = null;
    });
  return renewing;
}
