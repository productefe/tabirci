import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "./_shared/cors.ts";
import {
  buildMatchedTerms,
  buildSources,
  buildTerms,
  countMatches,
  type DreamSymbol,
  GENERATION_FAILED_TEXT,
  isMeaningfulText,
  LOOKUP_FAILED_TEXT,
  lookupLexicon,
  modernGapText,
  noMatchText,
  selectRows,
  type UsedRow,
} from "../_shared/lexicon.ts";
import { CONSENT_REQUIRED, hasAiConsent } from "../_shared/consent.ts";
import type { DreamInput, Tradition } from "./prompts.ts";
import { claimReading, DAILY_LIMIT_REACHED, dailyLimits, settleReading } from "./quota.ts";
import { extractSymbols, interpretWithRules, TRADITION_MODS } from "./reading.ts";

const PROMPT_VERSION = "tradition-v3";

function isTradition(value: unknown): value is Tradition {
  return typeof value === "string" && Object.hasOwn(TRADITION_MODS, value);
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

    // Scaffold only — must stay false until credits ship
    const CREDITS_ENABLED = Deno.env.get("CREDITS_ENABLED") === "true";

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
    const traditionRaw = body?.tradition;

    if (!dreamId || !isTradition(traditionRaw)) {
      return jsonResponse(
        { error: "dreamId ve geçerli tradition gerekli." },
        400,
      );
    }
    const tradition: Tradition = traditionRaw;

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: dream, error: dreamError } = await admin
      .from("dreams")
      .select(
        "id, user_id, input_type, transcript, edited_transcript, main_emotion, intensity",
      )
      .eq("id", dreamId)
      .maybeSingle();

    if (dreamError) {
      return jsonResponse({ error: dreamError.message }, 500);
    }
    if (!dream || dream.user_id !== user.id) {
      return jsonResponse({ error: "Rüya bulunamadı." }, 404);
    }
    if (dream.input_type === "feeling_only") {
      return jsonResponse(
        { error: "Sadece his kayıtları için gelenek analizi üretilmez." },
        400,
      );
    }

    const transcript = String(
      dream.edited_transcript ?? dream.transcript ?? "",
    ).trim();
    if (transcript.length < 3) {
      return jsonResponse({ error: "Rüya metni çok kısa." }, 400);
    }

    const findSaved = () =>
      admin
        .from("dream_tradition_analyses")
        .select("*")
        .eq("dream_id", dreamId)
        .eq("tradition", tradition)
        .maybeSingle();

    const { data: existing } = await findSaved();
    if (existing) {
      return jsonResponse({ analysis: existing, reused: true });
    }

    if (!hasAiConsent(user)) return jsonResponse(CONSENT_REQUIRED, 403);

    // Credits gated — never deduct while CREDITS_ENABLED is false
    if (CREDITS_ENABLED) {
      const { data: profile } = await admin
        .from("profiles")
        .select("credits_balance")
        .eq("id", user.id)
        .maybeSingle();
      const balance = profile?.credits_balance ?? 0;
      if (balance < 1) {
        return jsonResponse({ error: "Yetersiz kredi." }, 402);
      }
    }

    const claim = await claimReading(
      admin,
      { userId: user.id, dreamId, tradition },
      dailyLimits(Deno.env.get("DAILY_TRADITION_LIMIT")),
    );
    if (claim.status === "limit") return jsonResponse(DAILY_LIMIT_REACHED, 429);
    if (claim.status !== "claimed") {
      const { data: finished } = await findSaved();
      return finished
        ? jsonResponse({ analysis: finished, reused: true })
        : jsonResponse({ error: GENERATION_FAILED_TEXT }, 503);
    }

    let keep = false;
    try {
      let symbols: DreamSymbol[];
      try {
        symbols = await extractSymbols(transcript);
      } catch {
        console.error("symbol extraction failed");
        return jsonResponse({ error: LOOKUP_FAILED_TEXT }, 503);
      }

      const lookup = await lookupLexicon(admin, buildTerms(symbols));
      if (lookup.failed) {
        return jsonResponse({ error: LOOKUP_FAILED_TEXT }, 503);
      }

      const mod = TRADITION_MODS[tradition];
      const { rows, unmatched } = selectRows(lookup.rows, symbols, mod);

      // The lookup already covers every mode, so the others are counted without another call.
      const otherMatches: Partial<Record<Tradition, number>> = {};
      for (const other of Object.keys(TRADITION_MODS) as Tradition[]) {
        if (other === tradition) continue;
        otherMatches[other] = countMatches(lookup.rows, symbols, TRADITION_MODS[other]);
      }

      let interpretationText: string;
      let matchRationale: string;
      let used: UsedRow[] = [];
      let model: string | null = null;

      if (rows.length === 0) {
        interpretationText = noMatchText(
          unmatched,
          mod,
          Object.values(otherMatches).some((count) => count > 0),
        );
        matchRationale = "Rüyadaki sembollerin sözlükte karşılığı yok.";
      } else {
        try {
          const dreamInput: DreamInput = {
            transcript,
            emotion: dream.main_emotion,
            intensity: dream.intensity,
          };
          const reading = await interpretWithRules(tradition, dreamInput, rows, unmatched);
          interpretationText = reading.interpretation;
          matchRationale = reading.match_rationale;
          used = reading.used;
          model = reading.model;
        } catch {
          console.error("tradition interpretation failed");
          return jsonResponse({ error: GENERATION_FAILED_TEXT }, 503);
        }
        if (!isMeaningfulText(interpretationText)) {
          return jsonResponse({ error: GENERATION_FAILED_TEXT }, 503);
        }
        const gap = modernGapText(unmatched, mod);
        if (gap) interpretationText = `${interpretationText}\n\n${gap}`;
      }

      // Built from lexicon rows, never from model text.
      const usedRows = used.map((u) => u.row);
      const matched_terms = buildMatchedTerms(used);

      const { data: inserted, error: saveError } = await admin
        .from("dream_tradition_analyses")
        .upsert(
          {
            dream_id: dreamId,
            tradition,
            interpretation_text: interpretationText,
            match_rationale: matchRationale ||
              "Eşleştirme gerekçesi üretilmedi.",
            matched_terms,
            sources: buildSources(usedRows),
            // Only the reading that opens first decides which one to suggest next.
            other_matches: tradition === "turk_islam" ? otherMatches : null,
            model_version: model,
            prompt_version: PROMPT_VERSION,
          },
          // The first saved reading stays, even if a slower request finishes later.
          { onConflict: "dream_id,tradition", ignoreDuplicates: true },
        )
        .select("*")
        .maybeSingle();

      if (saveError) {
        return jsonResponse({ error: saveError.message }, 500);
      }
      // The fixed "no match" text is free; its attempt stays counted.
      keep = model !== null;

      const saved = inserted ?? (await findSaved()).data;
      if (!saved) return jsonResponse({ error: GENERATION_FAILED_TEXT }, 503);

      if (CREDITS_ENABLED) {
        // The fixed "no match" text has no model and costs no credit.
        if (model !== null) {
          const { data: profile } = await admin
            .from("profiles")
            .select("credits_balance")
            .eq("id", user.id)
            .maybeSingle();
          const balance = Math.max(0, (profile?.credits_balance ?? 0) - 1);
          await admin
            .from("profiles")
            .update({ credits_balance: balance })
            .eq("id", user.id);
        }
      }

      return jsonResponse({ analysis: saved, reused: false });
    } finally {
      await settleReading(admin, claim.token, keep);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return jsonResponse({ error: message }, 500);
  }
});
