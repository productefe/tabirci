/**
 * Interpretation requests, kept outside the screens: one per dream and tradition,
 * whoever asks and however often. No runtime imports, so `node --test` can load
 * it directly.
 */

import type { DreamTraditionAnalysis, OtherTraditionId, TraditionId } from '@/lib/traditions';

export type RequestState =
  | { status: 'idle' }
  | { status: 'running'; startedAt: number }
  | { status: 'failed'; message: string }
  /** `seen` turns true once shown, so the text appears softly only the first time. */
  | { status: 'done'; analysis: DreamTraditionAnalysis; seen: boolean };

export type RequestDream = {
  id: string;
  input_type: string;
  transcript: string | null;
  edited_transcript: string | null;
};

type RequestDeps = {
  /** Throws when the text may not be sent. */
  authorize: () => Promise<void>;
  generate: (dreamId: string, tradition: TraditionId) => Promise<DreamTraditionAnalysis>;
  /** Saved interpretation, or null when there is none. */
  loadSaved: (dreamId: string, tradition: TraditionId) => Promise<DreamTraditionAnalysis | null>;
  now?: () => number;
};

const IDLE: RequestState = { status: 'idle' };
const FAILED_TEXT = 'Tabir şu an hazırlanamadı.';
/** Refusals whose text from the server is shown as it is. */
const REFUSAL_CODES: readonly unknown[] = ['daily_limit', 'consent_required'];
const MIN_TEXT = 3;

/** Feeling-only entries and empty texts are never interpreted. */
export function canInterpret(dream: RequestDream): boolean {
  if (dream.input_type === 'feeling_only') return false;
  return (dream.edited_transcript ?? dream.transcript ?? '').trim().length >= MIN_TEXT;
}

/** The dictionary had no entry for any symbol: a fixed text, written without a model. */
export function hasNoMatch(analysis: DreamTraditionAnalysis): boolean {
  return !analysis.matched_terms?.length && !analysis.model_version;
}

/** Also the order of preference when two traditions read equally many symbols. */
const SUGGESTIONS: { id: OtherTraditionId; name: string }[] = [
  { id: 'ibn_sina', name: 'Psikoloji' },
  { id: 'mevlana', name: 'Tasavvuf' },
  { id: 'uzak_dogu', name: 'Uzak Doğu' },
];

/** Where to look when the traditional reading found nothing; null when nowhere helps. */
export function suggestTradition(
  traditional: DreamTraditionAnalysis,
): { id: OtherTraditionId; note: string } | null {
  if (!hasNoMatch(traditional)) return null;
  const counts = traditional.other_matches;
  let best = SUGGESTIONS[0];
  // Records from before the counts keep the psychology suggestion.
  if (counts) {
    const countOf = (id: OtherTraditionId) => counts[id] ?? 0;
    for (const option of SUGGESTIONS) if (countOf(option.id) > countOf(best.id)) best = option;
    if (countOf(best.id) === 0) return null;
  }
  return { id: best.id, note: `Bu rüyaya ${best.name} gözüyle bakabilirsin.` };
}

/** Known to have no entry for any symbol of this dream. */
export function isUnreadableBy(
  traditional: DreamTraditionAnalysis | undefined,
  tradition: OtherTraditionId,
): boolean {
  return traditional?.other_matches?.[tradition] === 0;
}

export function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export const REVEAL_TOTAL_MS = 600;
const REVEAL_FADE_MS = 300;
const REVEAL_STEP_MS = 120;

/** Fade timing of paragraph `index`; the last one ends within REVEAL_TOTAL_MS. */
export function revealTiming(index: number, count: number): { delay: number; duration: number } {
  const step =
    count > 1 ? Math.min(REVEAL_STEP_MS, (REVEAL_TOTAL_MS - REVEAL_FADE_MS) / (count - 1)) : 0;
  return { delay: Math.round(index * step), duration: REVEAL_FADE_MS };
}

export function createAnalysisRequests({
  authorize,
  generate,
  loadSaved,
  now = Date.now,
}: RequestDeps) {
  let account: string | null = null;
  let states = new Map<string, RequestState>();
  const listeners = new Set<() => void>();
  const keyOf = (dreamId: string, tradition: TraditionId) => `${dreamId}:${tradition}`;

  async function run(dreamId: string, tradition: TraditionId) {
    const key = keyOf(dreamId, tradition);
    const mine = states;
    /** Results that arrive after an account change are dropped. */
    const set = (state: RequestState) => {
      if (mine !== states) return;
      if (state.status === 'idle') states.delete(key);
      else states.set(key, state);
      listeners.forEach((listener) => listener());
    };

    set({ status: 'running', startedAt: now() });
    try {
      await authorize();
    } catch (error) {
      const refused = (error as { reason?: string }).reason === 'refused';
      set(refused ? IDLE : { status: 'failed', message: (error as Error).message });
      return;
    }
    if (mine !== states) return;
    try {
      set({ status: 'done', analysis: await generate(dreamId, tradition), seen: false });
    } catch (error) {
      const { message, code } = error as Error & { code?: unknown };
      console.warn('interpretation request', message);
      // The connection may have dropped after the server had finished.
      const saved = await loadSaved(dreamId, tradition).catch(() => null);
      set(
        saved
          ? { status: 'done', analysis: saved, seen: false }
          : { status: 'failed', message: REFUSAL_CODES.includes(code) ? message : FAILED_TEXT },
      );
    }
  }

  const get = (dreamId: string, tradition: TraditionId): RequestState =>
    states.get(keyOf(dreamId, tradition)) ?? IDLE;

  return {
    get,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setAccount(next: string | null) {
      if (next === account) return;
      account = next;
      states = new Map();
      listeners.forEach((listener) => listener());
    },
    /** Does nothing if this one is running, finished or failed: failures wait for `retry`. */
    start(dream: RequestDream, tradition: TraditionId) {
      if (canInterpret(dream) && get(dream.id, tradition).status === 'idle') {
        void run(dream.id, tradition);
      }
    },
    retry(dream: RequestDream, tradition: TraditionId) {
      if (canInterpret(dream) && get(dream.id, tradition).status === 'failed') {
        void run(dream.id, tradition);
      }
    },
    markSeen(dreamId: string, tradition: TraditionId) {
      const state = get(dreamId, tradition);
      if (state.status !== 'done' || state.seen) return;
      states.set(keyOf(dreamId, tradition), { ...state, seen: true });
      listeners.forEach((listener) => listener());
    },
  };
}
