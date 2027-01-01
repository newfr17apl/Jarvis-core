// Provider-agnostic LLM command parser.
// Uses an OpenAI-compatible /chat/completions endpoint configured via env:
//   LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, optional LLM_TIMEOUT_MS.
// The key is read from the environment (function secrets) and never logged.

import { buildParserSystemPrompt } from "./task_schema.ts";

export class ParserNotConfigured extends Error {}
export class ParserFailed extends Error {}

export async function parseCommand(command: string): Promise<{ raw: unknown; model: string }> {
  const baseUrl = Deno.env.get("LLM_BASE_URL");
  const apiKey = Deno.env.get("LLM_API_KEY");
  const model = Deno.env.get("LLM_MODEL");
  const timeoutMs = Number(Deno.env.get("LLM_TIMEOUT_MS") ?? "20000");

  if (!baseUrl || !apiKey || !model) {
    throw new ParserNotConfigured("LLM_BASE_URL, LLM_API_KEY and LLM_MODEL must be set");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildParserSystemPrompt() },
          { role: "user", content: command },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      // Do not echo provider bodies; they can contain request details.
      throw new ParserFailed(`LLM provider returned HTTP ${res.status}`);
    }

    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      throw new ParserFailed("LLM response did not contain message content");
    }

    try {
      return { raw: JSON.parse(content), model };
    } catch {
      throw new ParserFailed("LLM response was not valid JSON");
    }
  } catch (err) {
    if (err instanceof ParserFailed) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ParserFailed("LLM request timed out");
    }
    throw new ParserFailed("LLM request failed");
  } finally {
    clearTimeout(timer);
  }
}
