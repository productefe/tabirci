/** The two model calls behind a reading: symbol extraction and interpretation. */

import { completeJson, parseJsonObject } from "./_shared/llm.ts";
import {
  type AllowedContext,
  type DreamSymbol,
  findStyleIssues,
  findViolations,
  type LexiconMod,
  type LexiconRow,
  parseDreamSymbols,
  resolveUsedRows,
  stripViolations,
  type UsedRow,
} from "../_shared/lexicon.ts";
import {
  type DreamInput,
  EXTRACTION_PROMPT,
  systemPrompt,
  type Tradition,
  userPrompt,
} from "./prompts.ts";

/** Stored tradition ids stay as they are; the value is the lexicon_lookup `mod`. */
export const TRADITION_MODS: Record<Tradition, LexiconMod> = {
  turk_islam: "geleneksel",
  mevlana: "tasavvuf",
  ibn_sina: "psikoloji",
  uzak_dogu: "uzak_dogu",
};

export type Reading = {
  interpretation: string;
  match_rationale: string;
  used: UsedRow[];
  model: string;
};

/** Throws on LLM failure or malformed JSON; the caller must not treat that as "no match". */
export async function extractSymbols(transcript: string): Promise<DreamSymbol[]> {
  const { content } = await completeJson(
    "symbols",
    [
      { role: "system", content: EXTRACTION_PROMPT },
      { role: "user", content: `Rüya:\n"""${transcript}"""` },
    ],
    { temperature: 0.1 },
  );
  return parseDreamSymbols(parseJsonObject<{ symbols?: unknown }>(content)?.symbols);
}

async function generate(
  tradition: Tradition,
  dream: DreamInput,
  rows: LexiconRow[],
  unmatched: DreamSymbol[],
  correction: string | null,
): Promise<Reading> {
  const { content, model } = await completeJson(
    tradition === "turk_islam" ? "interpretation_free" : "interpretation_paid",
    [
      { role: "system", content: systemPrompt(tradition, dream.transcript) },
      { role: "user", content: userPrompt(dream, rows, unmatched, correction) },
    ],
    { temperature: 0.35 },
  );

  const parsed = parseJsonObject<Record<string, unknown>>(content);
  return {
    interpretation: String(parsed.interpretation ?? "").trim(),
    match_rationale: String(parsed.match_rationale ?? "").trim(),
    used: resolveUsedRows(parsed.used_rows, rows),
    model,
  };
}

/** What is wrong with a reading: `problems` for the model, `weight` to compare two attempts. */
function review(reading: Reading, tradition: Tradition, context: AllowedContext) {
  const problems: string[] = [];
  const quoted = (matches: string[]) => [...new Set(matches)].map((m) => `"${m}"`).join(", ");

  const violations = findViolations(reading.interpretation, context).map((v) => v.match);
  if (violations.length > 0) {
    problems.push(
      `Şu ifadeler kurallara aykırı: ${quoted(violations)}. Bunları ve benzerlerini kullanma.`,
    );
  }

  // The reasons are shown to the user too.
  const visible = [reading.interpretation, ...reading.used.map((u) => u.reason)].join("\n");
  const style = findStyleIssues(visible, TRADITION_MODS[tradition], context.transcript);
  if (style.length > 0) {
    problems.push(
      `Şu ifadeler dil kurallarına aykırı: ${
        quoted(style)
      }. Kişiye "sen" diye seslen ve yasak kalıplar yerine yalın bir cümle kur.`,
    );
  }

  const uncited = reading.used.length === 0;
  if (uncited) {
    problems.push(
      `used_rows içinde 1 ile ${context.rows.length} arasında geçerli satır numaraları ver.`,
    );
  }

  return {
    problems,
    weight: (uncited ? 1000 : 0) + violations.length * 100 + style.length,
  };
}

/**
 * One retry at most; the better attempt wins. Sentences are removed only for made-up
 * sources, prophecies and diagnoses, never for style.
 */
export async function interpretWithRules(
  tradition: Tradition,
  dream: DreamInput,
  rows: LexiconRow[],
  unmatched: DreamSymbol[],
): Promise<Reading> {
  const context: AllowedContext = { transcript: dream.transcript, rows };
  let reading = await generate(tradition, dream, rows, unmatched, null);

  const first = review(reading, tradition, context);
  if (first.problems.length > 0) {
    const second = await generate(tradition, dream, rows, unmatched, first.problems.join(" "))
      .catch(() => null);
    if (second && review(second, tradition, context).weight <= first.weight) reading = second;
  }

  return {
    ...reading,
    interpretation: stripViolations(reading.interpretation, context),
    match_rationale: stripViolations(reading.match_rationale, context),
    used: reading.used.map(({ row, reason }) => ({
      row,
      reason: stripViolations(reason, context),
    })),
  };
}
