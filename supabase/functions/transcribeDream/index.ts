import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DAILY_VOICE_LIMIT = 10;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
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
    const durationSeconds = Math.max(1, Math.round(Number(body?.durationSeconds ?? 1)));

    if (!path || !path.startsWith(`${user.id}/`)) {
      return jsonResponse({ error: "Geçersiz ses dosyası yolu." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const date = todayUtcDate();

    const { data: quotaRow, error: quotaReadError } = await admin
      .from("usage_quotas")
      .select("user_id, date, interpretations_used, stt_seconds_used, stt_calls_used")
      .eq("user_id", user.id)
      .eq("date", date)
      .maybeSingle();

    if (quotaReadError) {
      return jsonResponse({ error: quotaReadError.message }, 500);
    }

    const usedCalls = quotaRow?.stt_calls_used ?? 0;
    if (usedCalls >= DAILY_VOICE_LIMIT) {
      return jsonResponse(
        {
          error: `Günlük sesli kayıt kotası doldu (${DAILY_VOICE_LIMIT}/gün). Yarın tekrar dene.`,
        },
        429,
      );
    }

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

    await admin.storage.from("dream-audio").remove([path]);

    const { error: quotaWriteError } = await admin.from("usage_quotas").upsert(
      {
        user_id: user.id,
        date,
        interpretations_used: quotaRow?.interpretations_used ?? 0,
        stt_seconds_used: (quotaRow?.stt_seconds_used ?? 0) + durationSeconds,
        stt_calls_used: usedCalls + 1,
      },
      { onConflict: "user_id,date" },
    );

    if (quotaWriteError) {
      return jsonResponse({ error: quotaWriteError.message }, 500);
    }

    return jsonResponse({ transcript, durationSeconds });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return jsonResponse({ error: message }, 500);
  }
});
