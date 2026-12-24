import type { DatePager } from '@/lib/pattern-count';
import { supabase } from '@/lib/supabase';

/**
 * Nights marked "Dün gece rüya görmedim". They live outside `dreams` and never
 * reach dream counts, symbols, emotions, interpretations, quotas or credits.
 *
 * Every call names its user: a request that outlives a sign-out can then
 * neither read nor write the next account's nights.
 */
const TABLE = 'dreamless_nights';

export function dreamlessPager(userId: string): DatePager {
  return async (before, limit) => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('night_date')
      .eq('user_id', userId)
      .lt('night_date', before)
      .order('night_date', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => String(row.night_date));
  };
}

/** Marked nights in a date range; empty on error, so the calendar works without them. */
export async function fetchDreamlessDates(
  userId: string,
  start: string,
  end: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('night_date')
    .eq('user_id', userId)
    .gte('night_date', start)
    .lte('night_date', end);
  if (error) {
    console.warn('dreamless nights', error.message);
    return [];
  }
  return (data ?? []).map((row) => String(row.night_date));
}

/** What is recorded for one day; a null field could not be read. */
export async function fetchNightState(
  userId: string,
  date: string,
): Promise<{ hasEntry: boolean | null; marked: boolean | null }> {
  const [entry, mark] = await Promise.all([
    supabase.from('dreams').select('id').eq('user_id', userId).eq('dream_date', date).limit(1),
    supabase.from(TABLE).select('id').eq('user_id', userId).eq('night_date', date).limit(1),
  ]);
  return {
    hasEntry: entry.error ? null : entry.data.length > 0,
    marked: mark.error ? null : mark.data.length > 0,
  };
}

/** Marking a night twice is harmless. Resolves to false when it was not saved. */
export async function markDreamless(userId: string, date: string): Promise<boolean> {
  const { error } = await supabase
    .from(TABLE)
    .upsert(
      { user_id: userId, night_date: date },
      { onConflict: 'user_id,night_date', ignoreDuplicates: true },
    );
  if (error) console.warn('mark dreamless', error.message);
  return !error;
}

export async function unmarkDreamless(userId: string, date: string): Promise<boolean> {
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('night_date', date);
  if (error) console.warn('unmark dreamless', error.message);
  return !error;
}
