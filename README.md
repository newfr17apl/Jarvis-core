# JARVIS Core

JARVIS Core is a central AI assistant and automation system. A person gives it a
command in plain language. JARVIS turns that command into a structured task,
holds risky tasks for human approval, and hands approved tasks to a Windows
worker that runs only actions it has been explicitly allowed to run. Every step
is recorded.

This repository is the starting point for [issue #1](https://github.com/newfr17apl/Jarvis-core/issues/1). It contains
the design, the database schema, Edge Function stubs and a worker skeleton. It is
not production-ready yet; see the roadmap.

## Goals

- **Secure authentication.** Every caller is a Supabase Auth user with a role: owner, approver or worker.
- **Command processing.** An LLM converts natural language into a structured task that is validated against a fixed schema and an action allow-list.
- **Task management.** Tasks, their status and their full history live in Supabase Postgres.
- **Approval system.** Human-in-the-loop approval for anything above low risk, with stricter rules for critical actions.
- **Windows worker integration.** A Windows worker authenticates, claims queued tasks atomically, executes allow-listed actions and reports results.

## Architecture

```mermaid
flowchart LR
    U[Owner / Approver<br/>client app] -- "JWT" --> SC[Edge Function<br/>submit-command]
    SC -- "command text" --> LLM[LLM provider<br/>OpenAI-compatible API]
    LLM -- "structured task JSON" --> SC
    SC -- "validate schema + allow-list" --> DB[(Supabase Postgres<br/>tasks, task_history,<br/>action_catalog)]
    A[Owner / Approver] -- "approve / reject" --> AT[Edge Function<br/>approve-task]
    AT --> DB
    W[Windows worker] -- "worker login" --> AUTH[Supabase Auth]
    W -- "claim_next_task RPC" --> DB
    W -- "result" --> WR[Edge Function<br/>worker-report]
    WR --> DB
    DB -- "status change trigger" --> H[(task_history<br/>append-only audit)]
```

Task lifecycle:

```mermaid
stateDiagram-v2
    [*] --> pending_approval: risk needs approval
    [*] --> queued: low risk
    pending_approval --> approved: approver / owner
    pending_approval --> rejected
    approved --> queued
    queued --> running: worker claims (SKIP LOCKED)
    running --> succeeded
    running --> failed
    running --> queued: lease expired
    rejected --> [*]
    succeeded --> [*]
    failed --> [*]
```

More detail is in [docs/architecture.md](docs/architecture.md).

## Tech stack

| Layer | Choice |
| --- | --- |
| Backend | Supabase: Postgres, Auth, Row Level Security, Edge Functions (Deno/TypeScript) |
| Command parser | Any OpenAI-compatible chat completions API, configured by environment variables |
| Worker | Python 3.11+ on Windows, using `requests` |
| Local development | Supabase CLI (Docker) |

## Repository layout

```
.
├── README.md
├── docs/
│   └── architecture.md
├── supabase/
│   ├── config.toml                         # Supabase CLI local config (placeholder)
│   ├── migrations/
│   │   └── 20270101000000_jarvis_core_init.sql
│   └── functions/
│       ├── _shared/
│       │   ├── task_schema.ts              # task JSON schema + validation
│       │   ├── llm.ts                      # provider-agnostic parser call
│       │   ├── http.ts
│       │   └── supabase.ts
│       ├── submit-command/index.ts
│       ├── approve-task/index.ts
│       └── worker-report/index.ts
├── worker/
│   ├── README.md                           # Windows setup and service notes
│   ├── requirements.txt
│   └── jarvis_worker/
├── .env.example
└── .gitignore
```

## Phased goals and roadmap

**Phase 1: Foundation (this scaffold)**
- Schema with roles, tasks, action allow-list and append-only history.
- RLS policies and security-definer functions for creating, deciding, claiming and reporting tasks.
- Edge Function stubs for submit, approve and report.
- Worker skeleton with two safe actions.

**Phase 2: Working end-to-end loop**
- Apply and test the migration locally; add SQL tests for transitions, RLS and concurrent claims.
- Connect a real LLM provider and tune the parser prompt.
- Run the worker on a Windows machine against the local or hosted project.
- Minimal approval UI or CLI for owners and approvers.

**Phase 3: More capability**
- Additional allow-listed worker actions, each with argument validation and a risk level.
- Supabase Realtime notifications so workers and approvers react without polling.
- Lease heartbeats for long-running actions, retries and dead-letter handling.
- Notifications when a task needs approval or finishes.

**Phase 4: Hardening and operations**
- Multi-factor authentication for owners and approvers.
- Secret rotation, monitoring, alerting and audit exports.
- Rate limiting and abuse protection on command submission.

## Setup

### Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/cli)
- Docker, for the local Supabase stack
- Python 3.11+ for the worker
- Deno, optional, for checking the Edge Functions locally

### 1. Environment

```bash
cp .env.example .env
```

Fill in values from your own Supabase project or from `supabase start` output.
`.env.example` contains placeholder names only. Never commit `.env`.

### 2. Local Supabase

```bash
supabase start          # starts local Postgres, Auth, Studio and Edge Runtime
supabase db reset       # applies supabase/migrations
```

To use a hosted project instead:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Then create the Auth users and assign roles. Public sign-up is disabled in
`supabase/config.toml`. Provisioning SQL is at the end of the migration.

### 3. Edge Functions

Set the parser secrets (values come from your `.env`, never from source):

```bash
supabase secrets set LLM_BASE_URL=... LLM_API_KEY=... LLM_MODEL=...
```

Run locally:

```bash
supabase functions serve --env-file .env
```

Deploy:

```bash
supabase functions deploy submit-command
supabase functions deploy approve-task
supabase functions deploy worker-report
```

All three functions require a valid user JWT (`verify_jwt = true`).

Example calls:

```bash
curl -X POST "$SUPABASE_URL/functions/v1/submit-command" \
  -H "Authorization: Bearer $USER_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"command": "ping the windows worker"}'

curl -X POST "$SUPABASE_URL/functions/v1/approve-task" \
  -H "Authorization: Bearer $USER_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"task_id": "<task-uuid>", "decision": "approve"}'
```

### 4. Windows worker

See [worker/README.md](worker/README.md). In short, from PowerShell:

```powershell
cd worker
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item ..\.env.example .\.env   # then fill in worker settings
py -m jarvis_worker
```

The worker uses the anon key and its own worker login. The service-role key must
never be placed on the worker or in any client.

## Security principles

- Row Level Security is enabled on every table, and clients have no direct write access.
- State changes go through database functions that check the caller's role.
- Risk level and approval requirements come from the server-side action catalog, not from the LLM.
- The worker executes only actions in its local registry.
- The service-role key stays server-side.
- `task_history` is append-only.

## Status

Scaffold only. The migration and functions have not yet been run against a
Supabase project.
