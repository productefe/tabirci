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

const TRANSCRIPTION_PRESET = "gpt-transcribe";

/** Below the 150 seconds an Edge Function may take, so the quota can still be given back. */
const TRANSCRIPTION_TIMEOUT_MS = 120_000;

/** `code` is safe to log: an HTTP status or a fixed word, never the provider's text. */
export class TranscriptionError extends Error {
  code: string;
  constructor(code: string) {
    super(`transcription failed: ${code}`);
    this.name = "TranscriptionError";
    this.code = code;
  }
}

/** The older models know only the singular field; sending both is an error. */
function languageField(model: string): string {
  return model.startsWith("whisper") || model.startsWith("gpt-4o") ? "language" : "languages[]";
}

/** Turkish speech to text; the secret `TRANSCRIPTION_MODEL` overrides the model. */
export async function transcribeAudio(
  file: File,
  timeoutMs = TRANSCRIPTION_TIMEOUT_MS,
): Promise<string> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) throw new TranscriptionError("no_api_key");

  const model = Deno.env.get("TRANSCRIPTION_MODEL")?.trim() || TRANSCRIPTION_PRESET;
  const form = new FormData();
  form.append("file", file);
  form.append("model", model);
  form.append(languageField(model), "tr");
  form.append("response_format", "json");

  try {
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new TranscriptionError(String(response.status));
    const { text } = await response.json();
    if (typeof text !== "string") throw new TranscriptionError("invalid_response");
    return text.trim();
  } catch (error) {
    if (error instanceof TranscriptionError) throw error;
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError") throw new TranscriptionError("timeout");
    throw new TranscriptionError(name === "SyntaxError" ? "invalid_response" : "network");
  }
}

export function parseJsonObject<T>(raw: string): T {
  return JSON.parse(raw) as T;
}
