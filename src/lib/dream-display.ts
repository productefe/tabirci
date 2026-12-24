import type { DreamRow } from '@/lib/dreams';

const FALLBACK_TITLE_MAX = 40;
const LEGACY_TITLE_CUT = 48;
const PLACEHOLDER_TITLES = new Set(['Rüya kaydı', 'Rüya']);

export function capitalizeTr(value: string): string {
  return value.charAt(0).toLocaleUpperCase('tr-TR') + value.slice(1);
}

export function dreamText(dream: DreamRow): string | null {
  const text = (dream.edited_transcript ?? dream.transcript)?.replace(/\s+/g, ' ').trim();
  return text || null;
}

/** First `max` characters, cut back to the last whole word, ending in "…". */
export function fallbackTitle(text: string, max = FALLBACK_TITLE_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const window = clean.slice(0, max + 1);
  const lastSpace = window.lastIndexOf(' ');
  const head = lastSpace > 0 ? window.slice(0, lastSpace) : clean.split(' ')[0];
  return `${head.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

/** Title worth showing on its own, or null for placeholders and transcript cuts. */
export function storedTitle(dream: DreamRow, text: string | null): string | null {
  const title = dream.title?.trim();
  if (!title || PLACEHOLDER_TITLES.has(title)) return null;
  // Pre-migration rows stored a raw 48-char transcript cut as the title.
  if (text && title === (dream.edited_transcript ?? dream.transcript)?.slice(0, LEGACY_TITLE_CUT)) {
    return null;
  }
  return title;
}

export function dreamTitle(dream: DreamRow): string {
  if (dream.input_type === 'feeling_only') {
    return dream.main_emotion ? capitalizeTr(dream.main_emotion) : 'His kaydı';
  }
  const text = dreamText(dream);
  return storedTitle(dream, text) ?? (text ? fallbackTitle(text) : 'Rüya');
}

/** Transcript from the start; hidden when it would repeat the title verbatim. */
export function dreamPreview(dream: DreamRow): string | null {
  if (dream.input_type === 'feeling_only') return null;
  const text = dreamText(dream);
  if (!text || text === dreamTitle(dream)) return null;
  return text;
}

export function dreamEmotionLabel(dream: DreamRow): string | null {
  return dream.main_emotion ? capitalizeTr(dream.main_emotion) : null;
}
