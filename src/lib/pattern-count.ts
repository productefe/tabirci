/**
 * Pure counting and wording for the Patterns screen.
 * No runtime imports, so `node --test` can load it directly.
 */

export const WINDOW_DAYS = 30;
export const MIN_DREAMS = 3;
/** A symbol has to appear in this many dreams to count as repeating. */
export const MIN_REPEAT = 2;
export const BLOB_LIMIT = 5;
export const EMOTION_SEGMENTS = 6;

export type PatternDream = {
  id: string;
  dream_date: string;
  input_type: string;
  main_emotion: string | null;
};

export type PatternAnalysis = {
  dream_id: string;
  matched_terms: { terim?: string | null }[] | null;
};

export type SymbolCount = { key: string; label: string; count: number; dreamIds: string[] };
export type EmotionCount = { key: string; label: string; count: number };

export type RecentPatterns = {
  /** Dreams in the last 30 days, without feeling-only entries. */
  dreamCount: number;
  interpretedCount: number;
  uninterpretedCount: number;
  symbols: SymbolCount[];
  emotions: EmotionCount[];
  /** Dreams in the 30 days before that; null when a comparison would be unfair. */
  previousCount: number | null;
};

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Turkish lowercase that does not depend on the device's locale data. */
export function lowerTr(value: string): string {
  return value
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/i\u0307/g, 'i');
}

function upperFirstTr(value: string): string {
  const first = value.charAt(0);
  const upper = first === 'i' ? 'İ' : first === 'ı' ? 'I' : first.toUpperCase();
  return upper + value.slice(1);
}

export function symbolKey(value: string): string {
  return lowerTr(value).replace(/\s+/g, ' ').trim();
}

/** Title-case Turkish words (Gece, Kapı, Boş Tabak). */
export function displayLabel(value: string): string {
  return symbolKey(value).split(' ').map(upperFirstTr).join(' ');
}

const UNIT_SUFFIX = ['', 'inde', 'sinde', 'ünde', 'ünde', 'inde', 'sında', 'sinde', 'inde', 'unda'];
const TENS_SUFFIX = ['', 'unda', 'sinde', 'unda', 'ında', 'sinde', 'ında', 'inde', 'inde', 'ında'];

/** 4 → "4'ünde", 6 → "6'sında". */
export function inCount(n: number): string {
  const suffix = UNIT_SUFFIX[n % 10] || TENS_SUFFIX[Math.floor(n / 10) % 10] || 'ünde';
  return `${n}'${suffix}`;
}

// ---------------------------------------------------------------------------
// Local calendar days
// ---------------------------------------------------------------------------

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Local day `offset` days away; built from date parts, so DST cannot shift it. */
export function dayOffset(now: Date, offset: number): string {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
}

// ---------------------------------------------------------------------------
// Night string (streak)
// ---------------------------------------------------------------------------

export type NightKind = 'dream' | 'dreamless' | 'empty';

export type NightString = {
  /** Consecutive nights up to today, or up to yesterday while today is still empty. */
  streak: number;
  /** Last seven days, oldest first; the last one is today. */
  week: { date: string; kind: NightKind }[];
};

const WEEK = 7;

/** The only streak rule in the app. `entryDates` covers dreams and feeling-only entries. */
export function nightString(input: {
  now: Date;
  entryDates: Iterable<string>;
  dreamlessDates: Iterable<string>;
}): NightString {
  const { now } = input;
  const entries = new Set(input.entryDates);
  const dreamless = new Set(input.dreamlessDates);
  // A dream on the same day wins over a dreamless mark.
  const kindOf = (date: string): NightKind =>
    entries.has(date) ? 'dream' : dreamless.has(date) ? 'dreamless' : 'empty';

  const newest = kindOf(dayOffset(now, 0)) === 'empty' ? -1 : 0;
  let streak = 0;
  while (kindOf(dayOffset(now, newest - streak)) !== 'empty') streak += 1;

  const week = Array.from({ length: WEEK }, (_, i) => {
    const date = dayOffset(now, i + 1 - WEEK);
    return { date, kind: kindOf(date) };
  });
  return { streak, week };
}

/** Up to `limit` dates strictly before `before`, newest first. Repeats are fine. */
export type DatePager = (before: string, limit: number) => Promise<string[]>;

/** Stays under Supabase's default cap of 1000 rows per request. */
const PAGE_SIZE = 500;

/**
 * Pages back from today only as far as the streak reaches, so a long history
 * neither cuts the streak short nor gets downloaded for nothing.
 */
export async function loadNightString(input: {
  now: Date;
  entries: DatePager;
  dreamless: DatePager;
  pageSize?: number;
}): Promise<NightString> {
  const { now, pageSize = PAGE_SIZE } = input;
  const tomorrow = dayOffset(now, 1);
  /** `known`: every date from here on is loaded; null once the source has no more. */
  const source = (pager: DatePager) => ({ pager, dates: [] as string[], known: tomorrow as string | null });
  const entries = source(input.entries);
  const dreamless = source(input.dreamless);

  for (;;) {
    const result = nightString({
      now,
      entryDates: entries.dates,
      dreamlessDates: dreamless.dates,
    });
    const todayEmpty = result.week[WEEK - 1].kind === 'empty';
    const gap = dayOffset(now, -result.streak - (todayEmpty ? 1 : 0));
    const needed = gap < result.week[0].date ? gap : result.week[0].date;
    const pending = [entries, dreamless].filter((s) => s.known !== null && s.known > needed);
    if (pending.length === 0) return result;

    await Promise.all(
      pending.map(async (s) => {
        const page = await s.pager(s.known ?? tomorrow, pageSize);
        s.dates.push(...page);
        s.known = page.length < pageSize ? null : page[page.length - 1];
      }),
    );
  }
}

export function streakTitle(streak: number): string {
  return streak > 0 ? `${streak} gecelik dizi` : 'Dizin bu gece başlayabilir';
}

/** One sentence for screen readers. */
export function nightStringLabel({ streak, week }: NightString): string {
  const count = (kind: NightKind) => week.filter((d) => d.kind === kind).length;
  const parts = [
    { n: count('dream'), name: 'rüya' },
    { n: count('dreamless'), name: 'rüyasız gece' },
  ]
    .filter(({ n }) => n > 0)
    .map(({ n, name }) => `${inCount(n)} ${name}`);
  const summary = parts.length > 0 ? `Son 7 günün ${parts.join(', ')}.` : 'Son 7 günde kayıt yok.';
  return `${streakTitle(streak)}. ${summary}`;
}

// ---------------------------------------------------------------------------
// Counting
// ---------------------------------------------------------------------------

function byCount<T extends { key: string; count: number }>(a: T, b: T): number {
  return b.count - a.count || a.key.localeCompare(b.key, 'tr');
}

/** Each symbol counts at most once per dream, however many readings mention it. */
export function countSymbols(
  analyses: PatternAnalysis[],
  excluded: readonly string[],
): SymbolCount[] {
  const skip = new Set(excluded.map(symbolKey));
  const dreamsBySymbol = new Map<string, Set<string>>();
  for (const analysis of analyses) {
    for (const term of analysis.matched_terms ?? []) {
      const key = symbolKey(term?.terim ?? '');
      if (!key || skip.has(key)) continue;
      const dreams = dreamsBySymbol.get(key) ?? new Set<string>();
      dreams.add(analysis.dream_id);
      dreamsBySymbol.set(key, dreams);
    }
  }
  return [...dreamsBySymbol]
    .map(([key, dreams]) => ({
      key,
      label: displayLabel(key),
      count: dreams.size,
      dreamIds: [...dreams],
    }))
    .sort(byCount);
}

export function countEmotions(dreams: Pick<PatternDream, 'main_emotion'>[]): EmotionCount[] {
  const counts = new Map<string, number>();
  for (const { main_emotion } of dreams) {
    const key = symbolKey(main_emotion ?? '');
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .map(([key, count]) => ({ key, label: upperFirstTr(key), count }))
    .sort(byCount);
}

/** Keeps the strip readable: the smallest emotions fold into "Diğer". */
export function emotionSegments(emotions: EmotionCount[]): EmotionCount[] {
  if (emotions.length <= EMOTION_SEGMENTS) return emotions;
  const rest = emotions.slice(EMOTION_SEGMENTS - 1);
  const count = rest.reduce((sum, item) => sum + item.count, 0);
  return [...emotions.slice(0, EMOTION_SEGMENTS - 1), { key: 'diğer', label: 'Diğer', count }];
}

export function buildRecentPatterns(input: {
  now: Date;
  dreams: PatternDream[];
  analyses: PatternAnalysis[];
  firstEntryDate: string | null;
  emotionNames: readonly string[];
}): RecentPatterns {
  const { now, dreams, analyses, firstEntryDate, emotionNames } = input;
  const between = (from: number, to: number) => {
    const start = dayOffset(now, from);
    const end = dayOffset(now, to);
    return dreams.filter((d) => d.dream_date >= start && d.dream_date <= end);
  };
  const isDream = (d: PatternDream) => d.input_type !== 'feeling_only';

  const recent = between(1 - WINDOW_DAYS, 0);
  const recentDreams = recent.filter(isDream);
  const ids = new Set(recentDreams.map((d) => d.id));
  const recentAnalyses = analyses.filter((a) => ids.has(a.dream_id));
  const interpretedCount = new Set(recentAnalyses.map((a) => a.dream_id)).size;

  const previous = between(1 - 2 * WINDOW_DAYS, -WINDOW_DAYS).filter(isDream).length;
  const comparable =
    firstEntryDate !== null && firstEntryDate <= dayOffset(now, -2 * WINDOW_DAYS) && previous > 0;

  return {
    dreamCount: recentDreams.length,
    interpretedCount,
    uninterpretedCount: recentDreams.length - interpretedCount,
    symbols: countSymbols(recentAnalyses, emotionNames),
    emotions: countEmotions(recent),
    previousCount: comparable ? previous : null,
  };
}

export function repeatingSymbols(patterns: RecentPatterns): SymbolCount[] {
  return patterns.symbols.filter((s) => s.count >= MIN_REPEAT);
}

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

export type Featured = {
  sentence: string;
  detail: string | null;
  pending: string | null;
  /** False for the "nothing yet" sentences; those never light the tab badge. */
  hasSymbol: boolean;
};

const NAMED_TIES = 3;

function joinTr(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
}

export function featured(patterns: RecentPatterns): Featured {
  const { interpretedCount, uninterpretedCount } = patterns;
  const pending =
    uninterpretedCount > 0 ? `${uninterpretedCount} rüyan henüz yorumlanmadı.` : null;

  if (interpretedCount === 0) {
    return {
      sentence: 'Rüyalarını yorumlattıkça semboller burada belirecek.',
      detail: null,
      pending,
      hasSymbol: false,
    };
  }

  const repeating = repeatingSymbols(patterns);
  if (repeating.length === 0) {
    return {
      sentence: 'Son 30 günde tekrar eden bir sembol henüz yok.',
      detail: null,
      pending,
      hasSymbol: false,
    };
  }

  const top = repeating.filter((s) => s.count === repeating[0].count).map((s) => s.key);
  const ratio = `orumlanan ${interpretedCount} rüyanın ${inCount(repeating[0].count)}`;

  if (top.length <= 2) {
    return {
      sentence: `Son 30 günde rüyalarında en çok ${joinTr(top)} vardı.`,
      detail: top.length === 1 ? `Y${ratio}` : `İkisi de y${ratio}`,
      pending,
      hasSymbol: true,
    };
  }

  const names =
    top.length > NAMED_TIES
      ? `${top.slice(0, NAMED_TIES).join(', ')} ve ${top.length - NAMED_TIES} sembol daha`
      : joinTr(top);
  return {
    sentence: 'Son 30 günde birkaç sembol aynı sıklıkta geçti.',
    detail: `${upperFirstTr(names)}: her biri y${ratio}`,
    pending,
    hasSymbol: true,
  };
}

export function comparisonLine(patterns: RecentPatterns): string | null {
  if (patterns.previousCount === null) return null;
  return `Önceki 30 günde ${patterns.previousCount} rüya yazmıştın, son 30 günde ${patterns.dreamCount}.`;
}

// ---------------------------------------------------------------------------
// Blob layout
// ---------------------------------------------------------------------------

export type BlobCell = { index: number; cx: number; cy: number; r: number };
export type BlobRow = { height: number; cellWidth: number; cells: BlobCell[] };

const ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2] };
/** Fixed vertical nudge per slot, so the group looks hand-placed yet never moves. */
const NUDGE = [
  [0, 12, 4],
  [8, 0, 6],
];
const MAX_NUDGE = 12;
const MAX_RADIUS = 52;
const MIN_RADIUS = 24;
const CELL_GAP = 6;

/** Every blob stays inside its own cell, so equal counts cannot overlap either. */
export function blobLayout(counts: number[], width: number): BlobRow[] {
  const shown = counts.slice(0, BLOB_LIMIT);
  const rows = ROWS[shown.length];
  if (!rows || width <= 0) return [];
  const max = Math.max(...shown);
  const maxRadius = Math.min(MAX_RADIUS, width / Math.max(...rows) / 2 - CELL_GAP);

  const height = maxRadius * 2 + MAX_NUDGE;
  let index = 0;
  return rows.map((columns, row) => {
    const cellWidth = width / columns;
    const cells = Array.from({ length: columns }, (_, column) => {
      const r = Math.min(
        maxRadius,
        Math.max(MIN_RADIUS, maxRadius * Math.sqrt(shown[index] / max)),
      );
      const cell = {
        index,
        cx: cellWidth * (column + 0.5),
        // Bottom-aligned, so a small blob still sits right above its label.
        cy: height - NUDGE[row][column] - r,
        r,
      };
      index += 1;
      return cell;
    });
    return { height, cellWidth, cells };
  });
}

/** Preferred colour per emotion; a repeat takes the next unused pool colour. */
export function distinctColors(preferred: string[], pool: readonly string[]): string[] {
  const used = new Set<string>();
  return preferred.map((color) => {
    const pick = used.has(color) ? (pool.find((c) => !used.has(c)) ?? color) : color;
    used.add(pick);
    return pick;
  });
}
