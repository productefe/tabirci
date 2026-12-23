import { supabase } from '@/lib/supabase';

export type TraditionId = 'turk_islam' | 'mevlana' | 'ibn_sina' | 'uzak_dogu';

export type MatchedTerm = {
  terim: string;
  anlam: string;
  reason: string;
  anlayis?: string;
  /** `anlam` is a fixed note instead of the dictionary meaning. */
  hassas?: boolean;
};

export type AnalysisSource = {
  sembol: string;
  source_name: string;
  source_ref: string | null;
  source_type: 'klasik_metin' | 'akademik' | 'derleme' | 'cerceve';
};

export type DreamTraditionAnalysis = {
  id: string;
  dream_id: string;
  tradition: TraditionId;
  interpretation_text: string;
  match_rationale: string;
  matched_terms: MatchedTerm[];
  /** Missing or null on analyses saved before sources were added. */
  sources?: AnalysisSource[] | null;
  model_version: string | null;
  prompt_version: string | null;
  created_at: string;
};

export const TRADITIONS: Array<{
  id: TraditionId;
  title: string;
  creditLabel: string;
}> = [
  {
    id: 'turk_islam',
    title: 'Geleneksel Türk-İslam Tabiri',
    creditLabel: '1 kredi',
  },
  {
    id: 'mevlana',
    title: 'Tasavvufi',
    creditLabel: '1 kredi',
  },
  {
    id: 'ibn_sina',
    title: 'Psikoloji',
    creditLabel: '1 kredi',
  },
  {
    id: 'uzak_dogu',
    title: 'Uzak Doğu Felsefesi',
    creditLabel: '1 kredi',
  },
];

export async function fetchAnalysesForDream(
  dreamId: string,
): Promise<DreamTraditionAnalysis[]> {
  const { data, error } = await supabase
    .from('dream_tradition_analyses')
    .select('*')
    .eq('dream_id', dreamId);

  if (error) {
    console.error('Failed to load tradition analyses', error.message);
    return [];
  }

  return (data ?? []) as DreamTraditionAnalysis[];
}

export async function analyzeTradition(
  dreamId: string,
  tradition: TraditionId,
): Promise<{ data: DreamTraditionAnalysis | null; error: Error | null }> {
  const { data, error } = await supabase.functions.invoke('analyzeDreamTradition', {
    body: { dreamId, tradition },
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
    data: (data?.analysis as DreamTraditionAnalysis) ?? null,
    error: null,
  };
}
