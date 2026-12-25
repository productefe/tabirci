import { clearDreamDraft } from '@/lib/dream-draft';
import { supabase } from '@/lib/supabase';

export type ExportPayload = {
  exported_at: string;
  profile: unknown;
  dreams: unknown[];
  dreamless_nights: unknown[];
  dream_symbols: unknown[];
  dream_themes: unknown[];
  interpretations: unknown[];
  dream_tradition_analyses: unknown[];
};

export async function exportUserData(): Promise<{ data: ExportPayload | null; error: Error | null }> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { data: null, error: new Error('Oturum bulunamadı.') };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) {
    return { data: null, error: new Error(profileError.message) };
  }

  const { data: dreams, error: dreamsError } = await supabase
    .from('dreams')
    .select('*')
    .eq('user_id', user.id)
    .order('dream_date', { ascending: false });
  if (dreamsError) {
    return { data: null, error: new Error(dreamsError.message) };
  }

  const { data: dreamlessNights, error: dreamlessError } = await supabase
    .from('dreamless_nights')
    .select('*')
    .eq('user_id', user.id)
    .order('night_date', { ascending: false });
  if (dreamlessError) {
    return { data: null, error: new Error(dreamlessError.message) };
  }

  const dreamIds = (dreams ?? []).map((d) => d.id);
  let dream_symbols: unknown[] = [];
  let dream_themes: unknown[] = [];
  let interpretations: unknown[] = [];
  let dream_tradition_analyses: unknown[] = [];

  if (dreamIds.length > 0) {
    const [symbolsRes, themesRes, interpretationsRes, analysesRes] = await Promise.all([
      supabase.from('dream_symbols').select('*').in('dream_id', dreamIds),
      supabase.from('dream_themes').select('*').in('dream_id', dreamIds),
      supabase.from('interpretations').select('*').in('dream_id', dreamIds),
      supabase.from('dream_tradition_analyses').select('*').in('dream_id', dreamIds),
    ]);

    if (
      symbolsRes.error ||
      themesRes.error ||
      interpretationsRes.error ||
      analysesRes.error
    ) {
      return {
        data: null,
        error: new Error(
          symbolsRes.error?.message ||
            themesRes.error?.message ||
            interpretationsRes.error?.message ||
            analysesRes.error?.message ||
            'Dışa aktarma başarısız.',
        ),
      };
    }

    dream_symbols = symbolsRes.data ?? [];
    dream_themes = themesRes.data ?? [];
    interpretations = interpretationsRes.data ?? [];
    dream_tradition_analyses = analysesRes.data ?? [];
  }

  return {
    data: {
      exported_at: new Date().toISOString(),
      profile,
      dreams: dreams ?? [],
      dreamless_nights: dreamlessNights ?? [],
      dream_symbols,
      dream_themes,
      interpretations,
      dream_tradition_analyses,
    },
    error: null,
  };
}

export async function deleteAccount(): Promise<{ error: Error | null }> {
  const { data, error } = await supabase.functions.invoke('deleteAccount', {
    body: {},
  });

  if (data?.error) {
    return { error: new Error(String(data.error)) };
  }
  if (error) {
    const context = (error as { context?: Response }).context;
    if (context) {
      try {
        const payload = await context.json();
        if (payload?.error) {
          return { error: new Error(String(payload.error)) };
        }
      } catch {
        // fall through
      }
    }
    return { error: new Error(error.message) };
  }

  // Also the unsaved text of a dream, which signing out alone keeps.
  clearDreamDraft();
  await supabase.auth.signOut();
  return { error: null };
}
