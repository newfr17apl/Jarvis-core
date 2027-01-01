// worker-report: a Windows worker reports the outcome of a task it claimed.
//
// POST /functions/v1/worker-report
// Auth: worker JWT (Supabase Auth user whose profile role is 'worker')
// Body: {
//   "task_id": "<uuid>",
//   "status": "succeeded" | "failed",
//   "result"?: { ... },
//   "error"?: "..."
// }
//
// Claiming is done by the worker directly via the claim_next_task RPC.
// report_task_result() checks the caller is an enabled worker and that the
// task is running and claimed by this worker.

import { bearerToken, isUuid, json, preflight, readJson } from "../_shared/http.ts";
import { callerClient, requireUser } from "../_shared/supabase.ts";

const MAX_RESULT_BYTES = 64 * 1024;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const token = bearerToken(req);
  if (!token) return json({ error: "missing bearer token" }, 401);

  const body = await readJson(req);
  if (!body) return json({ error: "body must be a JSON object" }, 400);

  const { task_id, status, result, error: taskError } = body;
  if (!isUuid(task_id)) return json({ error: "task_id must be a UUID" }, 400);
  if (status !== "succeeded" && status !== "failed") {
    return json({ error: "status must be succeeded or failed" }, 400);
  }
  if (result !== undefined && result !== null) {
    if (typeof result !== "object" || Array.isArray(result)) {
      return json({ error: "result must be a JSON object" }, 400);
    }
    if (JSON.stringify(result).length > MAX_RESULT_BYTES) {
      return json({ error: "result is too large" }, 413);
    }
  }
  if (taskError !== undefined && taskError !== null && typeof taskError !== "string") {
    return json({ error: "error must be a string" }, 400);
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

  const { data, error } = await client.rpc("report_task_result", {
    p_task_id: task_id,
    p_status: status,
    p_result: result ?? null,
    p_error: typeof taskError === "string" ? taskError.slice(0, 4000) : null,
  });

  if (error) {
    const code = error.code === "42501" ? 403 : error.code === "P0002" ? 404 : 500;
    return json({ error: error.message }, code);
  }

  // TODO: emit metrics (duration, failures per action) for monitoring.
  return json({ task: data });
});
