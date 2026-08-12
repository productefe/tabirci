import type { Emotion } from '@/constants/taxonomies';
import { supabase } from '@/lib/supabase';
import type { DreamRow } from '@/lib/dreams';

export type ArchiveFilters = {
  emotion?: Emotion | null;
  nightmareOnly?: boolean;
};

export type ArchiveFetchResult = {
  data: DreamRow[];
  error: string | null;
};

/** Existing archive query — emotion + nightmare filters only. */
export async function fetchArchiveDreams(
  filters: ArchiveFilters = {},
): Promise<ArchiveFetchResult> {
  let query = supabase
    .from('dreams')
    .select('*')
    .order('dream_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (filters.emotion) {
    query = query.eq('main_emotion', filters.emotion);
  }
  if (filters.nightmareOnly) {
    query = query.eq('is_nightmare', true);
  }

  const { data, error } = await query;
  if (error) {
    console.error('archive fetch', error.message);
    return {
      data: [],
      error: 'Arşiv yüklenemedi. Bağlantını kontrol edip yeniden dene.',
    };
  }
  return { data: (data as DreamRow[]) ?? [], error: null };
}

/** Client-side search over already-fetched rows (no fake empty search UI). */
export function filterArchiveDreams(dreams: DreamRow[], query: string): DreamRow[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return dreams;

  return dreams.filter((dream) => {
    const haystack = [
      dream.title,
      dream.edited_transcript,
      dream.transcript,
      dream.main_emotion,
      dream.input_type,
      dream.dream_date,
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('tr-TR');
    return haystack.includes(q);
  });
}
