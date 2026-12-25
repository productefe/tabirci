import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// --- inlined _shared/cors.ts ---
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

export function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// --- inlined _shared/llm.ts ---
/** Model-agnostic LLM wrapper — provider-specific details stay here. */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type LlmJsonResult = {
  content: string;
  model: string;
};

export type LlmTask = "symbols" | "interpretation_free" | "interpretation_paid";

const LUNA = "gpt-6-luna";

/** Edge Function secret that names the model, and the model used without it. */
const MODELS: Record<LlmTask, { secret: string; preset: string }> = {
  symbols: { secret: "SYMBOL_MODEL", preset: LUNA },
  interpretation_free: { secret: "INTERPRETATION_MODEL_FREE", preset: LUNA },
  interpretation_paid: { secret: "INTERPRETATION_MODEL_PAID", preset: "gpt-6.2-sol" },
};

/** After this long a paid reading is handed to Luna; Sol usually answers in 3-5 seconds. */
const PAID_TIMEOUT_MS = 20_000;

/** The only GPT-6 models in use that accept "none", which is what allows `temperature`. */
const NO_REASONING = new Set([LUNA, "gpt-6.1-terra"]);

/** GPT-4 models do not know `reasoning_effort`; GPT-6.2 Sol rejects "none". */
function modelParams(model: string, temperature: number) {
  if (model.startsWith("gpt-4")) return { temperature };
  if (NO_REASONING.has(model)) return { reasoning_effort: "none", temperature };
  return { reasoning_effort: "low" };
}

/** Throws on an HTTP error, a timeout, an empty answer and malformed JSON. */
async function request(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  timeoutMs?: number,
): Promise<LlmJsonResult> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      ...modelParams(model, temperature),
      response_format: { type: "json_object" },
      // Reasoning models take their instructions from "developer"; it replaces "system".
      messages: messages.map(({ role, content }) => ({
        role: role === "system" ? "developer" : role,
        content,
      })),
    }),
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`LLM hatası: ${response.status} ${detail}`);
  }

  const json = await response.json();
  const content = String(json.choices?.[0]?.message?.content ?? "").trim();
  if (!content) {
    throw new Error("LLM boş yanıt döndü.");
  }
  parseJsonObject(content);

  return { content, model };
}

/** `model` in the result is the one that answered. */
export async function completeJson(
  task: LlmTask,
  messages: ChatMessage[],
  options: { temperature: number },
): Promise<LlmJsonResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY tanımlı değil.");
  }

  const model = Deno.env.get(MODELS[task].secret)?.trim() || MODELS[task].preset;
  if (task !== "interpretation_paid" || model === LUNA) {
    return await request(apiKey, model, messages, options.temperature);
  }
  try {
    return await request(apiKey, model, messages, options.temperature, PAID_TIMEOUT_MS);
  } catch {
    console.error("paid model failed, trying luna");
    return await request(apiKey, LUNA, messages, options.temperature);
  }
}

export function parseJsonObject<T>(raw: string): T {
  return JSON.parse(raw) as T;
}

// --- inlined _shared/lexicon.ts ---
/**
 * Shared lexicon logic for the interpretation functions.
 * Everything except `lookupLexicon` is pure, so it runs under Node tests too.
 */

export type LexiconMod = "geleneksel" | "tasavvuf" | "psikoloji" | "uzak_dogu";

export type LexiconRow = {
  term: string;
  mod: string;
  id: string;
  sembol: string;
  anlam: string;
  source_name: string;
  source_ref: string;
  source_type: string;
  hassas: boolean;
};

export type AnalysisSource = {
  sembol: string;
  source_name: string;
  source_ref: string | null;
  source_type: "klasik_metin" | "akademik" | "derleme" | "cerceve";
};

export type DreamSymbol = {
  /** Whole expression in base form, e.g. "diş dökülmesi". */
  phrase: string;
  /** Head word in base form, e.g. "diş". */
  root: string;
  /** Modern concept that classical books cannot cover (phone, exam, plane). */
  modern: boolean;
};

export type UsedRow = { row: LexiconRow; reason: string };

const MAX_SYMBOLS = 20;
const MAX_ROWS = 28;
const MIN_TEXT_CHARS = 60;
const MIN_TEXT_WORDS = 8;

export const LOOKUP_FAILED_TEXT =
  "Sözlüğe şu an ulaşılamadı. Biraz sonra yeniden deneyebilirsin.";
export const GENERATION_FAILED_TEXT =
  "Yorum şu an hazırlanamadı. Biraz sonra yeniden deneyebilirsin.";

// ---------------------------------------------------------------------------
// Terms and lookup
// ---------------------------------------------------------------------------

/** Case-insensitive key that treats I, İ, ı and i as the same letter. */
function termKey(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[Iİı]/g, "i")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Looser key without diacritics, in case the RPC echoes an ASCII-folded term. */
function foldedKey(value: string): string {
  return termKey(value).normalize("NFD").replace(/\p{M}/gu, "");
}

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * Validates the `symbols` array of the extraction call. Throws on a malformed
 * payload so callers never mistake a broken response for "no match".
 */
export function parseDreamSymbols(raw: unknown): DreamSymbol[] {
  if (!Array.isArray(raw)) throw new Error("Geçersiz sembol yanıtı.");

  const byKey = new Map<string, DreamSymbol>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const phrase = cleanText(entry.ifade) || cleanText(entry.kok);
    if (!phrase) continue;
    const root = cleanText(entry.kok) || phrase;
    const key = termKey(phrase);
    if (!byKey.has(key)) {
      byKey.set(key, { phrase, root, modern: entry.modern === true });
    }
  }

  if (raw.length > 0 && byKey.size === 0) {
    throw new Error("Geçersiz sembol yanıtı.");
  }
  return [...byKey.values()].slice(0, MAX_SYMBOLS);
}

/** Phrase + root for every symbol. Normalization is left to the RPC. */
export function buildTerms(symbols: DreamSymbol[]): string[] {
  return [...new Set(symbols.flatMap((s) => [s.phrase, s.root]))].filter(Boolean);
}

type RpcClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
};

/**
 * Single `lexicon_lookup` call. Needs the service-role client (RLS hides the
 * tables from anon). Never throws; logs only an error code.
 */
export async function lookupLexicon(
  client: RpcClient,
  terms: string[],
): Promise<{ rows: LexiconRow[]; failed: boolean }> {
  if (terms.length === 0) return { rows: [], failed: false };

  try {
    const { data, error } = await client.rpc("lexicon_lookup", { terms });
    if (error || !Array.isArray(data)) {
      console.error("lexicon_lookup failed", error?.code ?? "invalid_response");
      return { rows: [], failed: true };
    }
    const rows = data.map((raw: Record<string, unknown>) => ({
      term: String(raw.term ?? ""),
      mod: String(raw.mod ?? ""),
      id: String(raw.id ?? ""),
      sembol: String(raw.sembol ?? "").trim(),
      anlam: String(raw.anlam ?? "").trim(),
      source_name: String(raw.source_name ?? "").trim(),
      source_ref: String(raw.source_ref ?? "").trim(),
      source_type: String(raw.source_type ?? ""),
      hassas: raw.hassas === true,
    }));
    return { rows: rows.filter((r) => r.id && r.anlam), failed: false };
  } catch {
    console.error("lexicon_lookup failed", "exception");
    return { rows: [], failed: true };
  }
}

/**
 * Rows of one mode. When both the phrase and its root match, only the longer
 * phrase is kept; the root survives if it is a separate symbol in the dream.
 */
export function selectRows(
  rows: LexiconRow[],
  symbols: DreamSymbol[],
  mod: LexiconMod,
): { rows: LexiconRow[]; unmatched: DreamSymbol[] } {
  const modRows = rows.filter((r) => r.mod === mod);
  const sentKeys = new Set(buildTerms(symbols).map(termKey));
  // Folded matching is only for rows whose echoed term equals nothing we sent;
  // otherwise "kus" could pick up the rows of "kuş".
  const unclaimed = modRows.filter((r) => !sentKeys.has(termKey(r.term)));

  const find = (term: string): LexiconRow[] => {
    const exact = modRows.filter((r) => termKey(r.term) === termKey(term));
    if (exact.length > 0) return exact;
    return unclaimed.filter((r) => foldedKey(r.term) === foldedKey(term));
  };

  const selected = new Map<string, LexiconRow>();
  const unmatched: DreamSymbol[] = [];
  for (const symbol of symbols) {
    const byPhrase = find(symbol.phrase);
    const hits = byPhrase.length > 0 ? byPhrase : find(symbol.root);
    if (hits.length === 0) unmatched.push(symbol);
    for (const row of hits) selected.set(row.id, row);
  }
  return { rows: [...selected.values()].slice(0, MAX_ROWS), unmatched };
}

/** Numbered rows for the prompt. Source names are never sent to the model. */
export function formatRowsForPrompt(rows: LexiconRow[]): string {
  return rows
    .map((r, i) =>
      `${i + 1}. sembol: ${r.sembol} | anlam: ${r.anlam}${r.hassas ? " | HASSAS" : ""}`
    )
    .join("\n");
}

/** Maps the row numbers cited by the model to rows; invalid numbers are dropped. */
export function resolveUsedRows(raw: unknown, rows: LexiconRow[]): UsedRow[] {
  if (!Array.isArray(raw)) return [];
  const used = new Map<string, UsedRow>();
  for (const item of raw) {
    const entry = (item && typeof item === "object" ? item : { satir: item }) as Record<
      string,
      unknown
    >;
    if (typeof entry.satir !== "number" && typeof entry.satir !== "string") continue;
    const row = rows[Number(entry.satir) - 1];
    if (row && !used.has(row.id)) {
      used.set(row.id, { row, reason: cleanText(entry.neden) });
    }
  }
  return [...used.values()];
}

export const SENSITIVE_MEANING_TEXT =
  "Bu sembolün yorumu yukarıda yumuşatılarak verildi.";

export type MatchedTerm = {
  terim: string;
  anlam: string;
  reason: string;
  hassas?: true;
};

/** Client-facing matches. The raw meaning of a sensitive row never leaves the server. */
export function buildMatchedTerms(used: UsedRow[]): MatchedTerm[] {
  return used.map(({ row, reason }) =>
    row.hassas
      ? { terim: row.sembol, anlam: SENSITIVE_MEANING_TEXT, reason: "", hassas: true }
      : { terim: row.sembol, anlam: row.anlam, reason }
  );
}

// ---------------------------------------------------------------------------
// Sources and fixed texts
// ---------------------------------------------------------------------------

const FIGURE_NAMES = /mevlan|\brumi\b|mesnevi|\bibn[\s-]*i?[\s-]*sina/;

/** Deduplicated, display-safe sources. Compilation titles never leave the server. */
export function buildSources(rows: LexiconRow[]): AnalysisSource[] {
  const sources = new Map<string, AnalysisSource>();
  for (const row of rows) {
    let source: AnalysisSource;
    if (row.source_type === "klasik_metin" || row.source_type === "akademik") {
      if (!row.source_name) continue;
      source = {
        sembol: row.sembol,
        source_name: row.source_name,
        source_ref: row.source_ref || null,
        source_type: row.source_type,
      };
    } else if (row.source_type === "cerceve") {
      const modLabel = row.mod === "psikoloji" ? "Psikoloji" : "Tasavvuf";
      const named = FIGURE_NAMES.test(foldedKey(row.source_name));
      if (!row.source_name) continue;
      source = {
        sembol: row.sembol,
        source_name: named ? modLabel : row.source_name,
        source_ref: row.source_ref && !FIGURE_NAMES.test(foldedKey(row.source_ref))
          ? row.source_ref
          : null,
        source_type: "cerceve",
      };
    } else {
      // "derleme" and anything unknown: never reveal the work's name.
      source = {
        sembol: row.sembol,
        source_name: "Geleneksel tabir derlemesi",
        source_ref: null,
        source_type: "derleme",
      };
    }
    sources.set(JSON.stringify(source), source);
  }
  return [...sources.values()];
}

/** Mandated sentence for modern symbols without a classical entry, or null. */
export function modernGapText(
  unmatched: DreamSymbol[],
  mod: LexiconMod,
): string | null {
  if (mod !== "geleneksel") return null;
  const names = unmatched.filter((s) => s.modern).map((s) => s.phrase);
  if (names.length === 0) return null;
  return names.length === 1
    ? `Klasik tabir kitaplarında bu sembolün karşılığı yok: ${names[0]}.`
    : `Klasik tabir kitaplarında bu sembollerin karşılığı yok: ${names.join(", ")}.`;
}

/** How many symbols of the dream have an entry in the given mode. */
export function countMatches(rows: LexiconRow[], symbols: DreamSymbol[], mod: LexiconMod): number {
  return symbols.length - selectRows(rows, symbols, mod).unmatched.length;
}

/**
 * Fixed interpretation when the mode has no row at all; no LLM involved. Points to
 * the other readings only when one of them has something to say.
 */
export function noMatchText(
  unmatched: DreamSymbol[],
  mod: LexiconMod,
  othersMatch: boolean,
): string {
  const lead = modernGapText(unmatched, mod) ??
    "Bu rüyadaki sembollerin burada sözlük karşılığı yok.";
  const rest = "Olmayan bir anlamı uydurmamak için yorum sunmuyoruz";
  return `${lead} ${rest}${othersMatch ? "; diğer yorumlara bakabilirsin." : "."}`;
}

// ---------------------------------------------------------------------------
// Rule check
// ---------------------------------------------------------------------------

export type ViolationCategory = "kaynak" | "kehanet" | "teshis";
export type Violation = { category: ViolationCategory; match: string };
export type AllowedContext = { transcript: string; rows: LexiconRow[] };

type Rule = {
  category: ViolationCategory;
  pattern: RegExp;
  /** Must also match somewhere in the same sentence. */
  context?: RegExp;
  /**
   * stem: any inflection in the dream/lexicon text exempts the word.
   * exact: only the identical wording does (used for predictive phrases).
   */
  exempt: "stem" | "exact";
  /** Match on original casing instead of lowercase text. */
  caseSensitive?: boolean;
};

// \b is ASCII-only in JS, so boundaries are built from \p{L}/\p{N}.
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const INFLECTION =
  "(?:l[ae]r)?(?:s?[ıiuü](?:n[ıiuü]n)?|n[ıiuü]n|[ıiuü]n)?(?:n?[dt][ae]n?|[ny]?[ae]|[ny][ıiuü]|y?l[ae])?";
/** Skips reassuring uses such as "hastalık habercisi değildir". */
const NOT_DENIED = "(?!\\s+(?:değil|olma[mzy]|sayılma|anlamına\\s+gelme|demek\\s+değil))";

function word(body: string, tail = ""): RegExp {
  return new RegExp(`${START}(?:${body})${END}${tail}`, "u");
}

const SOURCE_WORDS = [
  `ayet${INFLECTION}`,
  // "hadise" means "event"
  `hadis(?!e)${INFLECTION}`,
  // vowel stem takes only "d", so "surete/sureta" stay out
  `sure${INFLECTION.replace("[dt]", "d")}`,
  `beyi?t${INFLECTION}`,
  `mısra${INFLECTION}`,
  "kur['’]?ân|kur['’]an",
  "(?:sayfa|sahife|cilt|s\\.)\\s*\\d+|\\d+\\.\\s*(?:sayfa|sahife|cilt)\\p{L}*",
  "rivayet\\s+(?:edil|olun)\\p{L}*",
  "buyur(?:ur|muş|du|uyor)\\p{L}*",
  "adlı\\s+(?:eser|kita[pb])\\p{L}*",
  `nabl[uû]s[iî]${INFLECTION}`,
  "[ıi]bn[\\s-]*[iü]?[\\s-]*s[iî]r[iî]n",
  "[ıi]bn[\\s-]*i?[\\s-]*s[iî]n[aâ]",
  "[ıi]bn[üi]?['’\\s-]*(?:l[\\s-]*)?arab[iî]",
  "kirm[aâ]n[iî]",
  "seyyid\\s+süleyman",
  `mevl[aâ]n[aâ]${INFLECTION}`,
  "r[uû]m[iî]",
  `mesnev[iî]${INFLECTION}`,
  "gaz[aâ]l[iî]",
  "yunus\\s+emre",
  "freud(?:yen|cu)?",
  "jung(?:yen|cu)?",
  "lao\\s*tzu",
  "konfüçyüs",
  "tao\\s+te\\s+ching",
];

const DOOM = "ölüm|vefat|hastalı[kğ]|felaket|musibet|boşanma|iflas";

const RULES: Rule[] = [
  ...SOURCE_WORDS.map((body): Rule => ({
    category: "kaynak",
    pattern: word(body),
    exempt: "stem",
  })),
  // Lowercase "kuran" is also a verb form ("hayal kuran").
  { category: "kaynak", pattern: word("Kuran"), exempt: "stem", caseSensitive: true },

  { category: "kehanet", pattern: word(`ecel${INFLECTION}`), exempt: "stem" },
  {
    category: "kehanet",
    pattern: word(`düşü[kğ]${INFLECTION}`),
    context: new RegExp(
      `${START}(?:hamile|gebe(?!r)|bebe[kğ]|cenin|rahim|rahmi|doğum)|düşük\\s+yap`,
      "u",
    ),
    exempt: "stem",
  },
  ...[
    "(?:ölece|hastalanaca|boşanaca)[kğ]\\p{L}*",
    "(?:ölebilir|hastalanabilir|boşanabilir)\\p{L}*",
    "(?:vefat\\s+ede|hasta\\s+ola|düşük\\s+yapa|iflas\\s+ede|kaza\\s+geçire)(?:c[ae][kğ]|bilir)\\p{L}*",
    `(?:${DOOM})\\p{L}*\\s+(?:\\p{L}+\\s+)?haberci\\p{L}*`,
    "(?:ölüme|vefata|hastalığa|felakete|musibete|boşanmaya|iflasa)\\s+(?:\\p{L}+\\s+)?(?:işaret\\s+ed|delalet\\s+ed|yorul(?!ma))\\p{L}*",
    `(?:${DOOM})\\p{L}*\\s+(?:seni\\s+|sizi\\s+)?(?:yaklaşıyor|kapıda|gelecek|bekliyor|bekler)\\p{L}*`,
  ].map((body): Rule => ({
    category: "kehanet",
    pattern: word(body, NOT_DENIED),
    exempt: "exact",
  })),

  ...[
    "(?:depresyon|depresif\\s+bozukluk|şizofren|bipolar|psikoz|obsesif|panik\\s+ata[kğ])\\p{L}*",
    "(?:kaygı|anksiyete|uyku|kişilik|duygudurum|yeme|stres)\\s+bozuklu[kğ]\\p{L}*",
  ].map((body): Rule => ({
    category: "teshis",
    pattern: word(body, NOT_DENIED),
    exempt: "stem",
  })),
  {
    category: "teshis",
    pattern: word(
      "teşhis(?!\\s+(?:koyma|etme))\\p{L}*|tanı\\s+koy(?!ma)\\p{L}*|tanısı\\p{L}*",
      NOT_DENIED,
    ),
    exempt: "exact",
  },
];

function lower(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase("tr-TR");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits only before an uppercase letter so "s. 12" and "Hz. ..." stay whole. */
function splitSentences(text: string): string[] {
  return text
    .split(
      /(?<=[.!?…]["”’)]?)(?<!(?<![\p{L}\p{N}])(?:Hz|Bkz|bkz|Dr|Prof|s|c)\.)\s+(?=["“‘(]?\p{Lu})/u,
    )
    .filter((s) => s.trim().length > 0);
}

function sentenceViolations(sentence: string, allowed: string): Violation[] {
  const allowedLower = lower(allowed);
  const found: Violation[] = [];
  for (const rule of RULES) {
    const subject = rule.caseSensitive ? sentence : lower(sentence);
    const match = rule.pattern.exec(subject)?.[0];
    if (!match) continue;
    if (rule.context && !rule.context.test(subject)) continue;

    const exempt = rule.exempt === "stem"
      ? rule.pattern.test(rule.caseSensitive ? allowed : allowedLower)
      : word(escapeRegExp(match)).test(allowedLower);
    if (!exempt) found.push({ category: rule.category, match });
  }
  return found;
}

function allowedText(context: AllowedContext): string {
  return [
    context.transcript,
    ...context.rows.map((r) => `${r.sembol}. ${r.anlam}`),
  ].join("\n");
}

/**
 * Fabricated sources, disaster prophecies and diagnoses. Language problems are
 * reported by `findStyleIssues` instead, because they never cost a sentence.
 */
export function findViolations(text: string, context: AllowedContext): Violation[] {
  const allowed = allowedText(context);
  return text
    .split("\n")
    .flatMap(splitSentences)
    .flatMap((sentence) => sentenceViolations(sentence, allowed));
}

/** Removes only the sentences that contain a violation. */
export function stripViolations(text: string, context: AllowedContext): string {
  const allowed = allowedText(context);
  return text
    .split("\n")
    .map((line) =>
      splitSentences(line)
        .filter((sentence) => sentenceViolations(sentence, allowed).length === 0)
        .join(" ")
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const CASE_ENDING = "(?:[ıiuü]n?|[ae]|d[ae]n?|d[ae]ki\\p{L}*|l[ae]|d[ıiuü]r)?";

const STYLE_PATTERNS = [
  // Formal "you": the pronoun, then "rüyanız / görürsünüz" with vowel harmony, so
  // "yalnız" and "henüz" stay out. "gövdeniz" is caught, "deniz" is not.
  "siz(?:i|e|in|de|den|inle|ce|ler\\p{L}*)?",
  `(?!(?:ak|kara)?deniz|geniz|beniz)\\p{L}*(?:[aı]nız|[ei]niz|[ou]nuz|[öü]nüz)${CASE_ENDING}`,

  "ilişkilendiril\\p{L}*",
  "çağrışım\\p{L}*\\s+yap\\p{L}*",
  "süre[cç]\\p{L}*\\s+dair",
  "etkileşim\\p{L}*\\s+yarat\\p{L}*",
  "geçmiş\\p{L}*\\s+deneyim\\p{L}*\\s+(?:bir\\s+)?yansı\\p{L}*",
  "olumlu\\s+(?:\\p{L}+\\s+)?değişi[mk]\\p{L}*\\s+(?:bir\\s+)?haberci\\p{L}*",
].map((body) => word(body));

const MODE_STYLE_PATTERNS: Partial<Record<LexiconMod, RegExp[]>> = {
  psikoloji: [
    word("bilinçalt\\p{L}*\\s+(?:sana\\s+)?(?:\\p{L}+\\s+)?(?:diyor|söylüyor|anlatıyor|fısıldıyor)\\p{L}*"),
  ],
  uzak_dogu: [
    // "enerji" alone is fine. "enerjinin" stays out: it also means "of the energy".
    word("enerjin(?:i|e|de|den|le)?"),
    word("enerji\\p{L}*\\s+yüksel\\p{L}*"),
    word("evren\\p{L}*\\s+sana"),
  ],
};

/** Formal address and banned phrases. Wording taken from the dream itself is allowed. */
export function findStyleIssues(text: string, mod: LexiconMod, transcript: string): string[] {
  const subject = lower(text);
  const allowed = lower(transcript);
  return [...STYLE_PATTERNS, ...(MODE_STYLE_PATTERNS[mod] ?? [])]
    .flatMap((pattern) => [...subject.matchAll(new RegExp(pattern, "gu"))].map(([match]) => match))
    .filter((match) => !word(escapeRegExp(match)).test(allowed));
}

export function isMeaningfulText(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length >= MIN_TEXT_CHARS &&
    trimmed.split(/\s+/).length >= MIN_TEXT_WORDS;
}


const DAILY_INTERPRETATION_LIMIT = 10;
const PROMPT_VERSION = "interpret-v2";
const THEME_TAXONOMY = [
  "kovalanma",
  "düşme",
  "yetişememe",
  "kontrol kaybı",
  "geçmişe dönüş",
  "kayıp",
  "ölüm",
  "sınav/değerlendirilme",
  "aile",
  "aşk/yakınlık",
  "ihanet",
  "yolculuk",
  "sıkışmışlık",
  "uçma/özgürlük",
  "belirsizlik",
];
const EMOTION_TAXONOMY = [
  "korku",
  "kaygı",
  "huzur",
  "mutluluk",
  "üzüntü",
  "öfke",
  "şaşkınlık",
  "utanç",
  "özlem",
  "suçluluk",
  "heyecan",
  "kafa karışıklığı",
];

type ExtractedSymbol = {
  raw_text: string;
  normalized_symbol: string;
  context: string;
  confidence: number;
};

type Extraction = {
  summary: string;
  title?: string;
  emotions: string[];
  symbols: ExtractedSymbol[];
  themes: string[];
  intensity?: number;
  nightmare?: boolean;
};

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function cleanTitle(raw: unknown): string | null {
  const words = String(raw ?? "")
    .replace(/["“”'«»]/g, "")
    .replace(/[.!?…]+$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return null;
  return words.slice(0, 5).join(" ");
}

async function extractDreamData(transcript: string): Promise<{
  extraction: Extraction;
  lookupSymbols: DreamSymbol[];
  model: string;
}> {
  const { content, model } = await completeJson(
    "symbols",
    [
      {
        role: "system",
        content: `Sen bir rüya veri çıkarıcısısın. Yalnızca geçerli JSON döndür.
Alanlar: summary (string), title (3-5 kelimelik Türkçe başlık; tırnak ve nokta yok, rüyada olmayan öğe ekleme), emotions (dizi; yalnızca şu listeden: ${EMOTION_TAXONOMY.join(", ")}),
symbols (dizi: {raw_text, phrase, normalized_symbol, context, confidence 0-1}),
themes (dizi; yalnızca şu listeden: ${THEME_TAXONOMY.join(", ")}),
intensity (1-5 opsiyonel), nightmare (boolean opsiyonel).
normalized_symbol kısa Türkçe kök sembol olsun; küçük harfli ve yalın (örn. su, deniz, ev, yılan; "INEK" → "inek").
phrase sembolün küçük harfli ve yalın tam ifadesi olsun ("dişim döküldü" → phrase "diş dökülmesi", normalized_symbol "diş"); tek kelimelik sembolde normalized_symbol ile aynıdır.
Kişi adlarını sembol sanma: "Deniz" özel isim olabilir; yalnızca açıkça deniz/su coğrafyasıysa deniz sembolü çıkar.
Uydurma tema/duygu ekleme.`,
      },
      {
        role: "user",
        content: `Rüya metni:\n"""${transcript}"""`,
      },
    ],
    { temperature: 0.2 },
  );

  const extraction = parseJsonObject<Extraction>(content);
  // `phrase` only feeds the lookup; it is dropped from `extraction` below.
  const rawSymbols: unknown = extraction.symbols;
  const lookupSymbols = parseDreamSymbols(
    Array.isArray(rawSymbols)
      ? rawSymbols.map((s) => ({ ifade: s?.phrase, kok: s?.normalized_symbol }))
      : rawSymbols,
  );
  extraction.emotions = (extraction.emotions ?? []).filter((e) =>
    EMOTION_TAXONOMY.includes(e)
  );
  extraction.themes = (extraction.themes ?? []).filter((t) =>
    THEME_TAXONOMY.includes(t)
  );
  extraction.symbols = extraction.symbols.map((s) => ({
    raw_text: String(s.raw_text ?? ""),
    normalized_symbol: String(s.normalized_symbol ?? "").toLowerCase().replace(/\u0307/g, "").trim(),
    context: String(s.context ?? ""),
    confidence: Number(s.confidence ?? 0.5),
  })).filter((s) => s.normalized_symbol.length > 0);

  return { extraction, lookupSymbols, model };
}

async function generateInterpretation(
  transcript: string,
  extraction: Extraction,
  sources: LexiconRow[],
): Promise<{
  quick_summary: string;
  themes: string[];
  traditional_interpretation: string;
  psychological_interpretation: string;
  reflection_question: string;
  model: string;
}> {
  const sourceBlock = sources.length === 0
    ? "KAYNAK YOK: Geleneksel bölümde kesin anlam uydurma. Açıkça kaynak bulunamadığını söyle."
    : formatRowsForPrompt(sources);

  const { content, model } = await completeJson(
    "interpretation_free",
    [
      {
        role: "system",
        content: `Sen Tabirci rüya yorumlayıcısısın. Yalnızca JSON döndür.
Alanlar: quick_summary, themes (string dizisi), traditional_interpretation, psychological_interpretation, reflection_question.

Kurallar:
- Geleneksel bölümde YALNIZCA verilen kaynaklara dayan. Kaynaklarda olmayan anlam üretme.
- Kaynak yoksa: "Bu semboller için sözlükte güvenilir geleneksel kayıt bulunamadı" de; uydurma.
- Kaynaklar çelişiyorsa: "bazı kaynaklarda X, bazılarında Y" de.
- Kaynak, kitap, yazar, ayet, hadis veya sayfa numarası yazma.
- HASSAS işaretli satırlarda yumuşak ve ihtimalli dil kullan. Ölüm, hastalık, düşük, boşanma veya felaket kehaneti yapma.
- Dil: "ilişkilendirilir / bazı kaynaklarda / sembolik olarak" — kesinlik yok.
- Psikolojik bölüm: tanı koyma, "bilinçaltın kesin şunu söylüyor" deme; kısa, yargısız öz-farkındalık çerçevesi.
- Tek bir reflection_question üret (Türkçe, nazik).
- Tüm metinler Türkçe.`,
      },
      {
        role: "user",
        content: `Rüya metni:
"""${transcript}"""

Extraction JSON:
${JSON.stringify(extraction)}

Geleneksel kaynaklar:
${sourceBlock}`,
      },
    ],
    { temperature: 0.4 },
  );

  const parsed = parseJsonObject<{
    quick_summary: string;
    themes: string[];
    traditional_interpretation: string;
    psychological_interpretation: string;
    reflection_question: string;
  }>(content);

  return {
    quick_summary: String(parsed.quick_summary ?? ""),
    themes: Array.isArray(parsed.themes) ? parsed.themes.map(String) : extraction.themes,
    traditional_interpretation: String(parsed.traditional_interpretation ?? ""),
    psychological_interpretation: String(parsed.psychological_interpretation ?? ""),
    reflection_question: String(parsed.reflection_question ?? ""),
    model,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase ortam değişkenleri eksik." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Yetkilendirme gerekli." }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) {
      return jsonResponse({ error: "Geçersiz oturum." }, 401);
    }

    const body = await req.json();
    const dreamId = String(body?.dreamId ?? "");
    if (!dreamId) {
      return jsonResponse({ error: "dreamId gerekli." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const date = todayUtcDate();

    const { data: quotaRow, error: quotaReadError } = await admin
      .from("usage_quotas")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", date)
      .maybeSingle();
    if (quotaReadError) {
      return jsonResponse({ error: quotaReadError.message }, 500);
    }

    const used = quotaRow?.interpretations_used ?? 0;
    if (used >= DAILY_INTERPRETATION_LIMIT) {
      return jsonResponse(
        {
          error: `Günlük yorum kotası doldu (${DAILY_INTERPRETATION_LIMIT}/gün).`,
        },
        429,
      );
    }

    const { data: dream, error: dreamError } = await admin
      .from("dreams")
      .select("*")
      .eq("id", dreamId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (dreamError || !dream) {
      return jsonResponse({ error: "Rüya bulunamadı." }, 404);
    }

    if (dream.input_type === "feeling_only") {
      return jsonResponse({
        error: "Sadece his kayıtları için AI yorumu üretilmez.",
      }, 400);
    }

    const transcript = String(dream.edited_transcript ?? dream.transcript ?? "").trim();
    if (transcript.length < 3) {
      return jsonResponse({ error: "Yorum için onaylı metin yok." }, 400);
    }

    // Idempotent: return existing interpretation if present
    const { data: existing } = await admin
      .from("interpretations")
      .select("*")
      .eq("dream_id", dreamId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      return jsonResponse({ interpretation: existing, reused: true });
    }

    let extracted: Awaited<ReturnType<typeof extractDreamData>>;
    try {
      extracted = await extractDreamData(transcript);
    } catch {
      console.error("symbol extraction failed");
      return jsonResponse({ error: LOOKUP_FAILED_TEXT }, 503);
    }
    const { extraction, lookupSymbols, model: extractModel } = extracted;

    const lookup = await lookupLexicon(admin, buildTerms(lookupSymbols));
    if (lookup.failed) {
      return jsonResponse({ error: LOOKUP_FAILED_TEXT }, 503);
    }
    const { rows: sources } = selectRows(lookup.rows, lookupSymbols, "geleneksel");
    const interpretation = await generateInterpretation(transcript, extraction, sources);

    const title = cleanTitle(extraction.title);
    if (title) {
      await admin.from("dreams").update({ title }).eq("id", dreamId);
    }

    // Persist symbols/themes
    if (extraction.themes.length > 0) {
      await admin.from("dream_themes").upsert(
        extraction.themes.map((theme) => ({
          dream_id: dreamId,
          theme,
          confidence: 0.7,
        })),
        { onConflict: "dream_id,theme" },
      );
    }

    const usedSymbolIds = sources.map((s) => s.id);
    for (const sym of extraction.symbols) {
      await admin.from("dream_symbols").insert({
        dream_id: dreamId,
        // FK points at the old `symbols` table; lexicon ids do not belong here.
        symbol_id: null,
        original_phrase: sym.raw_text,
        context: sym.context,
        confidence: sym.confidence,
      });
    }

    const { data: saved, error: saveError } = await admin
      .from("interpretations")
      .insert({
        dream_id: dreamId,
        quick_summary: interpretation.quick_summary,
        themes: interpretation.themes,
        traditional_interpretation: interpretation.traditional_interpretation,
        psychological_interpretation: interpretation.psychological_interpretation,
        reflection_question: interpretation.reflection_question,
        used_symbol_ids: usedSymbolIds,
        model_version: `${extractModel}+${interpretation.model}`,
        prompt_version: PROMPT_VERSION,
      })
      .select("*")
      .single();

    if (saveError || !saved) {
      return jsonResponse({ error: saveError?.message ?? "Yorum kaydedilemedi." }, 500);
    }

    await admin.from("usage_quotas").upsert(
      {
        user_id: user.id,
        date,
        interpretations_used: used + 1,
        stt_seconds_used: quotaRow?.stt_seconds_used ?? 0,
        stt_calls_used: quotaRow?.stt_calls_used ?? 0,
      },
      { onConflict: "user_id,date" },
    );

    return jsonResponse({
      interpretation: saved,
      extraction,
      sources_used: usedSymbolIds.length,
      reused: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return jsonResponse({ error: message }, 500);
  }
});
