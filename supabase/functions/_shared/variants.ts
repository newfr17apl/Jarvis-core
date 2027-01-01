// Provider-agnostic platform caption variant generator for OmniSocial AI.
// Uses OpenAI-compatible chat completions when LLM_BASE_URL, LLM_API_KEY, and
// LLM_MODEL are configured, and falls back deterministically when no key is set.

export type SocialPlatform = "x" | "youtube" | "instagram" | "snapchat" | "facebook";

export const ALL_PLATFORMS: readonly SocialPlatform[] = [
  "x",
  "youtube",
  "instagram",
  "snapchat",
  "facebook",
];

export interface PlatformVariant {
  platform: SocialPlatform;
  caption: string;
  hashtags: string[];
  tone: string;
  maxChars: number;
  generator: "llm" | "fallback";
}

const PLATFORM_RULES: Record<SocialPlatform, { maxChars: number; tone: string; defaultTags: string[] }> = {
  x: {
    maxChars: 280,
    tone: "punchy-macro",
    defaultTags: ["#Bitcoin", "#Macro"],
  },
  youtube: {
    maxChars: 5000,
    tone: "educational-structured",
    defaultTags: ["#Bitcoin", "#MacroEconomics", "#CryptoStrategy", "#Markets"],
  },
  instagram: {
    maxChars: 2200,
    tone: "visual-storytelling",
    defaultTags: ["#Bitcoin", "#CryptoMacro", "#Investing", "#MarketCycle", "#Finance", "#Wealth"],
  },
  snapchat: {
    maxChars: 250,
    tone: "casual-urgent",
    defaultTags: ["#Crypto", "#Markets"],
  },
  facebook: {
    maxChars: 2000,
    tone: "conversational-community",
    defaultTags: ["#Bitcoin", "#GlobalMarkets", "#Finance"],
  },
};

function cleanText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return text.slice(0, Math.max(0, limit - 1)).trimEnd() + "…";
}

export function generateDeterministicVariants(
  baseCaption: string,
  platforms: SocialPlatform[],
  title?: string,
  requestedTone?: string,
): PlatformVariant[] {
  const cleaned = cleanText(baseCaption);
  const headline = title ? cleanText(title) : cleaned.split(/[.!?]/)[0]?.trim() || "Market Update";

  return platforms.map((platform) => {
    const rule = PLATFORM_RULES[platform];
    const tags = rule.defaultTags;
    const tone = requestedTone || rule.tone;
    let caption = cleaned;

    switch (platform) {
      case "x": {
        const suffix = " " + tags.slice(0, 2).join(" ");
        caption = truncate(cleaned, rule.maxChars - suffix.length) + suffix;
        break;
      }
      case "youtube": {
        caption = [
          headline,
          "",
          cleaned,
          "",
          "Key takeaway: track liquidity and positioning rather than short-term headlines.",
          "",
          tags.join(" "),
        ].join("\n");
        caption = truncate(caption, rule.maxChars);
        break;
      }
      case "instagram": {
        caption = [
          headline,
          "",
          cleaned,
          "",
          "Save this post for the next volatility spike.",
          "",
          tags.join(" "),
        ].join("\n");
        caption = truncate(caption, rule.maxChars);
        break;
      }
      case "snapchat": {
        const hook = `Quick take: ${cleaned}`;
        caption = truncate(hook, rule.maxChars);
        break;
      }
      case "facebook": {
        caption = [
          headline,
          "",
          cleaned,
          "",
          "How are you positioning for the next move? Share your view below.",
          "",
          tags.join(" "),
        ].join("\n");
        caption = truncate(caption, rule.maxChars);
        break;
      }
    }

    return {
      platform,
      caption,
      hashtags: tags,
      tone,
      maxChars: rule.maxChars,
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
  const baseUrl = Deno.env.get("LLM_BASE_URL")?.trim().replace(/\/+$/, "");
  const apiKey = Deno.env.get("LLM_API_KEY")?.trim();
  const model = Deno.env.get("LLM_MODEL")?.trim();

  if (!baseUrl || !apiKey || !model) {
    return {
      variants: generateDeterministicVariants(baseCaption, platforms, title, requestedTone),
      generator: "fallback",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const prompt = [
      "You adapt one base social media post into platform-specific caption variants.",
      "Reply with a single JSON object: { \"variants\": [ { \"platform\": \"...\", \"caption\": \"...\", \"hashtags\": [\"#tag\"], \"tone\": \"...\" } ] }.",
      `Target platforms: ${platforms.join(", ")}.`,
      "Rules: X <= 280 chars punchy + 1-2 hashtags; YouTube descriptive + CTA + 3-4 hashtags; Instagram storytelling with line breaks + 5-7 hashtags; Snapchat <= 220 chars casual; Facebook conversational + discussion prompt.",
      requestedTone ? `Preferred voice/tone: ${requestedTone}.` : "",
    ].filter(Boolean).join("\n");

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: JSON.stringify({ title: title ?? "", base_caption: baseCaption }) },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const payload = await res.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("missing content");
    const parsed = JSON.parse(content);
    const items = Array.isArray(parsed?.variants) ? parsed.variants : [];

    const byPlatform = new Map<SocialPlatform, PlatformVariant>();
    for (const item of items) {
      if (item && typeof item.platform === "string" && platforms.includes(item.platform as SocialPlatform)) {
        const p = item.platform as SocialPlatform;
        const rule = PLATFORM_RULES[p];
        if (typeof item.caption === "string" && item.caption.trim()) {
          byPlatform.set(p, {
            platform: p,
            caption: truncate(item.caption.trim(), rule.maxChars),
            hashtags: Array.isArray(item.hashtags)
              ? item.hashtags.filter((h: unknown): h is string => typeof h === "string")
              : rule.defaultTags,
            tone: typeof item.tone === "string" ? item.tone : (requestedTone || rule.tone),
            maxChars: rule.maxChars,
            generator: "llm",
          });
        }
      }
    }

    const fallback = generateDeterministicVariants(baseCaption, platforms, title, requestedTone);
    const merged = fallback.map((fb) => byPlatform.get(fb.platform) ?? fb);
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
