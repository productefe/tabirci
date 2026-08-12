import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "./_shared/cors.ts";
import { completeJson, parseJsonObject } from "./_shared/llm.ts";

const PROMPT_VERSION = "tradition-v1";
const MAX_LEXICAL = 40;
const MAX_CANDIDATES = 28;

type Tradition = "turk_islam" | "mevlana" | "ibn_sina" | "uzak_dogu";

type LexiconCandidate = {
  id: string;
  term: string;
  meaning: string;
  anlayis?: string;
};

type MatchItem = {
  terim: string;
  anlam: string;
  reason: string;
  anlayis?: string;
};

type AgentResult = {
  interpretation: string;
  matches: MatchItem[];
  match_rationale: string;
};

const TRADITION_CONFIG: Record<
  Tradition,
  {
    table: string;
    termColumn: string;
    meaningColumn: string;
    anlayisColumn?: string;
    title: string;
    systemPrompt: string;
  }
> = {
  turk_islam: {
    table: "lexicon_turk_islam",
    termColumn: "Kelime / Kavram",
    meaningColumn: "Kısa Geleneksel Anlam",
    title: "Geleneksel Türk-İslam Tabiri",
    systemPrompt: `Sen klasik Türk-İslam rüya tabiri geleneğinde yazan bir rüya yorumcususun.
Yalnızca verilen sözlük adaylarındaki anlamları kullan; listede olmayan geleneksel anlam uydurma.
Bütünsel, akıcı Türkçe bir tabir yaz. Tanı koyma, kesin kehanet dili kullanma.
Yanıt yalnızca geçerli JSON olsun.`,
  },
  mevlana: {
    table: "lexicon_mevlana",
    termColumn: "Sembol / Kavram",
    meaningColumn: "Özgül Tasavvufî Anlam",
    title: "Mevlana / Tasavvuf Geleneği",
    systemPrompt: `Sen Mevlana ve tasavvuf geleneğinde (aşk, nefis, gönül, yol) rüyayı okuyan bir yorumcusun.
Yalnızca verilen sözlük adaylarındaki anlamları kullan; listede olmayan tasavvufi anlam uydurma.
Şiirsel ama net Türkçe yaz. Tanı/kesinlik dili yok.
Yanıt yalnızca geçerli JSON olsun.`,
  },
  ibn_sina: {
    table: "lexicon_ibn_sina",
    termColumn: "Sembol / Tema",
    meaningColumn: "Özgül Modern Psikolojik Anlam",
    title: "İbn-i Sina ve Modern Psikoloji",
    systemPrompt: `Sen İbn-i Sina mizaç düşüncesi ile modern psikoloji çerçevesini birleştiren bir rüya yorumcususun.
Yalnızca verilen sözlük adaylarındaki anlamları kullan; klinik tanı koyma, kesin teşhis dili kullanma.
Öz farkındalık ve yansıtma odaklı Türkçe yaz.
Yanıt yalnızca geçerli JSON olsun.`,
  },
  uzak_dogu: {
    table: "lexicon_uzak_dogu",
    termColumn: "Günlük Sembol / Kavram",
    meaningColumn: "Özgül Anlam",
    anlayisColumn: "Kullanılan Anlayış",
    title: "Uzak Doğu Felsefesi",
    systemPrompt: `Sen Uzak Doğu felsefeleri (Daoizm, Budizm, Zen, Yin-Yang vb.) çerçevesinde rüya yorumlayan bir yorumcusun.
Her adayın "anlayış" bilgisini dikkate al; yalnızca verilen sözlük anlamlarını kullan, uydurma.
Türkçe, net ve bütüncül yaz. Tanı dili yok.
Yanıt yalnızca geçerli JSON olsun.`,
  },
};

function isTradition(value: unknown): value is Tradition {
  return (
    value === "turk_islam" ||
    value === "mevlana" ||
    value === "ibn_sina" ||
    value === "uzak_dogu"
  );
}

function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
}

function termMatchesTranscript(term: string, transcriptNorm: string): boolean {
  const t = normalizeText(term);
  if (t.length < 2) return false;
  // Multi-word or longer terms: substring
  if (t.length >= 4 || t.includes(" ") || t.includes("/")) {
    return transcriptNorm.includes(t);
  }
  // Short terms: word-boundary-ish
  const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`, "u").test(
    transcriptNorm,
  );
}

async function loadLexiconRows(
  admin: SupabaseClient,
  tradition: Tradition,
): Promise<LexiconCandidate[]> {
  const config = TRADITION_CONFIG[tradition];

  // select('*') — column names have spaces/slashes; PostgREST can't parse them in select lists
  const { data, error } = await admin.from(config.table).select("*");
  if (error) {
    throw new Error(`Sözlük okunamadı (${config.table}): ${error.message}`);
  }

  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    term: String(row[config.termColumn] ?? ""),
    meaning: String(row[config.meaningColumn] ?? ""),
    anlayis: config.anlayisColumn
      ? String(row[config.anlayisColumn] ?? "")
      : undefined,
  }));
}

function lexicalCandidates(
  rows: LexiconCandidate[],
  transcript: string,
): LexiconCandidate[] {
  const transcriptNorm = normalizeText(transcript);
  const hits = rows
    .filter((row) => termMatchesTranscript(row.term, transcriptNorm))
    // Prefer longer terms first (more specific)
    .sort((a, b) => b.term.length - a.term.length);
  return hits.slice(0, MAX_LEXICAL);
}

async function thematicCandidates(
  rows: LexiconCandidate[],
  transcript: string,
  already: LexiconCandidate[],
): Promise<LexiconCandidate[]> {
  const alreadyIds = new Set(already.map((r) => r.id));
  const remaining = rows.filter((r) => !alreadyIds.has(r.id));
  if (remaining.length === 0) return [];

  // Cap catalog snippet size for the concept-extraction call
  const catalog = remaining
    .slice(0, 400)
    .map((r) => r.term)
    .join(" | ");

  const { content } = await completeJson(
    [
      {
        role: "system",
        content: `Rüya metninden tema/kavram çıkar. Verilen katalogdan en fazla 12 terim seç.
Yalnızca katalogda birebir geçen terimleri seç. JSON: {"terms": string[]}`,
      },
      {
        role: "user",
        content: `Rüya:\n"""${transcript}"""\n\nKatalog:\n${catalog}`,
      },
    ],
    { temperature: 0.1 },
  );

  const parsed = parseJsonObject<{ terms?: string[] }>(content);
  const wanted = new Set(
    (parsed.terms ?? []).map((t) => normalizeText(String(t))),
  );
  return remaining.filter((r) => wanted.has(normalizeText(r.term))).slice(0, 12);
}

function formatCandidatesForPrompt(candidates: LexiconCandidate[]): string {
  return candidates
    .map((c, i) => {
      const anlayis = c.anlayis ? ` | anlayış: ${c.anlayis}` : "";
      return `${i + 1}. id=${c.id} | terim: ${c.term}${anlayis} | anlam: ${c.meaning}`;
    })
    .join("\n");
}

async function runTraditionAgent(
  tradition: Tradition,
  transcript: string,
  candidates: LexiconCandidate[],
): Promise<{ result: AgentResult; model: string }> {
  const config = TRADITION_CONFIG[tradition];
  const { content, model } = await completeJson(
    [
      {
        role: "system",
        content: `${config.systemPrompt}

JSON alanları:
- interpretation (string): bütünsel rüya tabiri
- matches (dizi): { terim, anlam, reason, anlayis? } — gerçekten kullandığın sözlük girdileri
- match_rationale (string): kullanıcıya kısa açıklama — hangi eşleştirmeleri kelime/tema ile neden seçtiğin

Kurallar:
- interpretation içinde uydurma kaynak/anlam yok; yalnızca listedeki anlamlara dayan
- matches boş olabilir; boşsa bunu match_rationale'de dürüstçe söyle
- match_rationale kısa tut (2-4 cümle)`,
      },
      {
        role: "user",
        content: `Gelenek: ${config.title}

Rüya metni:
"""${transcript}"""

Sözlük adayları:
${formatCandidatesForPrompt(candidates) || "(aday yok)"}`,
      },
    ],
    { temperature: 0.35 },
  );

  const result = parseJsonObject<AgentResult>(content);
  result.interpretation = String(result.interpretation ?? "").trim();
  result.match_rationale = String(result.match_rationale ?? "").trim();
  result.matches = Array.isArray(result.matches) ? result.matches : [];
  return { result, model };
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
        "id, user_id, input_type, transcript, edited_transcript, title",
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

    const { data: existing } = await admin
      .from("dream_tradition_analyses")
      .select("*")
      .eq("dream_id", dreamId)
      .eq("tradition", tradition)
      .maybeSingle();

    if (existing) {
      return jsonResponse({ analysis: existing, reused: true });
    }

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

    const allRows = await loadLexiconRows(admin, tradition);
    if (allRows.length === 0) {
      return jsonResponse(
        {
          error:
            "Bu gelenek sözlüğü boş. CSV'yi lexicon tablosuna import ettikten sonra tekrar dene.",
        },
        400,
      );
    }

    let candidates = lexicalCandidates(allRows, transcript);
    if (candidates.length < 6) {
      const thematic = await thematicCandidates(allRows, transcript, candidates);
      const seen = new Set(candidates.map((c) => c.id));
      for (const row of thematic) {
        if (!seen.has(row.id)) {
          candidates.push(row);
          seen.add(row.id);
        }
      }
    }
    candidates = candidates.slice(0, MAX_CANDIDATES);

    const { result, model } = await runTraditionAgent(
      tradition,
      transcript,
      candidates,
    );

    if (!result.interpretation) {
      return jsonResponse({ error: "Ajan boş yorum üretti." }, 502);
    }

    const matched_terms = result.matches.map((m) => ({
      terim: String(m.terim ?? ""),
      anlam: String(m.anlam ?? ""),
      reason: String(m.reason ?? ""),
      ...(m.anlayis ? { anlayis: String(m.anlayis) } : {}),
    }));

    const { data: saved, error: saveError } = await admin
      .from("dream_tradition_analyses")
      .upsert(
        {
          dream_id: dreamId,
          tradition,
          interpretation_text: result.interpretation,
          match_rationale: result.match_rationale ||
            "Eşleştirme gerekçesi üretilmedi.",
          matched_terms,
          model_version: model,
          prompt_version: PROMPT_VERSION,
        },
        { onConflict: "dream_id,tradition" },
      )
      .select("*")
      .single();

    if (saveError) {
      return jsonResponse({ error: saveError.message }, 500);
    }

    if (CREDITS_ENABLED) {
      const date = new Date().toISOString().slice(0, 10);
      const { data: quota } = await admin
        .from("usage_quotas")
        .select("interpretations_used, stt_seconds_used, stt_calls_used, tradition_analyses_used")
        .eq("user_id", user.id)
        .eq("date", date)
        .maybeSingle();

      await admin.from("usage_quotas").upsert(
        {
          user_id: user.id,
          date,
          interpretations_used: quota?.interpretations_used ?? 0,
          stt_seconds_used: quota?.stt_seconds_used ?? 0,
          stt_calls_used: quota?.stt_calls_used ?? 0,
          tradition_analyses_used: (quota?.tradition_analyses_used ?? 0) + 1,
        },
        { onConflict: "user_id,date" },
      );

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

    return jsonResponse({ analysis: saved, reused: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return jsonResponse({ error: message }, 500);
  }
});
