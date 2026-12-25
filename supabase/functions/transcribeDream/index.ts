import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { CONSENT_REQUIRED, hasAiConsent } from "../_shared/consent.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DAILY_VOICE_LIMIT = 10;
/** The length comes from the app; the cap keeps a made-up value out of the statistics. */
const MAX_SECONDS = 3600;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase ortam değişkenleri eksik." }, 500);
    }
    if (!openaiKey) {
      return jsonResponse(
        {
          error:
            "OPENAI_API_KEY tanımlı değil. Supabase Edge Function secrets içine ekle.",
        },
        500,
      );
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
    const path = String(body?.path ?? "");
    const durationSeconds = Math.min(
      MAX_SECONDS,
      Math.max(1, Math.round(Number(body?.durationSeconds) || 1)),
    );

    if (!path || !path.startsWith(`${user.id}/`)) {
      return jsonResponse({ error: "Geçersiz ses dosyası yolu." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    if (!hasAiConsent(user)) return jsonResponse(CONSENT_REQUIRED, 403);

    // Counted before anything is sent, so parallel requests cannot pass the limit.
    const { data: quotaDate, error: quotaError } = await admin.rpc("claim_voice_quota", {
      p_user_id: user.id,
      p_seconds: durationSeconds,
      p_limit: DAILY_VOICE_LIMIT,
    });
    if (quotaError) {
      return jsonResponse({ error: quotaError.message }, 500);
    }
    if (!quotaDate) {
      return jsonResponse(
        {
          error: `Günlük sesli kayıt kotası doldu (${DAILY_VOICE_LIMIT}/gün). Yarın tekrar dene.`,
        },
        429,
      );
    }

    let transcribed = false;
    try {
      const { data: fileData, error: downloadError } = await admin.storage
        .from("dream-audio")
        .download(path);

      if (downloadError || !fileData) {
        return jsonResponse(
          { error: downloadError?.message ?? "Ses dosyası indirilemedi." },
          400,
        );
      }

      const form = new FormData();
      form.append(
        "file",
        new File([fileData], path.split("/").pop() ?? "dream.m4a", {
          type: fileData.type || "audio/mp4",
        }),
      );
      form.append("model", "whisper-1");
      form.append("language", "tr");
      form.append("response_format", "json");

      const whisperResponse = await fetch(
        "https://api.openai.com/v1/audio/transcriptions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openaiKey}`,
          },
          body: form,
        },
      );

      if (!whisperResponse.ok) {
        const detail = await whisperResponse.text();
        return jsonResponse(
          { error: `Whisper hatası: ${whisperResponse.status} ${detail}` },
          502,
        );
      }

      const whisperJson = await whisperResponse.json();
      const transcript = String(whisperJson.text ?? "").trim();
      transcribed = true;

      await admin.storage.from("dream-audio").remove([path]);

      return jsonResponse({ transcript, durationSeconds });
    } finally {
      if (!transcribed) {
        const { error: refundError } = await admin.rpc("refund_voice_quota", {
          p_user_id: user.id,
          p_date: quotaDate,
          p_seconds: durationSeconds,
        });
        if (refundError) console.error("voice refund failed", refundError.code);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return jsonResponse({ error: message }, 500);
  }
});
