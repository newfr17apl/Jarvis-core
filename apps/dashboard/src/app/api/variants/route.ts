import { NextResponse } from "next/server";
import { PLATFORM_META, type SocialPlatform } from "@/lib/types";
import { generatePlatformVariants } from "@/lib/variants";

const VALID_PLATFORMS = new Set<string>(Object.keys(PLATFORM_META));

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const baseCaption = typeof body?.base_caption === "string" ? body.base_caption.trim() : "";
    if (!baseCaption || baseCaption.length > 5000) {
      return NextResponse.json({ error: "base_caption must be between 1 and 5000 characters" }, { status: 400 });
    }

    const rawPlatforms: unknown[] = Array.isArray(body?.platforms) ? body.platforms : [];
    const platforms = rawPlatforms.filter(
      (p): p is SocialPlatform => typeof p === "string" && VALID_PLATFORMS.has(p),
    );
    if (platforms.length === 0) {
      return NextResponse.json({ error: "Select at least one platform" }, { status: 400 });
    }

    const title = typeof body?.title === "string" ? body.title.trim() : undefined;
    const tone = typeof body?.tone === "string" ? body.tone.trim() : undefined;

    const result = await generatePlatformVariants(baseCaption, platforms, title, tone);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
