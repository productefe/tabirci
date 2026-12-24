import type { DreamRow } from '@/lib/dreams';
import { supabase } from '@/lib/supabase';
import type { DreamTraditionAnalysis } from '@/lib/traditions';

export type InterpretationRow = {
  id: string;
  dream_id: string;
  quick_summary: string | null;
  themes: string[] | null;
  traditional_interpretation: string | null;
  psychological_interpretation: string | null;
  reflection_question: string | null;
  used_symbol_ids: string[] | null;
  model_version: string | null;
  prompt_version: string | null;
  created_at: string;
};

export async function interpretDream(dreamId: string): Promise<{
  data: InterpretationRow | null;
  error: Error | null;
}> {
  const { data, error } = await supabase.functions.invoke('interpretDream', {
    body: { dreamId },
  });

  if (data?.error) {
    return { data: null, error: new Error(String(data.error)) };
  }

  if (error) {
    const context = (error as { context?: Response }).context;
    if (context) {
      try {
        const payload = await context.json();
        if (payload?.error) {
          return { data: null, error: new Error(String(payload.error)) };
        }
      } catch {
        // fall through
      }
    }
    return { data: null, error: new Error(error.message) };
  }

  return {
    data: (data?.interpretation as InterpretationRow) ?? null,
    error: null,
  };
}

export type DreamPage = {
  dream: DreamRow;
  analyses: DreamTraditionAnalysis[];
  /** Traditional text from the older `interpretations` table. */
  legacyText: string | null;
};

/**
 * A dream with everything already written about it; null when it does not exist.
 * Throws when any part cannot be read, so "unreadable" never passes for "none".
 */
export async function fetchDreamPage(dreamId: string): Promise<DreamPage | null> {
  const [dream, analyses, legacy] = await Promise.all([
    supabase.from('dreams').select('*').eq('id', dreamId).maybeSingle(),
    supabase.from('dream_tradition_analyses').select('*').eq('dream_id', dreamId),
    supabase
      .from('interpretations')
      .select('traditional_interpretation')
      .eq('dream_id', dreamId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const error = dream.error ?? analyses.error ?? legacy.error;
  if (error) throw error;
  if (!dream.data) return null;
  return {
    dream: dream.data as DreamRow,
    analyses: (analyses.data ?? []) as DreamTraditionAnalysis[],
    legacyText: legacy.data?.traditional_interpretation?.trim() || null,
  };
}
