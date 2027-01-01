# JARVIS Core Windows worker

A small Python process that signs in as a dedicated worker user, claims approved
and queued tasks from Supabase one at a time, runs only allow-listed actions, and
reports the result back through the `worker-report` Edge Function.

## Files

| File | Purpose |
| --- | --- |
| `jarvis_worker/config.py` | Loads and validates settings from the environment / `.env`. Refuses to start if `SUPABASE_SERVICE_ROLE_KEY` is present. |
| `jarvis_worker/client.py` | Supabase Auth sign-in and refresh, `claim_next_task` RPC, result reporting. |
| `jarvis_worker/actions.py` | Action registry. Ships `system.ping` and `system.info`. |
| `jarvis_worker/__main__.py` | Polling loop with backoff and graceful shutdown. |

## Setup on Windows

1. Install Python 3.11 or newer from python.org (tick "Add python.exe to PATH").
2. Open PowerShell in the repository root and create a virtual environment:

   ```powershell
   cd worker
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

3. Copy the environment template and fill in the worker values:

   ```powershell
   Copy-Item ..\.env.example .\.env
   notepad .\.env
   ```

   Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `WORKER_EMAIL` and `WORKER_PASSWORD`.
   Do **not** put the service-role key on the worker machine.

4. Make sure the worker's Auth user has a `profiles` row with role `worker` and a
   row in `workers` (see the provisioning notes at the end of the migration).

5. Run it:

   ```powershell
   py -m jarvis_worker
   ```

   Stop with Ctrl+C. The worker finishes the current task before exiting.

## Running as a Windows service

For unattended operation, run the worker as a service with a wrapper such as
NSSM (Non-Sucking Service Manager) or WinSW:

- Application: `<repo>\worker\.venv\Scripts\python.exe`
- Arguments: `-m jarvis_worker`
- Startup directory: `<repo>\worker`
- Run the service under a dedicated low-privilege Windows account, not an administrator.
- Keep `.env` readable only by that account (restrict the file ACL).
- Configure the service to restart on failure, and send stdout/stderr to a log file with rotation.

Windows Task Scheduler ("At startup", "Run whether user is logged on or not") is a
lighter alternative if you do not need service management.

## Adding an action

1. Add a handler in `actions.py` and register it in `REGISTRY`.
2. Add the action to `public.action_catalog` in a new migration, with its risk level and whether it needs approval.
3. Add argument validation for it in `supabase/functions/_shared/task_schema.ts`.

Prefer narrow, parameterised actions (for example "open this allow-listed app")
over anything that accepts arbitrary commands or paths.
