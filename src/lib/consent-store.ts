import { createConsentStore } from '@/lib/ai-consent';
import { supabase } from '@/lib/supabase';

/** The answer lives in the account (`user_metadata.ai_consent`), so it follows the user. */
export const consentStore = createConsentStore({
  read: async () => {
    // getUser asks the server; the stored session could be out of date.
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user.user_metadata?.ai_consent;
  },
  write: async (record) => {
    const { error } = await supabase.auth.updateUser({ data: { ai_consent: record } });
    if (error) throw error;
  },
});
