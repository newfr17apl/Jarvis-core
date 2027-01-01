import { NextResponse } from "next/server";
import { createSupabaseClient } from "@/lib/supabase";
import { PLATFORM_META, type ApprovalTask, type PlatformVariant, type SocialPlatform } from "@/lib/types";
import { generatePlatformVariants } from "@/lib/variants";

const VALID_PLATFORMS = new Set<string>(Object.keys(PLATFORM_META));

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const baseCaption = typeof body?.base_caption === "string" ? body.base_caption.trim() : "";
    if (!baseCaption) {
      return NextResponse.json({ error: "base_caption is required" }, { status: 400 });
    }

    const rawPlatforms: unknown[] = Array.isArray(body?.platforms) ? body.platforms : [];
    const platforms = rawPlatforms.filter(
      (p): p is SocialPlatform => typeof p === "string" && VALID_PLATFORMS.has(p),
    );
    if (platforms.length === 0) {
      return NextResponse.json({ error: "Select at least one platform" }, { status: 400 });
    }

    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const tone = typeof body?.tone === "string" ? body.tone.trim() : "strategic";
    const mediaUrls: string[] = Array.isArray(body?.media_urls)
      ? body.media_urls.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0)
      : [];

    const incomingVariants: PlatformVariant[] = Array.isArray(body?.variants)
      ? body.variants
      : (await generatePlatformVariants(baseCaption, platforms, title, tone)).variants;

    // If caller forwarded a Supabase JWT and Supabase is configured, delegate to the Edge Function.
    const authHeader = req.headers.get("authorization");
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const client = createSupabaseClient();
    if (client && authHeader && supabaseUrl) {
      const fnRes = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/functions/v1/compose-post`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        },
        body: JSON.stringify(body),
      });
      const fnJson = await fnRes.json();
      return NextResponse.json(fnJson, { status: fnRes.status });
    }

    // Demo mode: return freshly created pending_approval tasks matching the JARVIS schema.
    const now = new Date().toISOString();
    const tasks: ApprovalTask[] = incomingVariants
      .filter((v) => platforms.includes(v.platform))
      .map((v) => ({
        id: `task-demo-${crypto.randomUUID().slice(0, 8)}`,
        action: "social.publish_post",
        platform: v.platform,
        riskLevel: "high",
        status: "pending_approval",
        summary: `[${v.platform.toUpperCase()}] ${v.caption.slice(0, 110)}${v.caption.length > 110 ? "…" : ""}`,
        caption: v.caption,
        hashtags: v.hashtags,
        mediaUrls,
        requestedBy: "Owner (Composer)",
        createdAt: now,
        isDemo: true,
      }));

    return NextResponse.json({ mode: "demo", tasks }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
