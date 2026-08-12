import type { DreamRow } from '@/lib/dreams';
import { supabase } from '@/lib/supabase';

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

export async function fetchInterpretationForDream(
  dreamId: string,
): Promise<InterpretationRow | null> {
  const { data, error } = await supabase
    .from('interpretations')
    .select('*')
    .eq('dream_id', dreamId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Failed to load interpretation', error.message);
    return null;
  }

  return data as InterpretationRow | null;
}

export async function fetchDreamById(dreamId: string): Promise<DreamRow | null> {
  const { data, error } = await supabase.from('dreams').select('*').eq('id', dreamId).maybeSingle();
  if (error) {
    console.error('Failed to load dream', error.message);
    return null;
  }
  return data as DreamRow | null;
}
