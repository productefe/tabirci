import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "./_shared/cors.ts";
import { completeJson, parseJsonObject } from "./_shared/llm.ts";
import {
  buildTerms,
  type DreamSymbol,
  formatRowsForPrompt,
  type LexiconRow,
  LOOKUP_FAILED_TEXT,
  lookupLexicon,
  parseDreamSymbols,
  selectRows,
} from "../_shared/lexicon.ts";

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
