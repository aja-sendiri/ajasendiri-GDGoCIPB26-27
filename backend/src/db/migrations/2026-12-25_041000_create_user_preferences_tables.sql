-- @up
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme_preference text not null default 'system' check (theme_preference in ('system', 'light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

alter table public.user_preferences enable row level security;

drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_preferences from public, anon;
grant select, insert, update, delete on public.user_preferences to authenticated, service_role;

create table if not exists public.user_workspace_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  last_conversation_id uuid references public.conversations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, workspace_id)
);

create index if not exists idx_user_workspace_preferences_last_conversation
  on public.user_workspace_preferences (last_conversation_id);

drop trigger if exists trg_user_workspace_preferences_updated_at on public.user_workspace_preferences;
create trigger trg_user_workspace_preferences_updated_at
  before update on public.user_workspace_preferences
  for each row execute function public.set_updated_at();

alter table public.user_workspace_preferences enable row level security;

drop policy if exists "user_workspace_preferences_select_own" on public.user_workspace_preferences;
create policy "user_workspace_preferences_select_own" on public.user_workspace_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_workspace_preferences_insert_own" on public.user_workspace_preferences;
create policy "user_workspace_preferences_insert_own" on public.user_workspace_preferences
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workspaces w
      where w.id = user_workspace_preferences.workspace_id
        and w.owner_id = (select auth.uid())
    )
    and (
      last_conversation_id is null
      or exists (
        select 1
        from public.conversations c
        where c.id = user_workspace_preferences.last_conversation_id
          and c.user_id = (select auth.uid())
          and c.workspace_id = user_workspace_preferences.workspace_id
      )
    )
  );

drop policy if exists "user_workspace_preferences_update_own" on public.user_workspace_preferences;
create policy "user_workspace_preferences_update_own" on public.user_workspace_preferences
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workspaces w
      where w.id = user_workspace_preferences.workspace_id
        and w.owner_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.workspaces w
      where w.id = user_workspace_preferences.workspace_id
        and w.owner_id = (select auth.uid())
    )
    and (
      last_conversation_id is null
      or exists (
        select 1
        from public.conversations c
        where c.id = user_workspace_preferences.last_conversation_id
          and c.user_id = (select auth.uid())
          and c.workspace_id = user_workspace_preferences.workspace_id
      )
    )
  );

drop policy if exists "user_workspace_preferences_delete_own" on public.user_workspace_preferences;
create policy "user_workspace_preferences_delete_own" on public.user_workspace_preferences
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_workspace_preferences from public, anon;
grant select, insert, update, delete on public.user_workspace_preferences to authenticated, service_role;

-- @down
revoke all on public.user_workspace_preferences from authenticated, service_role;
drop policy if exists "user_workspace_preferences_delete_own" on public.user_workspace_preferences;
drop policy if exists "user_workspace_preferences_update_own" on public.user_workspace_preferences;
drop policy if exists "user_workspace_preferences_insert_own" on public.user_workspace_preferences;
drop policy if exists "user_workspace_preferences_select_own" on public.user_workspace_preferences;
drop trigger if exists trg_user_workspace_preferences_updated_at on public.user_workspace_preferences;
drop index if exists public.idx_user_workspace_preferences_last_conversation;
drop table if exists public.user_workspace_preferences;

revoke all on public.user_preferences from authenticated, service_role;
drop policy if exists "user_preferences_delete_own" on public.user_preferences;
drop policy if exists "user_preferences_update_own" on public.user_preferences;
drop policy if exists "user_preferences_insert_own" on public.user_preferences;
drop policy if exists "user_preferences_select_own" on public.user_preferences;
drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
drop table if exists public.user_preferences;
