import { EMOTIONS } from '@/constants/taxonomies';
import { computeStreak, type DreamRow } from '@/lib/dreams';
import {
  buildRecentPatterns,
  countSymbols,
  dayOffset,
  MIN_DREAMS,
  queryRange,
  WINDOW_DAYS,
  type PatternAnalysis,
  type RecentPatterns,
} from '@/lib/pattern-count';
import { supabase } from '@/lib/supabase';

const LOAD_ERROR = 'Desenler yüklenemedi. Bağlantını kontrol edip yeniden dene.';
const SNAPSHOT_SYMBOLS = 8;

export type PatternsData = {
  patterns: RecentPatterns;
  streak: number;
  /** Every entry in the queried range; symbol sheets look their dreams up here. */
  dreams: DreamRow[];
};

async function fetchAnalyses(dreamIds: string[]) {
  if (dreamIds.length === 0) return { data: [] as PatternAnalysis[], error: null };
  const { data, error } = await supabase
    .from('dream_tradition_analyses')
    .select('dream_id, matched_terms')
    .in('dream_id', dreamIds);
  return { data: (data ?? []) as PatternAnalysis[], error };
}

/** Everything the Patterns screen shows: the last 30 days, plus the streak. */
export async function fetchRecentPatterns(
  now: Date,
): Promise<{ data: PatternsData | null; error: string | null }> {
  const range = queryRange(now);
  const [entries, first] = await Promise.all([
    supabase
      .from('dreams')
      .select('*')
      .gte('dream_date', range.start)
      .lte('dream_date', range.end)
      .order('dream_date', { ascending: false }),
    supabase.from('dreams').select('dream_date').order('dream_date', { ascending: true }).limit(1),
  ]);

  const entriesError = entries.error ?? first.error;
  if (entriesError) {
    console.error('patterns dreams', entriesError.message);
    return { data: null, error: LOAD_ERROR };
  }

  const dreams = (entries.data ?? []) as DreamRow[];
  const windowStart = dayOffset(now, 1 - WINDOW_DAYS);
  const analyses = await fetchAnalyses(
    dreams.filter((d) => d.dream_date >= windowStart).map((d) => d.id),
  );
  if (analyses.error) {
    console.error('patterns analyses', analyses.error.message);
    return { data: null, error: LOAD_ERROR };
  }

  return {
    data: {
      patterns: buildRecentPatterns({
        now,
        dreams,
        analyses: analyses.data,
        firstEntryDate: first.data?.[0]?.dream_date ?? null,
        emotionNames: EMOTIONS,
      }),
      streak: computeStreak(dreams.map((d) => d.dream_date)),
      dreams,
    },
    error: null,
  };
}

export type PatternsSnapshot = {
  enoughData: boolean;
  topSymbols: { label: string; count: number }[];
};

/** Whole-archive symbol counts for the interpretation screen's archive links. */
export async function fetchPatternsSnapshot(): Promise<PatternsSnapshot> {
  const empty: PatternsSnapshot = { enoughData: false, topSymbols: [] };

  const { data: dreams, error } = await supabase.from('dreams').select('id');
  if (error) {
    console.error('patterns snapshot dreams', error.message);
    return empty;
  }

  const analyses = await fetchAnalyses((dreams ?? []).map((d) => d.id));
  if (analyses.error) {
    console.error('patterns snapshot analyses', analyses.error.message);
    return empty;
  }

  return {
    enoughData: (dreams ?? []).length >= MIN_DREAMS,
    topSymbols: countSymbols(analyses.data, EMOTIONS).slice(0, SNAPSHOT_SYMBOLS),
  };
}
