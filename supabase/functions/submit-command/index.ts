// submit-command: turn a natural-language command into a validated task.
//
// POST /functions/v1/submit-command
// Auth: caller JWT (owner or approver)
// Body: { "command": "ping the windows machine" }
//
// Flow: authenticate -> parse with LLM -> validate against task schema ->
// create_task() RPC, which applies catalog risk/approval policy and writes history.

import { bearerToken, json, preflight, readJson } from "../_shared/http.ts";
import { callerClient, requireUser } from "../_shared/supabase.ts";
import { validateParsedTask } from "../_shared/task_schema.ts";
import { parseCommand, ParserFailed, ParserNotConfigured } from "../_shared/llm.ts";

const MAX_COMMAND_LENGTH = 4000;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const token = bearerToken(req);
  if (!token) return json({ error: "missing bearer token" }, 401);

  const body = await readJson(req);
  const command = body?.command;
  if (typeof command !== "string" || command.trim().length === 0) {
    return json({ error: "command must be a non-empty string" }, 400);
  }
  if (command.length > MAX_COMMAND_LENGTH) {
    return json({ error: `command exceeds ${MAX_COMMAND_LENGTH} characters` }, 400);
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

  // Role check happens inside create_task(); this early check gives a clearer error.
  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) return json({ error: "could not load profile" }, 500);
  if (!profile || !["owner", "approver"].includes(profile.role)) {
    return json({ error: "only owners and approvers can submit commands" }, 403);
  }

  let parsed;
  try {
    parsed = await parseCommand(command.trim());
  } catch (err) {
    if (err instanceof ParserNotConfigured) {
      return json({ error: "command parser is not configured" }, 503);
    }
    if (err instanceof ParserFailed) {
      return json({ error: (err as Error).message }, 502);
    }
    return json({ error: "command parser failed" }, 502);
  }

  const validation = validateParsedTask(parsed.raw);
  if (!validation.ok || !validation.value) {
    return json({ error: "parser output failed validation", details: validation.errors }, 422);
  }
  const task = validation.value;

  const { data, error } = await client.rpc("create_task", {
    p_command_text: command.trim(),
    p_action: task.action,
    p_args: task.args,
    p_summary: task.summary,
    p_parser_meta: {
      model: parsed.model,
      confidence: task.confidence ?? null,
      schema_version: task.schema_version,
    },
  });

  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 422 : 500;
    return json({ error: error.message }, status);
  }

  // TODO: notify approvers (e.g. push/email) when data.status === "pending_approval".
  // TODO: persist the raw parser output for debugging, with retention limits.
  return json({ task: data }, 201);
});
