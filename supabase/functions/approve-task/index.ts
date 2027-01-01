// approve-task: approve or reject a task that is pending approval.
//
// POST /functions/v1/approve-task
// Auth: caller JWT (owner, or approver for non-critical tasks)
// Body: { "task_id": "<uuid>", "decision": "approve" | "reject", "reason"?: "..." }
//
// decide_task() enforces: role, critical => owner only, no self-approval by
// approvers, legal transition, and records history for approved -> queued.

import { bearerToken, isUuid, json, preflight, readJson } from "../_shared/http.ts";
import { callerClient, requireUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const token = bearerToken(req);
  if (!token) return json({ error: "missing bearer token" }, 401);

  const body = await readJson(req);
  if (!body) return json({ error: "body must be a JSON object" }, 400);

  const { task_id, decision, reason } = body;
  if (!isUuid(task_id)) return json({ error: "task_id must be a UUID" }, 400);
  if (decision !== "approve" && decision !== "reject") {
    return json({ error: "decision must be approve or reject" }, 400);
  }
  if (reason !== undefined && (typeof reason !== "string" || reason.length > 1000)) {
    return json({ error: "reason must be a string of at most 1000 characters" }, 400);
  }
  if (decision === "reject" && (typeof reason !== "string" || reason.trim() === "")) {
    return json({ error: "a reason is required when rejecting" }, 400);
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

  const { data, error } = await client.rpc("decide_task", {
    p_task_id: task_id,
    p_decision: decision,
    p_reason: typeof reason === "string" ? reason.trim() : null,
  });

  if (error) {
    const status = error.code === "42501"
      ? 403
      : error.code === "P0002"
      ? 404
      : error.code === "22023"
      ? 409
      : 500;
    return json({ error: error.message }, status);
  }

  // TODO: notify the submitter of the decision.
  return json({ task: data });
});
