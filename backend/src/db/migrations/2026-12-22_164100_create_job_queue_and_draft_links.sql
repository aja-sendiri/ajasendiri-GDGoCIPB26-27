-- @up
create table if not exists public.job_queue (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('agent_run', 'execute_approved_action')),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  status text not null default 'queued' check (
    status in ('queued', 'running', 'retrying', 'completed', 'dead')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts > 0),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_until timestamptz,
  worker_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_job_queue_poll
  on public.job_queue (run_after, created_at)
  where status in ('queued', 'retrying');

create index if not exists idx_job_queue_locked_until
  on public.job_queue (locked_until)
  where status = 'running';

drop trigger if exists trg_job_queue_updated_at on public.job_queue;
create trigger trg_job_queue_updated_at
  before update on public.job_queue
  for each row execute function public.set_updated_at();

alter table public.job_queue enable row level security;

revoke all on public.job_queue from public, anon, authenticated;
grant select, insert, update, delete on public.job_queue to service_role;

alter table public.action_drafts
  add column if not exists session_id uuid references public.conversations(id) on delete set null,
  add column if not exists message_id uuid references public.chat_messages(id) on delete set null,
  add column if not exists agent_run_id uuid references public.agent_runs(id) on delete set null;

create index if not exists idx_action_drafts_session_id
  on public.action_drafts (session_id);

create index if not exists idx_action_drafts_message_id
  on public.action_drafts (message_id);

create index if not exists idx_action_drafts_agent_run_id
  on public.action_drafts (agent_run_id);

do $$
declare
  existing_constraint text;
begin
  for existing_constraint in
    select c.conname
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum = any(c.conkey)
    where c.conrelid = 'public.action_drafts'::regclass
      and c.contype = 'c'
      and a.attname = 'status'
  loop
    execute format('alter table public.action_drafts drop constraint %I', existing_constraint);
  end loop;
end $$;

alter table public.action_drafts
  add constraint action_drafts_status_check check (
    status in ('pending_review', 'approved', 'executing', 'rejected', 'executed', 'failed')
  );

-- @down
alter table public.action_drafts
  drop constraint if exists action_drafts_status_check;

alter table public.action_drafts
  add constraint action_drafts_status_check check (
    status in ('pending_review', 'approved', 'rejected', 'executed', 'failed')
  );

drop index if exists public.idx_action_drafts_agent_run_id;
drop index if exists public.idx_action_drafts_message_id;
drop index if exists public.idx_action_drafts_session_id;

alter table public.action_drafts
  drop column if exists agent_run_id,
  drop column if exists message_id,
  drop column if exists session_id;

revoke select, insert, update, delete on public.job_queue from service_role;
drop table if exists public.job_queue;
