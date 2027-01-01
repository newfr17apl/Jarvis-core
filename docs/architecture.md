# JARVIS Core architecture

This document describes the intended design for JARVIS Core (issue #1): secure
authentication, command processing, task management, a human-in-the-loop
approval system, and Windows worker integration, all on Supabase.

## 1. Components

| Component | Responsibility |
| --- | --- |
| Client (owner / approver) | Submits commands and approves or rejects tasks. Authenticates with Supabase Auth. |
| `submit-command` Edge Function | Authenticates the caller, asks the LLM to parse the command, validates the result, creates the task. |
| LLM provider | Converts natural language into structured task JSON. Untrusted: its output is always validated. |
| Supabase Postgres | Source of truth for tasks, status, allow-list and audit history. Enforces transitions and roles. |
| `approve-task` Edge Function | Records an approval or rejection. |
| `worker-report` Edge Function | Records a worker's result. |
| Windows worker | Polls for queued tasks, claims one atomically, runs an allow-listed action, reports the outcome. |

## 2. Authentication and roles

All identities are Supabase Auth users. Public sign-up is disabled; an owner
provisions accounts. Each user has a row in `public.profiles` with one role:

| Role | Can do |
| --- | --- |
| `owner` | Submit commands, approve or reject any task including critical ones, manage provisioning. |
| `approver` | Submit commands, approve or reject non-critical tasks. Cannot approve their own submissions. |
| `worker` | Claim queued tasks and report results for tasks it claimed. Cannot submit or approve. |

**Worker identity.** Each Windows worker has its own Auth user and a row in
`public.workers` linking that user to a worker record, with an `enabled` flag.
Disabling the row or the user immediately stops that worker from claiming tasks.
Workers authenticate with email and password (or, later, a dedicated credential
flow) and use short-lived access tokens that the worker refreshes.

Role checks are done in the database by `current_app_role()`,
`is_human_operator()` and `current_worker_id()`, which read `auth.uid()` from the
request JWT. Edge Functions forward the caller's JWT to Postgres rather than
using the service-role key, so the database always knows who is acting.

## 3. Command processing

1. The client calls `submit-command` with `{ "command": "..." }` and its JWT.
2. The function checks the caller is an owner or approver.
3. It sends the command to the LLM with a system prompt that asks for one JSON
   object matching the task schema and lists the allowed actions. The command is
   treated as data, which limits prompt-injection impact; validation is the real
   control.
4. The response is validated by `_shared/task_schema.ts`:
   - required fields and types,
   - no unexpected fields,
   - `action` matches the dotted-name format and is in the allow-list,
   - `args` satisfy the per-action rules,
   - `summary` length limits.
5. The function calls `create_task()`, which looks up the action in
   `action_catalog` and sets `risk_level` and `requires_approval` from there.
   Anything the model says about risk is ignored.
6. If the action requires approval the task starts as `pending_approval`;
   otherwise it starts as `queued`.

### Task JSON schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "ParsedTask",
  "type": "object",
  "additionalProperties": false,
  "required": ["schema_version", "action", "args", "summary"],
  "properties": {
    "schema_version": { "type": "string", "const": "1" },
    "action": { "type": "string", "pattern": "^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$" },
    "args": { "type": "object" },
    "summary": { "type": "string", "minLength": 1, "maxLength": 280 },
    "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
  }
}
```

Example parser output:

```json
{
  "schema_version": "1",
  "action": "system.ping",
  "args": { "message": "hello" },
  "summary": "Ping the Windows worker",
  "confidence": 0.94
}
```

**Provider-agnostic.** `_shared/llm.ts` calls an OpenAI-compatible
`/chat/completions` endpoint. The provider is chosen entirely by
`LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`, stored as Edge Function secrets.
Switching providers means changing those values. Providers with a different API
shape need a small adapter in that module.

## 4. Data model

| Table | Purpose |
| --- | --- |
| `profiles` | Maps an Auth user to a role (`owner`, `approver`, `worker`). |
| `workers` | Registered workers, linked to a worker profile, with `enabled` and `last_seen_at`. |
| `action_catalog` | Server-side allow-list of actions with `risk_level` and `requires_approval`. |
| `tasks` | One row per task: original command, action, args, risk, status, approval fields, claim and lease fields, result or error. |
| `task_history` | Append-only log of every status change: from/to status, actor, actor kind, note, timestamp. |

Indexes support the queue order (`status, priority desc, created_at`), lookups by
creator and claiming worker, and expired-lease scans.

### Status transitions

A trigger rejects any transition not listed here, and makes terminal tasks immutable.

| From | To | Who |
| --- | --- | --- |
| (new) | `pending_approval` or `queued` | `create_task()` |
| `pending_approval` | `approved` | owner / approver via `decide_task()` |
| `pending_approval` | `rejected` | owner / approver via `decide_task()` |
| `approved` | `queued` | `decide_task()`, same transaction |
| `queued` | `running` | worker via `claim_next_task()` |
| `running` | `succeeded` / `failed` | claiming worker via `report_task_result()` |
| `running` | `queued` | `claim_next_task()` when the lease expired |

A history trigger writes a `task_history` row on insert and on every status
change, recording `auth.uid()` as the actor.

## 5. Approval flow

Risk levels decide what needs a human:

| Risk | Default policy |
| --- | --- |
| `low` | No approval. Task goes straight to `queued`. |
| `medium` | Approval required from an owner or approver. |
| `high` | Approval required from an owner or approver. |
| `critical` | Approval required, and only an owner may decide. |

The policy for each action is stored in `action_catalog`, so it can be changed
without redeploying functions. Seeded actions `system.ping` and `system.info`
are low risk.

Approval sequence:

1. Task is `pending_approval`.
2. An approver calls `approve-task` with `decision: "approve"` or `"reject"`.
3. `decide_task()` checks the role, the critical-owner rule and the
   no-self-approval rule, and locks the task row.
4. Approve: `pending_approval -> approved -> queued`, recording `approved_by` and `approved_at`.
   Reject: `pending_approval -> rejected`, recording who, when and why. A reason is required.
5. Both decisions are written to `task_history`.

## 6. Windows worker

1. **Authenticate.** The worker signs in to Supabase Auth as its worker user with
   the anon key, and refreshes the token before it expires.
2. **Poll.** Every few seconds it calls the `claim_next_task` RPC. Polling is the
   baseline; Supabase Realtime can later wake the worker when a task becomes
   `queued`, with polling kept as a fallback.
3. **Claim atomically.** `claim_next_task()` verifies the caller is an enabled
   worker, requeues running tasks whose lease expired, then selects the next
   queued task ordered by priority and age with `FOR UPDATE SKIP LOCKED`. Two
   workers polling at the same time therefore never get the same task. The task
   becomes `running`, records `claimed_by`, and gets a lease expiry.
4. **Execute allow-listed actions only.** The worker looks up `action` in its
   local registry. Unknown actions fail the task. It never runs shell strings,
   scripts or code supplied in a task. The skeleton ships `system.ping` and
   `system.info`.
5. **Report.** The worker posts `succeeded` or `failed` with a result or error to
   `worker-report`, which calls `report_task_result()`. That function only accepts
   a report from the worker that claimed the task, while it is `running`.
6. **Leases.** If a worker dies mid-task, the lease expires and the task is
   requeued on a later claim. Long actions can call `extend_task_lease()`.
   Actions should be safe to run twice, because a requeued task may be retried.

## 7. Security

- **RLS everywhere.** Row Level Security is enabled on all tables. Owners and
  approvers can read tasks and history. A worker can read only tasks it claimed
  and their history. There are no insert, update or delete policies for clients,
  and table write grants are revoked, so writes only happen through the
  security-definer functions.
- **Least privilege.** Functions are revoked from `public` and `anon` and granted
  only to `authenticated`. Each function re-checks the caller's role.
- **Service-role key never on clients.** The service-role key bypasses RLS. It is
  not used by the Edge Functions in this scaffold, and must never be shipped to a
  browser, mobile app or the Windows worker. The worker refuses to start if it
  finds `SUPABASE_SERVICE_ROLE_KEY` in its environment.
- **Worker credentials.** Each worker has its own account so it can be disabled
  or rotated individually. Credentials live in a local `.env` readable only by
  the service account. The worker runs under a low-privilege Windows account.
- **LLM output is untrusted.** Schema validation, the action allow-list in both
  the function and the worker, and server-side risk policy limit what a bad or
  manipulated parse can do.
- **Audit trail.** `task_history` records every transition with actor and time,
  and a trigger blocks updates and deletes on it.
- **Separation of duties.** Approvers cannot approve tasks they submitted;
  critical tasks need an owner.

## 8. Open questions

- Which client will owners use to submit and approve (web, mobile, chat)?
- Should approvers be notified, and through which channel?
- Which worker actions are needed first, and what risk level does each get?
- Should task results be retained indefinitely or pruned after a period?
