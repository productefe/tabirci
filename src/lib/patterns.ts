import { supabase } from '@/lib/supabase';
import type { MatchedTerm } from '@/lib/traditions';

export type CountItem = { label: string; count: number };

export type PatternsSnapshot = {
  dreamCount: number;
  enoughData: boolean;
  topSymbols: CountItem[];
  emotionDistribution: CountItem[];
  thisMonthCount: number;
  lastMonthCount: number;
  /** Client-side load error message when queries fail */
  error?: string | null;
  /**
   * True when raw matched terms included case/spacing variants of the same
   * symbol (e.g. Gece / GECE) that were merged for presentation.
   */
  symbolCaseVariantsMerged?: boolean;
};

const MIN_DREAMS_FOR_PATTERNS = 3;
const SYMBOL_PREVIEW = 5;
const EMOTION_PREVIEW = 5;

function monthRange(offsetMonths: number): { start: string; end: string } {
  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const endDate = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(startDate), end: fmt(endDate) };
}

/** Exact-key tally — used for controlled emotion taxonomy values. */
function tally(values: (string | null | undefined)[]): CountItem[] {
  const map = new Map<string, number>();
  for (const value of values) {
    if (!value) continue;
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function normalizeSymbolKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

function isAllCapsTr(value: string): boolean {
  const letters = value.replace(/[^a-zA-ZçÇğĞıİöÖşŞüÜ]/g, '');
  if (!letters) return false;
  return letters === letters.toLocaleUpperCase('tr-TR');
}

/**
 * Prefer readable casing over ALL-CAPS LLM variants when merging.
 * Does not rewrite stored backend strings — only the derived display label.
 */
function preferDisplayLabel(current: string, candidate: string): string {
  const next = candidate.trim();
  if (!current) return formatDisplayLabel(next);
  if (isAllCapsTr(current) && !isAllCapsTr(next)) return formatDisplayLabel(next);
  if (isAllCapsTr(current) && isAllCapsTr(next)) return formatDisplayLabel(current);
  return formatDisplayLabel(current);
}

/** Title-case Turkish words for UI (Gece, Kapı, Boş tabak…). */
export function formatDisplayLabel(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return trimmed;
  return trimmed
    .split(' ')
    .map((word) => {
      const lower = word.toLocaleLowerCase('tr-TR');
      if (!lower) return word;
      return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
    })
    .join(' ');
}

/**
 * Symbol tally with Turkish case/spacing normalization.
 *
 * Finding: matched_terms stores casing variants (Gece/GECE, Kapı/KAPI) from
 * tradition analyses. Exact-string tally then lists them separately; UI
 * capitalize makes them look identical. Semantics are the same symbol, so
 * merging on tr-TR lowercase is safe — not a silent merge of different terms.
 */
export function tallySymbols(values: (string | null | undefined)[]): {
  items: CountItem[];
  mergedCaseVariants: boolean;
} {
  const map = new Map<string, { count: number; display: string; variants: Set<string> }>();

  for (const value of values) {
    if (!value?.trim()) continue;
    const raw = value.trim().replace(/\s+/g, ' ');
    const key = normalizeSymbolKey(raw);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { count: 1, display: formatDisplayLabel(raw), variants: new Set([raw]) });
    } else {
      existing.count += 1;
      existing.variants.add(raw);
      existing.display = preferDisplayLabel(existing.display, raw);
    }
  }

  const items = [...map.values()]
    .map((v) => ({ label: v.display, count: v.count }))
    .sort((a, b) => b.count - a.count);

  const mergedCaseVariants = [...map.values()].some((v) => v.variants.size > 1);

  return { items, mergedCaseVariants };
}

export async function fetchPatternsSnapshot(): Promise<PatternsSnapshot> {
  const { data: dreams, error: dreamsError } = await supabase
    .from('dreams')
    .select('id, dream_date, main_emotion')
    .order('dream_date', { ascending: false });

  if (dreamsError) {
    console.error('patterns dreams', dreamsError.message);
    return {
      dreamCount: 0,
      enoughData: false,
      topSymbols: [],
      emotionDistribution: [],
      thisMonthCount: 0,
      lastMonthCount: 0,
      error: 'Desenler yüklenemedi. Bağlantını kontrol edip yeniden dene.',
      symbolCaseVariantsMerged: false,
    };
  }

  const dreamRows = dreams ?? [];
  const dreamCount = dreamRows.length;
  const thisMonth = monthRange(0);
  const lastMonth = monthRange(-1);

  const thisMonthCount = dreamRows.filter(
    (d) => d.dream_date >= thisMonth.start && d.dream_date <= thisMonth.end,
  ).length;
  const lastMonthCount = dreamRows.filter(
    (d) => d.dream_date >= lastMonth.start && d.dream_date <= lastMonth.end,
  ).length;

  const emotionDistribution = tally(dreamRows.map((d) => d.main_emotion)).slice(
    0,
    8,
  );

  const dreamIds = dreamRows.map((d) => d.id);
  let topSymbols: CountItem[] = [];
  let symbolCaseVariantsMerged = false;
  let analysisErrorMessage: string | null = null;

  if (dreamIds.length > 0) {
    const { data: analysisRows, error: analysisError } = await supabase
      .from('dream_tradition_analyses')
      .select('matched_terms')
      .in('dream_id', dreamIds);

    if (analysisError) {
      console.error('patterns analyses', analysisError.message);
      analysisErrorMessage = 'Sembol eşleşmeleri yüklenemedi.';
    } else {
      const labels: string[] = [];
      for (const row of analysisRows ?? []) {
        const terms = (row.matched_terms ?? []) as MatchedTerm[];
        for (const term of terms) {
          if (term?.terim) labels.push(term.terim);
        }
      }
      const tallied = tallySymbols(labels);
      topSymbols = tallied.items.slice(0, 8);
      symbolCaseVariantsMerged = tallied.mergedCaseVariants;
    }
  }

  return {
    dreamCount,
    enoughData: dreamCount >= MIN_DREAMS_FOR_PATTERNS,
    topSymbols,
    emotionDistribution,
    thisMonthCount,
    lastMonthCount,
    error: analysisErrorMessage,
    symbolCaseVariantsMerged,
  };
}

export function buildPrimaryInsight(
  snapshot: PatternsSnapshot,
): { title: string; body: string } {
  const { thisMonthCount, lastMonthCount, topSymbols, emotionDistribution, dreamCount } =
    snapshot;

  if (dreamCount === 1) {
    return {
      title: 'İlk kayıt',
      body: 'Tek bir kayıtla desen henüz oluşmaz. Birkaç gece daha ekledikçe tekrarlar burada toplanır.',
    };
  }

  if (lastMonthCount === 0 && thisMonthCount > 0) {
    return {
      title: 'Bu ayın temposu',
      body: `Bu ay ${thisMonthCount} kayıt var. Geçen aya ait kayıt olmadığı için aylar arası karşılaştırma yapılamıyor.`,
    };
  }

  if (thisMonthCount > lastMonthCount && lastMonthCount > 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay kayıtların geçen aya göre arttı (${thisMonthCount} / ${lastMonthCount}). Bu bir neden değil — yalnızca sıklık farkı.`,
    };
  }

  if (thisMonthCount < lastMonthCount && thisMonthCount >= 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay geçen aya göre daha az kayıt var (${thisMonthCount} / ${lastMonthCount}). Tempo değişimi tek başına anlam taşımaz.`,
    };
  }

  if (thisMonthCount === lastMonthCount && thisMonthCount > 0) {
    return {
      title: 'Kayıt temposu',
      body: `Bu ay ve geçen ay aynı sayıda kayıt var (${thisMonthCount}). Tempo şimdilik dengeli görünüyor.`,
    };
  }

  const topSymbol = topSymbols[0];
  if (topSymbol && topSymbol.count >= 2) {
    return {
      title: 'Tekrarlayan sembol',
      body: `Arşivinde en sık eşleşen sembol: ${formatDisplayLabel(topSymbol.label)} (${topSymbol.count} eşleşme). Bu, gelenek yorumlarından sayılan tekrarları gösterir.`,
    };
  }

  const topEmotion = emotionDistribution[0];
  if (topEmotion && topEmotion.count >= 2) {
    return {
      title: 'Sık geçen duygu',
      body: `En sık işaretlediğin duygu: ${formatDisplayLabel(topEmotion.label)} (${topEmotion.count}). Bu klinik bir teşhis değil; senin etiketlerinden bir özet.`,
    };
  }

  return {
    title: 'Desenler birikiyor',
    body: `Arşivinde ${dreamCount} kayıt var. Tekrarlar netleştikçe burada sakin bir özet göreceksin.`,
  };
}

export { SYMBOL_PREVIEW, EMOTION_PREVIEW, MIN_DREAMS_FOR_PATTERNS };
