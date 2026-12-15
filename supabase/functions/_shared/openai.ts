// Provider configuration stays server-side and is shared by chat and voice.
export const OPENAI_URL = "https://api.openai.com/v1";
export const OPENAI_CHAT_MODEL = "gpt-4.1-2025-04-14";
export const OPENAI_TRANSCRIPTION_MODEL = "gpt-4o-mini-transcribe";
export const OPENAI_SPEECH_MODEL = "gpt-4o-mini-tts";

export function openAIChat(
  apiKey: string,
  messages: { role: string; content: string }[],
  options: { temperature?: number } = {},
): Promise<Response> {
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");
  return fetch(`${OPENAI_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OPENAI_CHAT_MODEL,
      messages,
      ...options,
      response_format: { type: "json_object" },
    }),
  });
}