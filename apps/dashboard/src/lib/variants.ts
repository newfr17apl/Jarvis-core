import { PLATFORM_META, type PlatformVariant, type SocialPlatform } from "./types";

const PLATFORM_DEFAULTS: Record<SocialPlatform, { tone: string; tags: string[] }> = {
  x: { tone: "punchy-macro", tags: ["#Bitcoin", "#Macro"] },
  youtube: { tone: "educational-structured", tags: ["#Bitcoin", "#MacroEconomics", "#CryptoStrategy", "#Markets"] },
  instagram: { tone: "visual-storytelling", tags: ["#Bitcoin", "#CryptoMacro", "#Investing", "#MarketCycle", "#Finance"] },
  snapchat: { tone: "casual-urgent", tags: ["#Crypto", "#Markets"] },
  facebook: { tone: "conversational-community", tags: ["#Bitcoin", "#GlobalMarkets", "#Finance"] },
};

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(0, max - 1)).trimEnd() + "…";
}

export function generateDeterministicVariants(
  baseCaption: string,
  platforms: SocialPlatform[],
  title?: string,
  requestedTone?: string,
): PlatformVariant[] {
  const cleaned = clean(baseCaption);
  const headline = title ? clean(title) : cleaned.split(/[.!?]/)[0]?.trim() || "Market Update";

  return platforms.map((platform) => {
    const meta = PLATFORM_META[platform];
    const def = PLATFORM_DEFAULTS[platform];
    const tone = requestedTone || def.tone;
    let caption = cleaned;

    switch (platform) {
      case "x": {
        const suffix = " " + def.tags.slice(0, 2).join(" ");
        caption = truncate(cleaned, meta.maxChars - suffix.length) + suffix;
        break;
      }
      case "youtube": {
        caption = truncate(
          [
            headline,
            "",
            cleaned,
            "",
            "Actionable takeaway: watch liquidity plumbing and risk sizing before chasing headlines.",
            "",
            def.tags.join(" "),
          ].join("\n"),
          meta.maxChars,
        );
        break;
      }
      case "instagram": {
        caption = truncate(
          [
            headline,
            "",
            cleaned,
            "",
            "Save this framework for the next volatility spike.",
            "",
            def.tags.join(" "),
          ].join("\n"),
          meta.maxChars,
        );
        break;
      }
      case "snapchat": {
        caption = truncate(`Quick take: ${cleaned}`, meta.maxChars);
        break;
      }
      case "facebook": {
        caption = truncate(
          [
            headline,
            "",
            cleaned,
            "",
            "How are you positioning for the next move? Share your perspective below.",
            "",
            def.tags.join(" "),
          ].join("\n"),
          meta.maxChars,
        );
        break;
      }
    }

    return {
      platform,
      caption,
      hashtags: def.tags,
      tone,
      maxChars: meta.maxChars,
      generator: "fallback",
    };
  });
}

export async function generatePlatformVariants(
  baseCaption: string,
  platforms: SocialPlatform[],
  title?: string,
  requestedTone?: string,
): Promise<{ variants: PlatformVariant[]; generator: "llm" | "fallback"; model?: string }> {
  const baseUrl = process.env.LLM_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();

  if (!baseUrl || !apiKey || !model) {
    return {
      variants: generateDeterministicVariants(baseCaption, platforms, title, requestedTone),
      generator: "fallback",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18_000);
  try {
    const systemPrompt = [
      "Adapt one base post into platform-specific social media caption variants.",
      'Reply strictly with JSON: { "variants": [{ "platform": "...", "caption": "...", "hashtags": ["#tag"], "tone": "..." }] }.',
      `Platforms: ${platforms.join(", ")}.`,
      "X <= 280 chars punchy + 1-2 tags; YouTube descriptive + takeaway + 3-4 tags; Instagram storytelling with line breaks + 5-6 tags; Snapchat <= 220 chars casual; Facebook conversational + prompt.",
      requestedTone ? `Voice/tone: ${requestedTone}.` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify({ title: title ?? "", base_caption: baseCaption }) },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("empty content");
    const parsed = JSON.parse(content);
    const items = Array.isArray(parsed?.variants) ? parsed.variants : [];
    const byPlatform = new Map<SocialPlatform, PlatformVariant>();

    for (const item of items) {
      if (item && typeof item.platform === "string" && platforms.includes(item.platform as SocialPlatform)) {
        const p = item.platform as SocialPlatform;
        const meta = PLATFORM_META[p];
        if (typeof item.caption === "string" && item.caption.trim()) {
          byPlatform.set(p, {
            platform: p,
            caption: truncate(item.caption.trim(), meta.maxChars),
            hashtags: Array.isArray(item.hashtags)
              ? item.hashtags.filter((h: unknown): h is string => typeof h === "string")
              : PLATFORM_DEFAULTS[p].tags,
            tone: typeof item.tone === "string" ? item.tone : requestedTone || PLATFORM_DEFAULTS[p].tone,
            maxChars: meta.maxChars,
            generator: "llm",
          });
        }
      }
    }

    const fb = generateDeterministicVariants(baseCaption, platforms, title, requestedTone);
    const merged = fb.map((item) => byPlatform.get(item.platform) ?? item);
    return { variants: merged, generator: byPlatform.size > 0 ? "llm" : "fallback", model };
  } catch {
    return {
      variants: generateDeterministicVariants(baseCaption, platforms, title, requestedTone),
      generator: "fallback",
    };
  } finally {
    clearTimeout(timer);
  }
}
