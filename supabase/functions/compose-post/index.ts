// compose-post: create a cross-platform post, generate caption variants,
// and enqueue JARVIS approval tasks (one pending_approval task per platform).
//
// POST /functions/v1/compose-post
// Auth: caller JWT (owner or approver)
// Body: {
//   "title"?: string,
//   "base_caption": string,
//   "platforms": SocialPlatform[],
//   "media_urls"?: string[],
//   "tone"?: string,
//   "variants_override"?: Record<string, { caption: string; hashtags?: string[]; tone?: string }>,
//   "submit_for_approval"?: boolean
// }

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

  const mediaUrls = Array.isArray(body.media_urls)
    ? body.media_urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    : [];
  const title = typeof body.title === "string" ? body.title.trim() : undefined;
  const tone = typeof body.tone === "string" ? body.tone.trim() : "strategic";
  const submitForApproval = body.submit_for_approval !== false;

  let client;
  try {
    client = callerClient(token);
  } catch (err) {
    console.error("supabase client config error", (err as Error).message);
    return json({ error: "server misconfigured" }, 500);
  }

  const user = await requireUser(client, token);
  if (!user) return json({ error: "invalid or expired token" }, 401);

  const generated = await generatePlatformVariants(baseCaption, platforms, title, tone);
  const overrides = (typeof body.variants_override === "object" && body.variants_override !== null)
    ? body.variants_override as Record<string, { caption?: string; hashtags?: string[]; tone?: string }>
    : {};

  // Look up owner's connected accounts for these platforms so variants link cleanly.
  const { data: accounts } = await client
    .from("connected_accounts")
    .select("id, platform")
    .in("platform", platforms);

  const accountByPlatform = new Map<string, string>();
  for (const acc of accounts ?? []) {
    if (!accountByPlatform.has(acc.platform)) {
      accountByPlatform.set(acc.platform, acc.id);
    }
  }

  const { data: post, error: postErr } = await client
    .from("posts")
    .insert({
      created_by: user.id,
      title: title ?? null,
      base_caption: baseCaption,
      media_urls: mediaUrls,
      target_platforms: platforms,
      tone,
      status: "draft",
    })
    .select("*")
    .single();

  if (postErr || !post) {
    return json({ error: postErr?.message ?? "failed to create post" }, 400);
  }

  const variantRows = generated.variants.map((v) => {
    const ov = overrides[v.platform];
    return {
      post_id: post.id,
      account_id: accountByPlatform.get(v.platform) ?? null,
      platform: v.platform,
      caption: typeof ov?.caption === "string" && ov.caption.trim() ? ov.caption.trim() : v.caption,
      hashtags: Array.isArray(ov?.hashtags) ? ov.hashtags : v.hashtags,
      tone: typeof ov?.tone === "string" ? ov.tone : v.tone,
      status: "draft",
    };
  });

  const { data: variants, error: varErr } = await client
    .from("post_variants")
    .insert(variantRows)
    .select("*");

  if (varErr) {
    return json({ error: varErr.message }, 400);
  }

  let tasks: unknown[] = [];
  if (submitForApproval) {
    const { data: createdTasks, error: taskErr } = await client.rpc("create_social_publish_tasks", {
      p_post_id: post.id,
    });
    if (taskErr) {
      return json({ error: taskErr.message, post, variants }, 400);
    }
    tasks = createdTasks ?? [];
  }

  return json(
    {
      post,
      variants,
      tasks,
      generator: generated.generator,
    },
    201,
  );
});
