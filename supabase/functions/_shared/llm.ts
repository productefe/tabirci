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
