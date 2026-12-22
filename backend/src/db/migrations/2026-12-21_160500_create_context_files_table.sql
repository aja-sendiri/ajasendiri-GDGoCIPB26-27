-- @up
create table if not exists public.context_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid,
  file_name text not null,
  source_type text not null check (
    source_type in ('xlsx', 'pdf', 'image', 'zip', 'chat_text')
  ),
  storage_path text,
  mime_type text,
  file_size bigint check (file_size is null or file_size >= 0),
  content_hash text not null,
  ai_status text not null default 'pending' check (
    ai_status in ('pending', 'processing', 'completed', 'failed')
  ),
  ai_extracted_json jsonb,
  ai_confidence numeric(5, 2) check (
    ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 100)
  ),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_context_files_user_created
  on public.context_files (user_id, created_at desc);

create index if not exists idx_context_files_user_hash
  on public.context_files (user_id, content_hash);

create index if not exists idx_context_files_workspace_id
  on public.context_files (workspace_id)
  where workspace_id is not null;

drop trigger if exists trg_context_files_updated_at on public.context_files;
create trigger trg_context_files_updated_at
  before update on public.context_files
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.context_files to authenticated;
grant select, insert, update, delete on public.context_files to service_role;

alter table public.context_files enable row level security;

drop policy if exists "context_files_select_own" on public.context_files;
create policy "context_files_select_own" on public.context_files
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "context_files_insert_own" on public.context_files;
create policy "context_files_insert_own" on public.context_files
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "context_files_update_own" on public.context_files;
create policy "context_files_update_own" on public.context_files
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "context_files_delete_own" on public.context_files;
create policy "context_files_delete_own" on public.context_files
  for delete to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public)
values ('context-files', 'context-files', false)
on conflict (id) do nothing;

drop policy if exists "context_files_storage_select_own" on storage.objects;
create policy "context_files_storage_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'context-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "context_files_storage_insert_own" on storage.objects;
create policy "context_files_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'context-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "context_files_storage_update_own" on storage.objects;
create policy "context_files_storage_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'context-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'context-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "context_files_storage_delete_own" on storage.objects;
create policy "context_files_storage_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'context-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- @down
drop policy if exists "context_files_storage_delete_own" on storage.objects;
drop policy if exists "context_files_storage_update_own" on storage.objects;
drop policy if exists "context_files_storage_insert_own" on storage.objects;
drop policy if exists "context_files_storage_select_own" on storage.objects;

drop policy if exists "context_files_delete_own" on public.context_files;
drop policy if exists "context_files_update_own" on public.context_files;
drop policy if exists "context_files_insert_own" on public.context_files;
drop policy if exists "context_files_select_own" on public.context_files;

revoke select, insert, update, delete on public.context_files from service_role;
revoke select, insert, update, delete on public.context_files from authenticated;

drop trigger if exists trg_context_files_updated_at on public.context_files;
drop table if exists public.context_files;
