/**
 * Runs the dreams of `compare-fixture.json` through the Edge Function's own prompts and
 * checks, twice per model. Touches no database. The key is read from the environment and
 * never printed or saved.
 *
 *   node --env-file=.env.compare scripts/compare-readings.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import {
  type DreamSymbol,
  isMeaningfulText,
  type LexiconRow,
  modernGapText,
  noMatchText,
  selectRows,
} from '../supabase/functions/_shared/lexicon.ts';
import type { Tradition } from '../supabase/functions/analyzeDreamTradition/prompts.ts';
import { interpretWithRules, TRADITION_MODS } from '../supabase/functions/analyzeDreamTradition/reading.ts';

type Fixture = { ruya: string; terms: string[]; rows: LexiconRow[] };
type Usage = {
  prompt_tokens: number;
  completion_tokens: number;
  prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
};
type Meter = { calls: number; ms: number; input: number; output: number; reasoning: number; usd: number };

/** USD per 1M tokens, from the OpenAI model pages on 25 December 2026. */
const PRICES = {
  'gpt-6-luna': { input: 0.1, cached: 0.01, write: 0.125, output: 0.5 },
  'gpt-6.2-sol': { input: 2, cached: 0.1, write: 2.5, output: 10 },
};
type Model = keyof typeof PRICES;

const RUNS = 2;

const TITLES: Record<Tradition, string> = {
  turk_islam: 'Geleneksel',
  mevlana: 'Tasavvufi',
  ibn_sina: 'Psikoloji',
  uzak_dogu: 'Uzak Doğu',
};
/** The fixture has plain terms, so the flag set by the extraction call is given here. */
const MODERN = new Set(['sınav']);

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY tanımlı değil.');
  process.exit(1);
}

let current: Model = 'gpt-6-luna';
let meter: Meter = emptyMeter();

function emptyMeter(): Meter {
  return { calls: 0, ms: 0, input: 0, output: 0, reasoning: 0, usd: 0 };
}

// The function code runs unchanged: its Deno env and its requests are watched from here.
Object.assign(globalThis, {
  Deno: {
    env: {
      get: (name: string) =>
        name.startsWith('INTERPRETATION_MODEL_') ? current : process.env[name],
    },
  },
});
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const started = performance.now();
  const response = await realFetch(url, init);
  const body = await response.text();
  meter.calls += 1;
  meter.ms += performance.now() - started;
  if (response.ok) {
    const usage = JSON.parse(body).usage as Usage;
    // Not always `current`: a failed Sol request is repeated with Luna.
    const price = PRICES[JSON.parse(String(init?.body)).model as Model];
    const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
    const written = usage.prompt_tokens_details?.cache_write_tokens ?? 0;
    meter.input += usage.prompt_tokens;
    meter.output += usage.completion_tokens;
    meter.reasoning += usage.completion_tokens_details?.reasoning_tokens ?? 0;
    meter.usd +=
      ((usage.prompt_tokens - cached - written) * price.input +
        cached * price.cached +
        written * price.write +
        usage.completion_tokens * price.output) /
      1e6;
  }
  return new Response(body, { status: response.status });
};

function toSymbols(terms: string[]): DreamSymbol[] {
  return terms.map((term) => ({
    phrase: term,
    root: terms.find((other) => other !== term && term.startsWith(other)) ?? term,
    modern: MODERN.has(term),
  }));
}

/** An error message may quote part of the key. */
function safeMessage(error: unknown): string {
  return String((error as Error).message).replace(/sk-\S+/g, 'sk-…').slice(0, 400);
}

/** One attempt, and a second one only after an error. The time spent on both is counted. */
async function measured<T>(work: () => Promise<T>): Promise<{ value: T | null; error: string; meter: Meter }> {
  meter = emptyMeter();
  let error = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return { value: await work(), error, meter };
    } catch (e) {
      error = safeMessage(e);
    }
  }
  return { value: null, error, meter };
}

const usd = (value: number) => `$${value.toFixed(6)}`;
const describe = (m: Meter) =>
  `Süre ${(m.ms / 1000).toFixed(1)} sn · ${m.calls} çağrı · ${m.input} girdi + ${m.output} çıktı token (${m.reasoning} akıl yürütme) · tahmini ${usd(m.usd)}`;

function counts(text: string): string {
  const words = text.split(/\s+/).filter(Boolean).length;
  const maybes = text.match(/\p{L}*[ae]bil(?:ir|eceğ|ecek)\p{L}*/gu)?.length ?? 0;
  return `${words} kelime · ${maybes} kez "-abilir/-ebilir"`;
}

async function readingLines(fixture: Fixture, tradition: Tradition, total: Meter): Promise<string[]> {
  const mod = TRADITION_MODS[tradition];
  const { rows, unmatched } = selectRows(fixture.rows, toSymbols(fixture.terms), mod);
  if (rows.length === 0) {
    const text = noMatchText(unmatched, mod, fixture.rows.length > 0);
    return ['Sabit metin, model çağrılmadı.', '', text];
  }

  const dream = { transcript: fixture.ruya, emotion: null, intensity: null };
  const result = await measured(() => interpretWithRules(tradition, dream, rows, unmatched));
  for (const key of ['calls', 'ms', 'input', 'output', 'reasoning', 'usd'] as const) total[key] += result.meter[key];
  if (!result.value) return [describe(result.meter), '', `HATA: ${result.error}`];

  const gap = modernGapText(unmatched, mod);
  const text = [result.value.interpretation, gap].filter(Boolean).join('\n\n');
  return [
    describe(result.meter),
    `${counts(result.value.interpretation)} · kullanılan: ${result.value.used.map((u) => u.row.sembol).join(', ') || '(yok)'}`,
    ...(result.value.model === current ? [] : [`Yanıtlayan model: ${result.value.model}`]),
    ...(result.error ? [`İlk denemede hata: ${result.error}`] : []),
    ...(isMeaningfulText(result.value.interpretation) ? [] : ['UYARI: metin kaydedilemeyecek kadar kısa.']),
    '',
    text,
  ];
}

const fixtures: Fixture[] = JSON.parse(
  readFileSync(new URL('./compare-fixture.json', import.meta.url), 'utf8'),
);
const lines = ['# Yorum karşılaştırması', '', `Tarih: ${new Date().toISOString()}`];

for (const model of Object.keys(PRICES) as Model[]) {
  current = model;
  const modelTotal = emptyMeter();
  lines.push('', `# ${model}`);
  for (const fixture of fixtures) {
    lines.push('', `## ${fixture.ruya}`);
    for (const tradition of Object.keys(TITLES) as Tradition[]) {
      lines.push('', `### ${TITLES[tradition]}`);
      for (let run = 1; run <= RUNS; run += 1) {
        console.error(`${model} · ${TITLES[tradition]} · ${run} · ${fixture.ruya}`);
        const before = modelTotal.calls;
        const reading = await readingLines(fixture, tradition, modelTotal);
        // A fixed text is the same every time.
        const fixed = modelTotal.calls === before;
        lines.push('', ...(fixed ? [] : [`#### ${run}. üretim`, '']), ...reading);
        if (fixed) break;
      }
    }
  }
  lines.push('', `${model} toplamı: ${describe(modelTotal)}`);
}

const folder = new URL('./out/', import.meta.url);
mkdirSync(folder, { recursive: true });
const file = new URL(`compare-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.md`, folder);
writeFileSync(file, `${lines.join('\n')}\n`);
console.log(file.pathname);
