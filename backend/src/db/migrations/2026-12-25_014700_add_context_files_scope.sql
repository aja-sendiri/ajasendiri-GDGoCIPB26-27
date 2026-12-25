-- @up
alter table public.context_files
  add column if not exists scope text not null default 'library';

alter table public.context_files
  drop constraint if exists context_files_scope_check;

alter table public.context_files
  add constraint context_files_scope_check
  check (scope in ('library', 'chat'));

create index if not exists idx_context_files_user_workspace_scope_created
  on public.context_files (user_id, workspace_id, scope, created_at desc);

-- @down
drop index if exists public.idx_context_files_user_workspace_scope_created;

alter table public.context_files
  drop constraint if exists context_files_scope_check;

alter table public.context_files
  drop column if exists scope;
