-- JARVIS Core initial schema (Refs #1)
-- Tables: profiles, workers, action_catalog, tasks, task_history
-- Security: RLS on every table, least-privilege grants, security-definer RPCs
-- for state changes, atomic task claiming with FOR UPDATE SKIP LOCKED.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('owner', 'approver', 'worker');

create type public.risk_level as enum ('low', 'medium', 'high', 'critical');

-- Lifecycle:
--   pending_approval -> approved -> queued -> running -> succeeded | failed
--   pending_approval -> rejected
--   running -> queued            (lease expired, task released for retry)
--   low-risk tasks are inserted directly as 'queued'.
create type public.task_status as enum (
  'pending_approval',
  'approved',
  'rejected',
  'queued',
  'running',
  'succeeded',
  'failed'
);

create type public.actor_kind as enum ('user', 'worker', 'system');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per Supabase Auth user. Roles are assigned by an owner, never by the user.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Registered execution workers. Each worker is a Supabase Auth user with role 'worker'.
create table public.workers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null unique,
  enabled boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

-- Server-side allow-list of actions. Risk and approval policy live here, not in
-- the LLM output, so a model cannot downgrade the risk of an action.
create table public.action_catalog (
  action text primary key,
  description text not null,
  risk_level public.risk_level not null,
  requires_approval boolean not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint action_catalog_action_format check (action ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id),
  command_text text not null,
  action text not null references public.action_catalog (action),
  args jsonb not null default '{}'::jsonb,
  summary text,
  risk_level public.risk_level not null,
  requires_approval boolean not null,
  status public.task_status not null,
  priority integer not null default 0,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  rejected_by uuid references public.profiles (id),
  rejected_at timestamptz,
  rejection_reason text,
  claimed_by uuid references public.workers (id),
  claimed_at timestamptz,
  lease_expires_at timestamptz,
  attempts integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb,
  error text,
  parser_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_command_text_len check (char_length(command_text) between 1 and 4000),
  constraint tasks_args_is_object check (jsonb_typeof(args) = 'object')
);

-- Append-only audit trail of status changes.
create table public.task_history (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  from_status public.task_status,
  to_status public.task_status not null,
  actor_id uuid,
  actor_kind public.actor_kind not null default 'system',
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index tasks_queue_idx on public.tasks (status, priority desc, created_at asc);
create index tasks_created_by_idx on public.tasks (created_by);
create index tasks_claimed_by_idx on public.tasks (claimed_by);
create index tasks_lease_idx on public.tasks (lease_expires_at) where status = 'running';
create index task_history_task_idx on public.task_history (task_id, created_at);

-- ---------------------------------------------------------------------------
-- Role helpers (security definer so policies do not recurse into profiles RLS)
-- ---------------------------------------------------------------------------

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.is_human_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('owner', 'approver'), false);
$$;

create or replace function public.current_worker_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select w.id
  from public.workers w
  join public.profiles p on p.id = w.profile_id
  where w.profile_id = auth.uid()
    and p.role = 'worker'
    and w.enabled;
$$;

-- ---------------------------------------------------------------------------
-- Transition enforcement + audit trigger
-- ---------------------------------------------------------------------------

create or replace function public.enforce_task_transition()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('pending_approval', 'queued') then
      raise exception 'new tasks must start as pending_approval or queued (got %)', new.status;
    end if;
    if new.status = 'pending_approval' and not new.requires_approval then
      raise exception 'pending_approval requires requires_approval = true';
    end if;
    if new.status = 'queued' and new.requires_approval then
      raise exception 'tasks that require approval cannot start as queued';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'pending_approval' and new.status in ('approved', 'rejected'))
      or (old.status = 'approved' and new.status = 'queued')
      or (old.status = 'queued' and new.status = 'running')
      or (old.status = 'running' and new.status in ('succeeded', 'failed', 'queued'))
    ) then
      raise exception 'illegal task status transition: % -> %', old.status, new.status;
    end if;
  end if;

  -- Terminal tasks are immutable.
  if old.status in ('rejected', 'succeeded', 'failed') then
    raise exception 'task % is terminal (%) and cannot be modified', old.id, old.status;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.record_task_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind public.actor_kind;
  v_note text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  v_kind := case
    when auth.uid() is null then 'system'
    when public.current_app_role() = 'worker' then 'worker'
    else 'user'
  end;

  v_note := nullif(current_setting('jarvis.history_note', true), '');

  insert into public.task_history (task_id, from_status, to_status, actor_id, actor_kind, note)
  values (
    new.id,
    case when tg_op = 'INSERT' then null else old.status end,
    new.status,
    auth.uid(),
    v_kind,
    v_note
  );

  return new;
end;
$$;

create trigger tasks_enforce_transition
  before insert or update on public.tasks
  for each row execute function public.enforce_task_transition();

create trigger tasks_record_history
  after insert or update on public.tasks
  for each row execute function public.record_task_history();

-- History is append-only, even for privileged roles going through normal DML.
create or replace function public.forbid_history_mutation()
returns trigger
language plpgsql
as $$
begin
  -- Allow the cascade delete that happens when a task row itself is deleted
  -- (nested trigger depth > 1); block direct updates and deletes.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'task_history is append-only';
end;
$$;

create trigger task_history_no_update
  before update or delete on public.task_history
  for each row execute function public.forbid_history_mutation();

-- ---------------------------------------------------------------------------
-- Task creation: risk and approval come from the action catalog
-- ---------------------------------------------------------------------------

create or replace function public.create_task(
  p_command_text text,
  p_action text,
  p_args jsonb default '{}'::jsonb,
  p_summary text default null,
  p_parser_meta jsonb default '{}'::jsonb
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action public.action_catalog;
  v_task public.tasks;
begin
  if not public.is_human_operator() then
    raise exception 'only owners and approvers can submit commands' using errcode = '42501';
  end if;

  select * into v_action
  from public.action_catalog
  where action = p_action and enabled;

  if not found then
    raise exception 'action % is not allow-listed', p_action using errcode = '22023';
  end if;

  perform set_config('jarvis.history_note', 'created from command', true);

  insert into public.tasks (
    created_by, command_text, action, args, summary,
    risk_level, requires_approval, status, parser_meta
  ) values (
    auth.uid(),
    p_command_text,
    v_action.action,
    coalesce(p_args, '{}'::jsonb),
    p_summary,
    v_action.risk_level,
    v_action.requires_approval,
    case when v_action.requires_approval then 'pending_approval'::public.task_status
         else 'queued'::public.task_status end,
    coalesce(p_parser_meta, '{}'::jsonb)
  )
  returning * into v_task;

  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Approval: pending_approval -> approved -> queued, or -> rejected
-- ---------------------------------------------------------------------------

create or replace function public.decide_task(
  p_task_id uuid,
  p_decision text,
  p_reason text default null
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role := public.current_app_role();
  v_task public.tasks;
begin
  if v_role is null or v_role not in ('owner', 'approver') then
    raise exception 'only owners and approvers can decide tasks' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'decision must be approve or reject' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task not found' using errcode = 'P0002';
  end if;

  if v_task.status <> 'pending_approval' then
    raise exception 'task is %, not pending_approval', v_task.status using errcode = '22023';
  end if;

  -- Critical actions need the owner.
  if v_task.risk_level = 'critical' and v_role <> 'owner' then
    raise exception 'critical tasks can only be decided by an owner' using errcode = '42501';
  end if;

  -- Separation of duties: the submitter cannot approve their own task unless owner.
  if p_decision = 'approve' and v_task.created_by = auth.uid() and v_role <> 'owner' then
    raise exception 'approvers cannot approve their own submissions' using errcode = '42501';
  end if;

  if p_decision = 'reject' then
    perform set_config('jarvis.history_note', coalesce(p_reason, 'rejected'), true);
    update public.tasks
      set status = 'rejected',
          rejected_by = auth.uid(),
          rejected_at = now(),
          rejection_reason = p_reason
      where id = p_task_id
      returning * into v_task;
    return v_task;
  end if;

  perform set_config('jarvis.history_note', coalesce(p_reason, 'approved'), true);
  update public.tasks
    set status = 'approved',
        approved_by = auth.uid(),
        approved_at = now()
    where id = p_task_id;

  perform set_config('jarvis.history_note', 'queued for worker', true);
  update public.tasks
    set status = 'queued'
    where id = p_task_id
    returning * into v_task;

  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Atomic claim for workers
-- ---------------------------------------------------------------------------

create or replace function public.claim_next_task(p_lease_seconds integer default 300)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid := public.current_worker_id();
  v_task public.tasks;
  v_expired record;
begin
  if v_worker_id is null then
    raise exception 'caller is not an enabled worker' using errcode = '42501';
  end if;

  if p_lease_seconds is null or p_lease_seconds < 30 or p_lease_seconds > 3600 then
    raise exception 'lease seconds must be between 30 and 3600' using errcode = '22023';
  end if;

  update public.workers set last_seen_at = now() where id = v_worker_id;

  -- Release tasks whose worker lease expired so another worker can retry them.
  for v_expired in
    select id from public.tasks
    where status = 'running' and lease_expires_at < now()
    for update skip locked
  loop
    perform set_config('jarvis.history_note', 'lease expired, requeued', true);
    update public.tasks
      set status = 'queued',
          claimed_by = null,
          claimed_at = null,
          lease_expires_at = null,
          started_at = null
      where id = v_expired.id;
  end loop;

  select t.* into v_task
  from public.tasks t
  where t.status = 'queued'
  order by t.priority desc, t.created_at asc
  for update skip locked
  limit 1;

  if not found then
    return null;
  end if;

  perform set_config('jarvis.history_note', 'claimed by worker', true);
  update public.tasks
    set status = 'running',
        claimed_by = v_worker_id,
        claimed_at = now(),
        started_at = now(),
        lease_expires_at = now() + make_interval(secs => p_lease_seconds),
        attempts = attempts + 1
    where id = v_task.id
    returning * into v_task;

  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Worker result reporting
-- ---------------------------------------------------------------------------

create or replace function public.report_task_result(
  p_task_id uuid,
  p_status text,
  p_result jsonb default null,
  p_error text default null
)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid := public.current_worker_id();
  v_task public.tasks;
begin
  if v_worker_id is null then
    raise exception 'caller is not an enabled worker' using errcode = '42501';
  end if;

  if p_status not in ('succeeded', 'failed') then
    raise exception 'status must be succeeded or failed' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task not found' using errcode = 'P0002';
  end if;

  if v_task.status <> 'running' or v_task.claimed_by is distinct from v_worker_id then
    raise exception 'task is not running on this worker' using errcode = '42501';
  end if;

  perform set_config('jarvis.history_note', coalesce(p_error, p_status), true);
  update public.tasks
    set status = p_status::public.task_status,
        result = p_result,
        error = case when p_status = 'failed' then coalesce(p_error, 'worker reported failure') else null end,
        finished_at = now(),
        lease_expires_at = null
    where id = p_task_id
    returning * into v_task;

  update public.workers set last_seen_at = now() where id = v_worker_id;

  return v_task;
end;
$$;

-- Optional heartbeat so a long action can extend its lease.
create or replace function public.extend_task_lease(p_task_id uuid, p_lease_seconds integer default 300)
returns public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid := public.current_worker_id();
  v_task public.tasks;
begin
  if v_worker_id is null then
    raise exception 'caller is not an enabled worker' using errcode = '42501';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 30 or p_lease_seconds > 3600 then
    raise exception 'lease seconds must be between 30 and 3600' using errcode = '22023';
  end if;

  update public.tasks
    set lease_expires_at = now() + make_interval(secs => p_lease_seconds)
    where id = p_task_id
      and status = 'running'
      and claimed_by = v_worker_id
    returning * into v_task;

  if not found then
    raise exception 'task is not running on this worker' using errcode = '42501';
  end if;
  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.workers enable row level security;
alter table public.action_catalog enable row level security;
alter table public.tasks enable row level security;
alter table public.task_history enable row level security;

-- Profiles: read your own; operators can read all.
create policy profiles_select_self_or_operator on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_human_operator());

-- Workers registry: a worker sees its own row; operators see all.
create policy workers_select_self_or_operator on public.workers
  for select to authenticated
  using (profile_id = auth.uid() or public.is_human_operator());

-- Action catalog: any signed-in identity may read the allow-list.
create policy action_catalog_select_authenticated on public.action_catalog
  for select to authenticated
  using (true);

-- Tasks: operators see all; workers see only tasks they claimed.
create policy tasks_select_operator on public.tasks
  for select to authenticated
  using (public.is_human_operator());

create policy tasks_select_claimed_by_worker on public.tasks
  for select to authenticated
  using (claimed_by is not null and claimed_by = public.current_worker_id());

-- History: operators see all; workers see history of tasks they claimed.
create policy task_history_select_operator on public.task_history
  for select to authenticated
  using (public.is_human_operator());

create policy task_history_select_worker on public.task_history
  for select to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_history.task_id
        and t.claimed_by = public.current_worker_id()
    )
  );

-- No INSERT/UPDATE/DELETE policies: clients cannot write tables directly.
-- All state changes go through the security-definer functions above.

-- ---------------------------------------------------------------------------
-- Grants: least privilege
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.workers, public.action_catalog, public.tasks, public.task_history from anon, authenticated;
grant select on public.profiles, public.workers, public.action_catalog, public.tasks, public.task_history to authenticated;

revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_human_operator() from public, anon;
revoke all on function public.current_worker_id() from public, anon;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_human_operator() to authenticated;
grant execute on function public.current_worker_id() to authenticated;

revoke all on function public.create_task(text, text, jsonb, text, jsonb) from public, anon;
revoke all on function public.decide_task(uuid, text, text) from public, anon;
revoke all on function public.claim_next_task(integer) from public, anon;
revoke all on function public.report_task_result(uuid, text, jsonb, text) from public, anon;
revoke all on function public.extend_task_lease(uuid, integer) from public, anon;

grant execute on function public.create_task(text, text, jsonb, text, jsonb) to authenticated;
grant execute on function public.decide_task(uuid, text, text) to authenticated;
grant execute on function public.claim_next_task(integer) to authenticated;
grant execute on function public.report_task_result(uuid, text, jsonb, text) to authenticated;
grant execute on function public.extend_task_lease(uuid, integer) to authenticated;

-- Trigger functions are not callable by clients.
revoke all on function public.enforce_task_transition() from public, anon, authenticated;
revoke all on function public.record_task_history() from public, anon, authenticated;
revoke all on function public.forbid_history_mutation() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seed: safe example actions (both low risk, no approval needed)
-- ---------------------------------------------------------------------------

insert into public.action_catalog (action, description, risk_level, requires_approval) values
  ('system.ping', 'Health check. The worker replies with pong and a timestamp.', 'low', false),
  ('system.info', 'Report basic, non-sensitive host info: OS, hostname, Python version.', 'low', false);

-- Provisioning (run manually as an admin, after creating the Auth users):
--   insert into public.profiles (id, role, display_name) values ('<auth-user-uuid>', 'owner', 'Owner');
--   insert into public.profiles (id, role, display_name) values ('<auth-user-uuid>', 'worker', 'Windows worker 1');
--   insert into public.workers (profile_id, name) values ('<worker-auth-user-uuid>', 'windows-worker-1');
