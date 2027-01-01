// generate-variants: preview platform-specific caption variants before submitting.
//
// POST /functions/v1/generate-variants
// Auth: caller JWT (owner or approver)
// Body: { "title"?: string, "base_caption": string, "platforms": SocialPlatform[], "tone"?: string }

import { bearerToken, json, preflight, readJson } from "../_shared/http.ts";
import { callerClient, requireUser } from "../_shared/supabase.ts";
import { ALL_PLATFORMS, generatePlatformVariants, type SocialPlatform } from "../_shared/variants.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const token = bearerToken(req);
  if (!token) return json({ error: "missing bearer token" }, 401);

  const body = await readJson(req);
  if (!body) return json({ error: "body must be a JSON object" }, 400);

  const baseCaption = typeof body.base_caption === "string" ? body.base_caption.trim() : "";
  if (!baseCaption || baseCaption.length > 5000) {
    return json({ error: "base_caption must be 1..5000 characters" }, 400);
  }

  const rawPlatforms = Array.isArray(body.platforms) ? body.platforms : [];
  const platforms = rawPlatforms.filter(
    (p): p is SocialPlatform => typeof p === "string" && (ALL_PLATFORMS as readonly string[]).includes(p),
  );
  if (platforms.length === 0) {
    return json({ error: "select at least one valid platform" }, 400);
  }

  let client;
  try {
    client = callerClient(token);
  } catch (err) {
    console.error("supabase client config error", (err as Error).message);
    return json({ error: "server misconfigured" }, 500);
  }

  const user = await requireUser(client, token);
  if (!user) return json({ error: "invalid or expired token" }, 401);

  const title = typeof body.title === "string" ? body.title.trim() : undefined;
  const tone = typeof body.tone === "string" ? body.tone.trim() : undefined;

  const result = await generatePlatformVariants(baseCaption, platforms, title, tone);
  return json(result);
});
