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

const DEFAULT_MODEL = "gpt-4o-mini";

export async function completeJson(
  messages: ChatMessage[],
  options?: { model?: string; temperature?: number },
): Promise<LlmJsonResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY tanımlı değil.");
  }

  const model = options?.model ?? DEFAULT_MODEL;
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: options?.temperature ?? 0.3,
      response_format: { type: "json_object" },
      messages,
    }),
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

  return { content, model };
}

export function parseJsonObject<T>(raw: string): T {
  return JSON.parse(raw) as T;
}


const DAILY_INTERPRETATION_LIMIT = 10;
const PROMPT_VERSION = "interpret-v1";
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

type SymbolRow = {
  id: string;
  symbol: string;
  variant: string | null;
  family: string | null;
  contexts: string[] | null;
  traditional_meaning: string | null;
  polarity: string | null;
  source_name: string | null;
  source_reference: string | null;
  psych_note: string | null;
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

async function extractDreamData(transcript: string): Promise<{ extraction: Extraction; model: string }> {
  const { content, model } = await completeJson(
    [
      {
        role: "system",
        content: `Sen bir rüya veri çıkarıcısısın. Yalnızca geçerli JSON döndür.
Alanlar: summary (string), title (3-5 kelimelik Türkçe başlık; tırnak ve nokta yok, rüyada olmayan öğe ekleme), emotions (dizi; yalnızca şu listeden: ${EMOTION_TAXONOMY.join(", ")}),
symbols (dizi: {raw_text, normalized_symbol, context, confidence 0-1}),
themes (dizi; yalnızca şu listeden: ${THEME_TAXONOMY.join(", ")}),
intensity (1-5 opsiyonel), nightmare (boolean opsiyonel).
normalized_symbol kısa Türkçe kök sembol olsun (örn. su, deniz, ev, yılan).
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
  extraction.emotions = (extraction.emotions ?? []).filter((e) =>
    EMOTION_TAXONOMY.includes(e)
  );
  extraction.themes = (extraction.themes ?? []).filter((t) =>
    THEME_TAXONOMY.includes(t)
  );
  extraction.symbols = (extraction.symbols ?? []).map((s) => ({
    raw_text: String(s.raw_text ?? ""),
    normalized_symbol: String(s.normalized_symbol ?? "").toLowerCase().trim(),
    context: String(s.context ?? ""),
    confidence: Number(s.confidence ?? 0.5),
  })).filter((s) => s.normalized_symbol.length > 0);

  return { extraction, model };
}

async function retrieveTraditionalSources(
  admin: ReturnType<typeof createClient>,
  symbols: ExtractedSymbol[],
): Promise<SymbolRow[]> {
  if (symbols.length === 0) return [];

  const names = [...new Set(symbols.map((s) => s.normalized_symbol))];
  const { data: bySymbol, error: symbolError } = await admin
    .from("symbols")
    .select(
      "id, symbol, variant, family, contexts, traditional_meaning, polarity, source_name, source_reference, psych_note",
    )
    .in("symbol", names);

  if (symbolError) {
    throw new Error(symbolError.message);
  }

  const { data: byFamily, error: familyError } = await admin
    .from("symbols")
    .select(
      "id, symbol, variant, family, contexts, traditional_meaning, polarity, source_name, source_reference, psych_note",
    )
    .in("family", names);

  if (familyError) {
    throw new Error(familyError.message);
  }

  const variantRows: SymbolRow[] = [];
  for (const name of names) {
    const { data, error } = await admin
      .from("symbols")
      .select(
        "id, symbol, variant, family, contexts, traditional_meaning, polarity, source_name, source_reference, psych_note",
      )
      .ilike("variant", `%${name}%`)
      .limit(10);
    if (error) {
      throw new Error(error.message);
    }
    variantRows.push(...((data as SymbolRow[]) ?? []));
  }

  const byId = new Map<string, SymbolRow>();
  for (const row of [...(bySymbol as SymbolRow[] ?? []), ...(byFamily as SymbolRow[] ?? []), ...variantRows]) {
    byId.set(row.id, row);
  }
  const rows = [...byId.values()];

  const scored = rows.map((row) => {
    let score = 0;
    for (const s of symbols) {
      if (row.symbol?.toLowerCase() === s.normalized_symbol) score += 3;
      if (row.variant?.toLowerCase().includes(s.normalized_symbol)) score += 2;
      if (row.family?.toLowerCase() === s.normalized_symbol) score += 1;
      if (
        s.context &&
        row.contexts?.some((c) => s.context.includes(c) || c.includes(s.context))
      ) {
        score += 2;
      }
    }
    return { row, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score > 0).slice(0, 12).map((s) => s.row);
}

async function generateInterpretation(
  transcript: string,
  extraction: Extraction,
  sources: SymbolRow[],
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
    : sources
      .map(
        (s, i) =>
          `[${i + 1}] sembol=${s.symbol}; varyant=${s.variant}; anlam=${s.traditional_meaning}; kaynak=${s.source_name}; ref=${s.source_reference}; polarite=${s.polarity}`,
      )
      .join("\n");

  const { content, model } = await completeJson(
    [
      {
        role: "system",
        content: `Sen Tabirci rüya yorumlayıcısısın. Yalnızca JSON döndür.
Alanlar: quick_summary, themes (string dizisi), traditional_interpretation, psychological_interpretation, reflection_question.

Kurallar:
- Geleneksel bölümde YALNIZCA verilen kaynaklara dayan. Kaynaklarda olmayan anlam üretme.
- Kaynak yoksa: "Bu semboller için sözlükte güvenilir geleneksel kayıt bulunamadı" de; uydurma.
- Kaynaklar çelişiyorsa: "bazı kaynaklarda X, bazılarında Y" de.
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

    const { extraction, model: extractModel } = await extractDreamData(transcript);
    const sources = await retrieveTraditionalSources(admin, extraction.symbols);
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
      const matched = sources.find(
        (s) =>
          s.symbol?.toLowerCase() === sym.normalized_symbol ||
          s.variant?.toLowerCase().includes(sym.normalized_symbol) ||
          s.family?.toLowerCase() === sym.normalized_symbol,
      );
      await admin.from("dream_symbols").insert({
        dream_id: dreamId,
        symbol_id: matched?.id ?? null,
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
