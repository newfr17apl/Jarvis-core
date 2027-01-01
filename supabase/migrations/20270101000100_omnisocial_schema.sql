-- OmniSocial AI: unified social media dashboard schema extension
-- Builds on 20270101000000_jarvis_core_init.sql (profiles, tasks, approvals, workers, action_catalog).
--
-- Security model:
--   * Client-facing tables (connected_accounts, posts, post_variants, analytics_snapshots,
--     revenue_entries) are protected by RLS using public.is_human_operator() (owner/approver).
--   * OAuth tokens / API credentials are NEVER stored in connected_accounts or readable by
--     clients. They belong in Supabase Vault (vault.secrets) referenced by vault_secret_id
--     in public.account_credentials, which has RLS enabled with ZERO client policies
--     (accessible only to service_role / server-side jobs).

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.social_platform as enum (
  'x',
  'youtube',
  'instagram',
  'snapchat',
  'facebook'
);

create type public.account_status as enum (
  'connected',
  'disconnected',
  'pending',
  'error'
);

create type public.post_status as enum (
  'draft',
  'pending_approval',
  'scheduled',
  'publishing',
  'published',
  'partial',
  'failed',
  'rejected'
);

create type public.variant_status as enum (
  'draft',
  'pending_approval',
  'queued',
  'publishing',
  'published',
  'failed',
  'rejected'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  platform public.social_platform not null,
  handle text not null,
  display_name text not null,
  external_account_id text,
  avatar_url text,
  profile_url text,
  status public.account_status not null default 'disconnected',
  scopes text[] not null default '{}',
  token_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint connected_accounts_platform_handle_uniq unique (owner_id, platform, handle)
);

-- Server-only credential reference table.
-- Prefer Supabase Vault (vault.secrets) and store only vault_secret_id here.
-- If Vault is unavailable in a local dev instance, encrypted_payload holds
-- pgcrypto/KMS ciphertext decrypted only on trusted server/worker infrastructure.
-- RLS is enabled with NO policies for anon or authenticated: clients can never read or write it.
create table public.account_credentials (
  account_id uuid primary key references public.connected_accounts (id) on delete cascade,
  vault_secret_id uuid,
  encrypted_payload bytea,
  key_version text not null default 'v1',
  rotated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_credentials_has_secret check (
    vault_secret_id is not null or encrypted_payload is not null
  )
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id),
  title text,
  base_caption text not null,
  media_urls jsonb not null default '[]'::jsonb,
  target_platforms public.social_platform[] not null,
  tone text not null default 'strategic',
  status public.post_status not null default 'draft',
  scheduled_for timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_base_caption_len check (char_length(base_caption) between 1 and 5000),
  constraint posts_media_urls_is_array check (jsonb_typeof(media_urls) = 'array')
);

create table public.post_variants (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  account_id uuid references public.connected_accounts (id) on delete set null,
  platform public.social_platform not null,
  caption text not null,
  hashtags text[] not null default '{}',
  tone text,
  metadata jsonb not null default '{}'::jsonb,
  status public.variant_status not null default 'draft',
  task_id uuid references public.tasks (id) on delete set null,
  external_post_id text,
  external_url text,
  published_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint post_variants_post_platform_uniq unique (post_id, platform)
);

create table public.analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.connected_accounts (id) on delete cascade,
  platform public.social_platform not null,
  snapshot_date date not null,
  followers bigint not null default 0,
  views bigint not null default 0,
  impressions bigint not null default 0,
  engagement_rate numeric(6, 3) not null default 0,
  top_posts jsonb not null default '[]'::jsonb,
  trending_topics jsonb not null default '[]'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  constraint analytics_snapshots_account_date_uniq unique (account_id, snapshot_date)
);

create table public.revenue_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.connected_accounts (id) on delete cascade,
  platform public.social_platform not null,
  entry_date date not null,
  revenue_source text not null,
  amount_usd numeric(12, 2) not null default 0,
  currency text not null default 'USD',
  is_estimated boolean not null default true,
  is_demo boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  constraint revenue_entries_amount_nonneg check (amount_usd >= 0)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index connected_accounts_owner_platform_idx
  on public.connected_accounts (owner_id, platform);

create index posts_created_by_status_idx
  on public.posts (created_by, status, created_at desc);

create index post_variants_post_idx
  on public.post_variants (post_id, platform);

create index post_variants_task_idx
  on public.post_variants (task_id) where task_id is not null;

create index analytics_snapshots_account_date_idx
  on public.analytics_snapshots (account_id, snapshot_date desc);

create index analytics_snapshots_platform_date_idx
  on public.analytics_snapshots (platform, snapshot_date desc);

create index revenue_entries_platform_date_idx
  on public.revenue_entries (platform, entry_date desc);

create index revenue_entries_account_date_idx
  on public.revenue_entries (account_id, entry_date desc);

-- ---------------------------------------------------------------------------
-- Triggers for updated_at
-- ---------------------------------------------------------------------------

create trigger connected_accounts_touch_updated_at
  before update on public.connected_accounts
  for each row execute function public.touch_updated_at();

create trigger account_credentials_touch_updated_at
  before update on public.account_credentials
  for each row execute function public.touch_updated_at();

create trigger posts_touch_updated_at
  before update on public.posts
  for each row execute function public.touch_updated_at();

create trigger post_variants_touch_updated_at
  before update on public.post_variants
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (consistent with JARVIS Core)
-- ---------------------------------------------------------------------------

alter table public.connected_accounts enable row level security;
alter table public.account_credentials enable row level security;
alter table public.posts enable row level security;
alter table public.post_variants enable row level security;
alter table public.analytics_snapshots enable row level security;
alter table public.revenue_entries enable row level security;

-- connected_accounts: human operators read/manage; workers can read non-secret metadata
create policy connected_accounts_select_operators
  on public.connected_accounts for select to authenticated
  using (public.is_human_operator() or public.current_worker_id() is not null);

create policy connected_accounts_insert_operators
  on public.connected_accounts for insert to authenticated
  with check (public.is_human_operator() and owner_id = auth.uid());

create policy connected_accounts_update_operators
  on public.connected_accounts for update to authenticated
  using (public.is_human_operator())
  with check (public.is_human_operator());

create policy connected_accounts_delete_owner
  on public.connected_accounts for delete to authenticated
  using (public.current_app_role() = 'owner');

-- account_credentials: NO policies for anon or authenticated.
-- Only service_role or Vault-backed server functions can access credentials.
revoke all on public.account_credentials from public, anon, authenticated;

-- posts: human operators read/manage
create policy posts_select_operators
  on public.posts for select to authenticated
  using (public.is_human_operator());

create policy posts_insert_operators
  on public.posts for insert to authenticated
  with check (public.is_human_operator() and created_by = auth.uid());

create policy posts_update_operators
  on public.posts for update to authenticated
  using (public.is_human_operator())
  with check (public.is_human_operator());

-- post_variants: human operators read/manage; workers can read variants tied to their claimed tasks
create policy post_variants_select_operators_or_worker
  on public.post_variants for select to authenticated
  using (
    public.is_human_operator()
    or exists (
      select 1 from public.tasks t
      where t.id = post_variants.task_id
        and t.claimed_by = public.current_worker_id()
    )
  );

create policy post_variants_insert_operators
  on public.post_variants for insert to authenticated
  with check (public.is_human_operator());

create policy post_variants_update_operators
  on public.post_variants for update to authenticated
  using (public.is_human_operator())
  with check (public.is_human_operator());

-- analytics_snapshots: human operators read/insert
create policy analytics_snapshots_select_operators
  on public.analytics_snapshots for select to authenticated
  using (public.is_human_operator());

create policy analytics_snapshots_insert_operators
  on public.analytics_snapshots for insert to authenticated
  with check (public.is_human_operator());

-- revenue_entries: human operators read/insert
create policy revenue_entries_select_operators
  on public.revenue_entries for select to authenticated
  using (public.is_human_operator());

create policy revenue_entries_insert_operators
  on public.revenue_entries for insert to authenticated
  with check (public.is_human_operator());

-- ---------------------------------------------------------------------------
-- Action catalog additions (all social actions require owner/approver approval)
-- ---------------------------------------------------------------------------

insert into public.action_catalog (action, description, risk_level, requires_approval) values
  ('social.publish_post', 'Publish an approved post variant to a connected social media platform.', 'high', true),
  ('social.delete_post', 'Delete a published post from a connected social media platform (owner only).', 'critical', true),
  ('social.update_account', 'Update connected social account profile or settings (owner only).', 'critical', true)
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Helper RPC: create one JARVIS approval task per post_variant
-- ---------------------------------------------------------------------------

create or replace function public.create_social_publish_tasks(p_post_id uuid)
returns setof public.tasks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post public.posts;
  v_variant public.post_variants;
  v_task public.tasks;
begin
  if not public.is_human_operator() then
    raise exception 'only owners and approvers can submit social posts' using errcode = '42501';
  end if;

  select * into v_post from public.posts where id = p_post_id;
  if not found then
    raise exception 'post % not found', p_post_id using errcode = 'P0002';
  end if;

  for v_variant in
    select * from public.post_variants
    where post_id = p_post_id and task_id is null
    order by platform
  loop
    select * into v_task from public.create_task(
      p_command_text := format('Publish OmniSocial post %s to %s', p_post_id, v_variant.platform),
      p_action := 'social.publish_post',
      p_args := jsonb_build_object(
        'post_id', p_post_id,
        'variant_id', v_variant.id,
        'account_id', v_variant.account_id,
        'platform', v_variant.platform,
        'title', coalesce(v_post.title, ''),
        'caption', v_variant.caption,
        'hashtags', v_variant.hashtags,
        'media_urls', v_post.media_urls
      ),
      p_summary := left(format('[%s] %s', upper(v_variant.platform::text), v_variant.caption), 280),
      p_parser_meta := jsonb_build_object('source', 'omnisocial-dashboard', 'post_id', p_post_id)
    );

    update public.post_variants
    set task_id = v_task.id,
        status = 'pending_approval'
    where id = v_variant.id;

    return next v_task;
  end loop;

  update public.posts
  set status = 'pending_approval'
  where id = p_post_id;

  return;
end;
$$;

revoke all on function public.create_social_publish_tasks(uuid) from public, anon;
grant execute on function public.create_social_publish_tasks(uuid) to authenticated;
