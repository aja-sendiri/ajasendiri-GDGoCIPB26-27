-- @up
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  status text not null default 'active' check (status in ('active', 'archived')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_user_updated
  on public.conversations (user_id, updated_at desc);

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null default '',
  parts jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  idempotency_key text,
  created_at timestamptz not null default now()
);

create unique index if not exists uq_chat_messages_user_idempotency
  on public.chat_messages (user_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_chat_messages_conversation_created
  on public.chat_messages (conversation_id, created_at asc);

create index if not exists idx_chat_messages_user_created
  on public.chat_messages (user_id, created_at desc);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  trigger_message_id uuid references public.chat_messages(id) on delete set null,
  assistant_message_id uuid references public.chat_messages(id) on delete set null,
  status text not null default 'queued' check (
    status in ('queued', 'running', 'completed', 'failed', 'cancelled')
  ),
  provider text,
  model text,
  steps_used integer not null default 0 check (steps_used >= 0),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  error_message text,
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_agent_runs_user_idempotency unique (user_id, idempotency_key)
);

create index if not exists idx_agent_runs_user_created
  on public.agent_runs (user_id, created_at desc);

create index if not exists idx_agent_runs_conversation_created
  on public.agent_runs (conversation_id, created_at desc);

create index if not exists idx_agent_runs_status_created
  on public.agent_runs (status, created_at asc);

drop trigger if exists trg_agent_runs_updated_at on public.agent_runs;
create trigger trg_agent_runs_updated_at
  before update on public.agent_runs
  for each row execute function public.set_updated_at();

create table if not exists public.agent_run_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seq integer not null check (seq > 0),
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint uq_agent_run_events_run_seq unique (run_id, seq)
);

create index if not exists idx_agent_run_events_user_run_seq
  on public.agent_run_events (user_id, run_id, seq asc);

create table if not exists public.tool_calls (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_call_id text not null,
  tool_name text not null,
  step_number integer not null default 0 check (step_number >= 0),
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  args jsonb not null default '{}'::jsonb,
  result_summary jsonb,
  error_message text,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  created_at timestamptz not null default now(),
  constraint uq_tool_calls_run_call_id unique (run_id, tool_call_id)
);

create index if not exists idx_tool_calls_user_run
  on public.tool_calls (user_id, run_id, created_at asc);

grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant select on public.agent_runs to authenticated;
grant select on public.agent_run_events to authenticated;
grant select on public.tool_calls to authenticated;

grant select, insert, update, delete on public.conversations to service_role;
grant select, insert, update, delete on public.chat_messages to service_role;
grant select, insert, update, delete on public.agent_runs to service_role;
grant select, insert, update, delete on public.agent_run_events to service_role;
grant select, insert, update, delete on public.tool_calls to service_role;

alter table public.conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_run_events enable row level security;
alter table public.tool_calls enable row level security;

drop policy if exists "conversations_select_own" on public.conversations;
create policy "conversations_select_own" on public.conversations
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own" on public.conversations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "conversations_update_own" on public.conversations;
create policy "conversations_update_own" on public.conversations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "conversations_delete_own" on public.conversations;
create policy "conversations_delete_own" on public.conversations
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "chat_messages_select_own" on public.chat_messages;
create policy "chat_messages_select_own" on public.chat_messages
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "chat_messages_insert_own" on public.chat_messages;
create policy "chat_messages_insert_own" on public.chat_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "agent_runs_select_own" on public.agent_runs;
create policy "agent_runs_select_own" on public.agent_runs
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "agent_run_events_select_own" on public.agent_run_events;
create policy "agent_run_events_select_own" on public.agent_run_events
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "tool_calls_select_own" on public.tool_calls;
create policy "tool_calls_select_own" on public.tool_calls
  for select to authenticated
  using ((select auth.uid()) = user_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_runs'
  ) then
    alter publication supabase_realtime add table public.agent_runs;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_run_events'
  ) then
    alter publication supabase_realtime add table public.agent_run_events;
  end if;
end $$;

-- @down
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_run_events'
  ) then
    alter publication supabase_realtime drop table public.agent_run_events;
  end if;

  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_runs'
  ) then
    alter publication supabase_realtime drop table public.agent_runs;
  end if;
end $$;

revoke select, insert, update, delete on public.tool_calls from service_role, authenticated;
revoke select, insert, update, delete on public.agent_run_events from service_role, authenticated;
revoke select, insert, update, delete on public.agent_runs from service_role, authenticated;
revoke select, insert, update, delete on public.chat_messages from service_role, authenticated;
revoke select, insert, update, delete on public.conversations from service_role, authenticated;

drop table if exists public.tool_calls;
drop table if exists public.agent_run_events;
drop table if exists public.agent_runs;
drop table if exists public.chat_messages;
drop table if exists public.conversations;
