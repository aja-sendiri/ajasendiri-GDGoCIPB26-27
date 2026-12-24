-- @up
create table if not exists public.chat_message_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  context_file_id uuid not null references public.context_files(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint uq_chat_message_files_message_file unique (message_id, context_file_id)
);

create index if not exists idx_chat_message_files_workspace_message
  on public.chat_message_files (workspace_id, message_id);

create index if not exists idx_chat_message_files_context_file
  on public.chat_message_files (context_file_id);

grant select, insert, delete on public.chat_message_files to authenticated;
grant select, insert, update, delete on public.chat_message_files to service_role;

alter table public.chat_message_files enable row level security;

drop policy if exists "chat_message_files_select_own" on public.chat_message_files;
create policy "chat_message_files_select_own" on public.chat_message_files
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "chat_message_files_insert_own" on public.chat_message_files;
create policy "chat_message_files_insert_own" on public.chat_message_files
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.chat_messages m
      where m.id = chat_message_files.message_id
        and m.user_id = (select auth.uid())
        and m.workspace_id = chat_message_files.workspace_id
    )
    and exists (
      select 1
      from public.context_files cf
      where cf.id = chat_message_files.context_file_id
        and cf.user_id = (select auth.uid())
        and cf.workspace_id = chat_message_files.workspace_id
    )
  );

drop policy if exists "chat_message_files_delete_own" on public.chat_message_files;
create policy "chat_message_files_delete_own" on public.chat_message_files
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.chat_session_policies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  action_type text not null check (
    action_type in (
      'record_purchase',
      'record_sale',
      'stock_adjustment',
      'purchase_order_draft',
      'invoice_draft',
      'followup_message'
    )
  ),
  created_at timestamptz not null default now(),
  constraint uq_chat_session_policies_conversation_action unique (conversation_id, action_type)
);

create index if not exists idx_chat_session_policies_workspace_conv
  on public.chat_session_policies (workspace_id, conversation_id);

grant select, insert, delete on public.chat_session_policies to authenticated;
grant select, insert, update, delete on public.chat_session_policies to service_role;

alter table public.chat_session_policies enable row level security;

drop policy if exists "chat_session_policies_select_own" on public.chat_session_policies;
create policy "chat_session_policies_select_own" on public.chat_session_policies
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "chat_session_policies_insert_own" on public.chat_session_policies;
create policy "chat_session_policies_insert_own" on public.chat_session_policies
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.conversations c
      where c.id = chat_session_policies.conversation_id
        and c.user_id = (select auth.uid())
        and c.workspace_id = chat_session_policies.workspace_id
    )
  );

drop policy if exists "chat_session_policies_delete_own" on public.chat_session_policies;
create policy "chat_session_policies_delete_own" on public.chat_session_policies
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.workspace_action_policies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  action_type text not null check (
    action_type in (
      'record_purchase',
      'record_sale',
      'stock_adjustment',
      'purchase_order_draft',
      'invoice_draft',
      'followup_message'
    )
  ),
  allow_mode text not null default 'always' check (allow_mode = 'always'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_workspace_action_policies_workspace_action unique (workspace_id, action_type)
);

create index if not exists idx_workspace_action_policies_user_workspace
  on public.workspace_action_policies (user_id, workspace_id);

drop trigger if exists trg_workspace_action_policies_updated_at on public.workspace_action_policies;
create trigger trg_workspace_action_policies_updated_at
  before update on public.workspace_action_policies
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.workspace_action_policies to authenticated;
grant select, insert, update, delete on public.workspace_action_policies to service_role;

alter table public.workspace_action_policies enable row level security;

drop policy if exists "workspace_action_policies_select_own" on public.workspace_action_policies;
create policy "workspace_action_policies_select_own" on public.workspace_action_policies
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "workspace_action_policies_insert_own" on public.workspace_action_policies;
create policy "workspace_action_policies_insert_own" on public.workspace_action_policies
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_action_policies.workspace_id
        and w.owner_id = (select auth.uid())
    )
  );

drop policy if exists "workspace_action_policies_update_own" on public.workspace_action_policies;
create policy "workspace_action_policies_update_own" on public.workspace_action_policies
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_action_policies.workspace_id
        and w.owner_id = (select auth.uid())
    )
  );

drop policy if exists "workspace_action_policies_delete_own" on public.workspace_action_policies;
create policy "workspace_action_policies_delete_own" on public.workspace_action_policies
  for delete to authenticated
  using ((select auth.uid()) = user_id);

alter table public.agent_runs
  add column if not exists mode text not null default 'manual' check (
    mode in ('plan', 'manual', 'auto', 'allow')
  );

alter table public.conversations
  add column if not exists mode text not null default 'manual' check (
    mode in ('plan', 'manual', 'auto', 'allow')
  );

-- @down
alter table public.conversations
  drop column if exists mode;

alter table public.agent_runs
  drop column if exists mode;

drop policy if exists "workspace_action_policies_delete_own" on public.workspace_action_policies;
drop policy if exists "workspace_action_policies_update_own" on public.workspace_action_policies;
drop policy if exists "workspace_action_policies_insert_own" on public.workspace_action_policies;
drop policy if exists "workspace_action_policies_select_own" on public.workspace_action_policies;
revoke select, insert, update, delete on public.workspace_action_policies from service_role, authenticated;
drop trigger if exists trg_workspace_action_policies_updated_at on public.workspace_action_policies;
drop table if exists public.workspace_action_policies;

drop policy if exists "chat_session_policies_delete_own" on public.chat_session_policies;
drop policy if exists "chat_session_policies_insert_own" on public.chat_session_policies;
drop policy if exists "chat_session_policies_select_own" on public.chat_session_policies;
revoke select, insert, update, delete on public.chat_session_policies from service_role, authenticated;
drop table if exists public.chat_session_policies;

drop policy if exists "chat_message_files_delete_own" on public.chat_message_files;
drop policy if exists "chat_message_files_insert_own" on public.chat_message_files;
drop policy if exists "chat_message_files_select_own" on public.chat_message_files;
revoke select, insert, update, delete on public.chat_message_files from service_role, authenticated;
drop table if exists public.chat_message_files;
