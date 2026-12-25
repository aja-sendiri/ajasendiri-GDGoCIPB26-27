-- @up
alter table public.gmail_connections
  add column if not exists granted_scopes text[] not null default '{}'::text[],
  add column if not exists attachment_workspace_id uuid null references public.workspaces(id) on delete set null,
  add column if not exists sync_enabled boolean not null default false,
  add column if not exists last_synced_at timestamptz null,
  add column if not exists last_history_id text null,
  add column if not exists last_sync_error text null,
  add column if not exists needs_reconnect boolean not null default false;

alter table public.job_queue drop constraint if exists job_queue_job_type_check;
alter table public.job_queue
  add constraint job_queue_job_type_check
  check (job_type in ('agent_run', 'execute_approved_action', 'send_email', 'sync_gmail'));

create unique index if not exists idx_job_queue_active_sync_gmail
  on public.job_queue (user_id)
  where job_type = 'sync_gmail' and status in ('queued', 'running', 'retrying');

create table if not exists public.gmail_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_message_id text not null,
  gmail_thread_id text not null default '',
  sender text not null default '',
  subject text not null default '',
  snippet text not null default '',
  body_text text not null default '',
  received_at timestamptz not null,
  has_attachments boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, gmail_message_id)
);

create index if not exists idx_gmail_messages_user_received
  on public.gmail_messages (user_id, received_at desc);

alter table public.gmail_messages enable row level security;
revoke all on public.gmail_messages from public, anon, authenticated;
grant select, insert, update, delete on public.gmail_messages to service_role;

create table if not exists public.gmail_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.gmail_messages(id) on delete cascade,
  gmail_attachment_id text not null,
  file_name text not null,
  mime_type text not null,
  file_size integer not null default 0 check (file_size >= 0),
  context_file_id uuid null references public.context_files(id) on delete set null,
  extraction_status text not null default 'skipped'
    check (extraction_status in ('pending', 'extracted', 'skipped', 'failed')),
  created_at timestamptz not null default now(),
  unique (message_id, gmail_attachment_id)
);

create index if not exists idx_gmail_attachments_message
  on public.gmail_attachments (message_id);

alter table public.gmail_attachments enable row level security;
revoke all on public.gmail_attachments from public, anon, authenticated;
grant select, insert, update, delete on public.gmail_attachments to service_role;

-- @down
revoke all on public.gmail_attachments from service_role;
drop table if exists public.gmail_attachments;

revoke all on public.gmail_messages from service_role;
drop table if exists public.gmail_messages;

drop index if exists public.idx_job_queue_active_sync_gmail;

delete from public.job_queue where job_type = 'sync_gmail';
alter table public.job_queue drop constraint if exists job_queue_job_type_check;
alter table public.job_queue
  add constraint job_queue_job_type_check
  check (job_type in ('agent_run', 'execute_approved_action', 'send_email'));

alter table public.gmail_connections
  drop column if exists needs_reconnect,
  drop column if exists last_sync_error,
  drop column if exists last_history_id,
  drop column if exists last_synced_at,
  drop column if exists sync_enabled,
  drop column if exists attachment_workspace_id,
  drop column if exists granted_scopes;
