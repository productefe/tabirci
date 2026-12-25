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
  /** Symbols each other tradition can read; only on newer `turk_islam` rows. */
  other_matches?: Partial<Record<TraditionId, number>> | null;
  model_version: string | null;
  prompt_version: string | null;
  created_at: string;
};

/** The traditions offered beside the traditional reading, which opens by itself. */
export type OtherTraditionId = Exclude<TraditionId, 'turk_islam'>;

export const OTHER_TRADITIONS: { id: OtherTraditionId; title: string; summary: string }[] = [
  {
    id: 'mevlana',
    title: 'Tasavvufi',
    summary: 'Rüyana kalbin yolculuğu ve içe dönüş açısından bakar.',
  },
  {
    id: 'ibn_sina',
    title: 'Psikoloji',
    summary: 'Rüyana duyguların ve günlük yaşamın açısından bakar.',
  },
  {
    id: 'uzak_dogu',
    title: 'Uzak Doğu',
    summary: 'Rüyana denge, akış ve doğanın döngüsü açısından bakar.',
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

/** One saved analysis, or null when there is none. Throws when it cannot be read. */
export async function fetchAnalysis(
  dreamId: string,
  tradition: TraditionId,
): Promise<DreamTraditionAnalysis | null> {
  const { data, error } = await supabase
    .from('dream_tradition_analyses')
    .select('*')
    .eq('dream_id', dreamId)
    .eq('tradition', tradition)
    .maybeSingle();
  if (error) throw error;
  return data as DreamTraditionAnalysis | null;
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
          const failure = new Error(String(payload.error));
          return { data: null, error: Object.assign(failure, { code: payload.code }) };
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
