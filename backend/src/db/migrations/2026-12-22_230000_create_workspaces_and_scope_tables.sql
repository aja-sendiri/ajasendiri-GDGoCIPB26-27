-- @up
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  slug text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_workspaces_owner_default
  on public.workspaces (owner_id)
  where is_default = true;

create index if not exists idx_workspaces_owner_created
  on public.workspaces (owner_id, created_at asc);

drop trigger if exists trg_workspaces_updated_at on public.workspaces;
create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspaces to service_role;

alter table public.workspaces enable row level security;

drop policy if exists "workspaces_select_own" on public.workspaces;
create policy "workspaces_select_own" on public.workspaces
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "workspaces_insert_own" on public.workspaces;
create policy "workspaces_insert_own" on public.workspaces
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "workspaces_update_own" on public.workspaces;
create policy "workspaces_update_own" on public.workspaces
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "workspaces_delete_own" on public.workspaces;
create policy "workspaces_delete_own" on public.workspaces
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

alter table public.contacts add column if not exists workspace_id uuid;
alter table public.products add column if not exists workspace_id uuid;
alter table public.action_drafts add column if not exists workspace_id uuid;
alter table public.transactions add column if not exists workspace_id uuid;
alter table public.stock_movements add column if not exists workspace_id uuid;
alter table public.notifications add column if not exists workspace_id uuid;
alter table public.audit_logs add column if not exists workspace_id uuid;
alter table public.conversations add column if not exists workspace_id uuid;
alter table public.chat_messages add column if not exists workspace_id uuid;
alter table public.agent_runs add column if not exists workspace_id uuid;
alter table public.agent_run_events add column if not exists workspace_id uuid;
alter table public.tool_calls add column if not exists workspace_id uuid;
alter table public.job_queue add column if not exists workspace_id uuid;

insert into public.workspaces (owner_id, name, slug, is_default)
select
  u.id,
  coalesce(nullif(left(trim(p.business_name), 80), ''), 'Workspace Utama'),
  'workspace-utama',
  true
from auth.users u
left join public.profiles p on p.id = u.id
on conflict (owner_id) where is_default = true do nothing;

update public.contacts t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.products t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.action_drafts t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.transactions t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.stock_movements t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.notifications t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.audit_logs t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.conversations t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.chat_messages t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.agent_runs t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.agent_run_events t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.tool_calls t
set workspace_id = w.id
from public.workspaces w
where t.workspace_id is null
  and w.owner_id = t.user_id
  and w.is_default = true;

update public.context_files cf
set workspace_id = w.id
from public.workspaces w
where w.owner_id = cf.user_id
  and w.is_default = true
  and (
    cf.workspace_id is null
    or not exists (
      select 1
      from public.workspaces existing_ws
      where existing_ws.id = cf.workspace_id
        and existing_ws.owner_id = cf.user_id
    )
  );

update public.job_queue jq
set workspace_id = w.id
from public.workspaces w
where jq.workspace_id is null
  and jq.payload ? 'user_id'
  and (jq.payload ->> 'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and w.owner_id = (jq.payload ->> 'user_id')::uuid
  and w.is_default = true;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contacts_workspace_id_fkey') then
    alter table public.contacts
      add constraint contacts_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_workspace_id_fkey') then
    alter table public.products
      add constraint products_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'action_drafts_workspace_id_fkey') then
    alter table public.action_drafts
      add constraint action_drafts_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transactions_workspace_id_fkey') then
    alter table public.transactions
      add constraint transactions_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stock_movements_workspace_id_fkey') then
    alter table public.stock_movements
      add constraint stock_movements_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'notifications_workspace_id_fkey') then
    alter table public.notifications
      add constraint notifications_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'audit_logs_workspace_id_fkey') then
    alter table public.audit_logs
      add constraint audit_logs_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'conversations_workspace_id_fkey') then
    alter table public.conversations
      add constraint conversations_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_messages_workspace_id_fkey') then
    alter table public.chat_messages
      add constraint chat_messages_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agent_runs_workspace_id_fkey') then
    alter table public.agent_runs
      add constraint agent_runs_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'agent_run_events_workspace_id_fkey') then
    alter table public.agent_run_events
      add constraint agent_run_events_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tool_calls_workspace_id_fkey') then
    alter table public.tool_calls
      add constraint tool_calls_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'context_files_workspace_id_fkey') then
    alter table public.context_files
      add constraint context_files_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'job_queue_workspace_id_fkey') then
    alter table public.job_queue
      add constraint job_queue_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
end $$;

alter table public.contacts alter column workspace_id set not null;
alter table public.products alter column workspace_id set not null;
alter table public.action_drafts alter column workspace_id set not null;
alter table public.transactions alter column workspace_id set not null;
alter table public.stock_movements alter column workspace_id set not null;
alter table public.notifications alter column workspace_id set not null;
alter table public.audit_logs alter column workspace_id set not null;
alter table public.conversations alter column workspace_id set not null;
alter table public.chat_messages alter column workspace_id set not null;
alter table public.agent_runs alter column workspace_id set not null;
alter table public.agent_run_events alter column workspace_id set not null;
alter table public.tool_calls alter column workspace_id set not null;
alter table public.context_files alter column workspace_id set not null;

drop index if exists public.uq_products_user_sku;
create unique index if not exists uq_products_workspace_sku
  on public.products (workspace_id, sku)
  where sku is not null;

alter table public.action_drafts
  drop constraint if exists uq_action_drafts_user_idempotency;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'uq_action_drafts_workspace_idempotency') then
    alter table public.action_drafts
      add constraint uq_action_drafts_workspace_idempotency unique (workspace_id, idempotency_key);
  end if;
end $$;

drop index if exists public.uq_chat_messages_user_idempotency;
create unique index if not exists uq_chat_messages_workspace_idempotency
  on public.chat_messages (workspace_id, idempotency_key)
  where idempotency_key is not null;

alter table public.agent_runs
  drop constraint if exists uq_agent_runs_user_idempotency;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'uq_agent_runs_workspace_idempotency') then
    alter table public.agent_runs
      add constraint uq_agent_runs_workspace_idempotency unique (workspace_id, idempotency_key);
  end if;
end $$;

create index if not exists idx_contacts_workspace_type
  on public.contacts (workspace_id, type);
create index if not exists idx_products_workspace_name
  on public.products (workspace_id, name);
create index if not exists idx_action_drafts_workspace_status
  on public.action_drafts (workspace_id, status, created_at desc);
create index if not exists idx_transactions_workspace_created
  on public.transactions (workspace_id, created_at desc);
create index if not exists idx_stock_movements_workspace_product
  on public.stock_movements (workspace_id, product_id, created_at desc);
create index if not exists idx_notifications_workspace_read
  on public.notifications (workspace_id, is_read, created_at desc);
create index if not exists idx_audit_logs_workspace_created
  on public.audit_logs (workspace_id, created_at desc);
create index if not exists idx_conversations_workspace_updated
  on public.conversations (workspace_id, updated_at desc);
create index if not exists idx_chat_messages_workspace_created
  on public.chat_messages (workspace_id, created_at desc);
create index if not exists idx_agent_runs_workspace_created
  on public.agent_runs (workspace_id, created_at desc);
create index if not exists idx_agent_run_events_workspace_run_seq
  on public.agent_run_events (workspace_id, run_id, seq asc);
create index if not exists idx_tool_calls_workspace_run
  on public.tool_calls (workspace_id, run_id, created_at asc);
create index if not exists idx_context_files_workspace_created
  on public.context_files (workspace_id, created_at desc);
create index if not exists idx_context_files_workspace_hash
  on public.context_files (workspace_id, content_hash);
create index if not exists idx_job_queue_workspace_id
  on public.job_queue (workspace_id)
  where workspace_id is not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_business_name text;
begin
  resolved_business_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), '');

  insert into public.profiles (id, full_name, business_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      ''
    ),
    resolved_business_name,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
    )
  )
  on conflict (id) do nothing;

  insert into public.workspaces (owner_id, name, slug, is_default)
  values (
    new.id,
    coalesce(nullif(left(resolved_business_name, 80), ''), 'Workspace Utama'),
    'workspace-utama',
    true
  )
  on conflict (owner_id) where is_default = true do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- @down
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, business_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      ''
    ),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'business_name'), ''), ''),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop index if exists public.idx_job_queue_workspace_id;
drop index if exists public.idx_context_files_workspace_hash;
drop index if exists public.idx_context_files_workspace_created;
drop index if exists public.idx_tool_calls_workspace_run;
drop index if exists public.idx_agent_run_events_workspace_run_seq;
drop index if exists public.idx_agent_runs_workspace_created;
drop index if exists public.idx_chat_messages_workspace_created;
drop index if exists public.idx_conversations_workspace_updated;
drop index if exists public.idx_audit_logs_workspace_created;
drop index if exists public.idx_notifications_workspace_read;
drop index if exists public.idx_stock_movements_workspace_product;
drop index if exists public.idx_transactions_workspace_created;
drop index if exists public.idx_action_drafts_workspace_status;
drop index if exists public.idx_products_workspace_name;
drop index if exists public.idx_contacts_workspace_type;

alter table public.agent_runs
  drop constraint if exists uq_agent_runs_workspace_idempotency;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'uq_agent_runs_user_idempotency') then
    alter table public.agent_runs
      add constraint uq_agent_runs_user_idempotency unique (user_id, idempotency_key);
  end if;
end $$;

drop index if exists public.uq_chat_messages_workspace_idempotency;
create unique index if not exists uq_chat_messages_user_idempotency
  on public.chat_messages (user_id, idempotency_key)
  where idempotency_key is not null;

alter table public.action_drafts
  drop constraint if exists uq_action_drafts_workspace_idempotency;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'uq_action_drafts_user_idempotency') then
    alter table public.action_drafts
      add constraint uq_action_drafts_user_idempotency unique (user_id, idempotency_key);
  end if;
end $$;

drop index if exists public.uq_products_workspace_sku;
create unique index if not exists uq_products_user_sku
  on public.products (user_id, sku)
  where sku is not null;

alter table public.context_files
  drop constraint if exists context_files_workspace_id_fkey;
alter table public.context_files
  alter column workspace_id drop not null;

alter table public.job_queue drop column if exists workspace_id;
alter table public.tool_calls drop column if exists workspace_id;
alter table public.agent_run_events drop column if exists workspace_id;
alter table public.agent_runs drop column if exists workspace_id;
alter table public.chat_messages drop column if exists workspace_id;
alter table public.conversations drop column if exists workspace_id;
alter table public.audit_logs drop column if exists workspace_id;
alter table public.notifications drop column if exists workspace_id;
alter table public.stock_movements drop column if exists workspace_id;
alter table public.transactions drop column if exists workspace_id;
alter table public.action_drafts drop column if exists workspace_id;
alter table public.products drop column if exists workspace_id;
alter table public.contacts drop column if exists workspace_id;

drop policy if exists "workspaces_delete_own" on public.workspaces;
drop policy if exists "workspaces_update_own" on public.workspaces;
drop policy if exists "workspaces_insert_own" on public.workspaces;
drop policy if exists "workspaces_select_own" on public.workspaces;

revoke select, insert, update, delete on public.workspaces from service_role;
revoke select, insert, update, delete on public.workspaces from authenticated;

drop trigger if exists trg_workspaces_updated_at on public.workspaces;
drop index if exists public.idx_workspaces_owner_created;
drop index if exists public.uq_workspaces_owner_default;
drop table if exists public.workspaces;
