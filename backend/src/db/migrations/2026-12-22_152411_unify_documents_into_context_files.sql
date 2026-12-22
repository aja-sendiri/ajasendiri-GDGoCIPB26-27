-- Satu sumber berkas sesuai ERD 13 tabel: context_files + bucket context-files.
-- documents + bucket receipts (0001) tidak dipakai kode mana pun, jadi dilebur di sini.

-- @up
alter table public.action_drafts
  add column if not exists context_file_id uuid references public.context_files(id) on delete set null;

create index if not exists idx_action_drafts_context_file_id
  on public.action_drafts (context_file_id);

drop index if exists public.idx_action_drafts_document_id;
alter table public.action_drafts drop column if exists document_id;

drop policy if exists "documents_delete_own" on public.documents;
drop policy if exists "documents_update_own" on public.documents;
drop policy if exists "documents_insert_own" on public.documents;
drop policy if exists "documents_select_own" on public.documents;
drop table if exists public.documents;

-- Bucket 'receipts' dibiarkan karena Supabase menolak delete langsung dari storage.buckets;
-- policy-nya dicabut supaya tidak bisa dipakai. Hapus bucket lewat Dashboard bila kosong.
drop policy if exists "receipts_delete_own" on storage.objects;
drop policy if exists "receipts_update_own" on storage.objects;
drop policy if exists "receipts_insert_own" on storage.objects;
drop policy if exists "receipts_select_own" on storage.objects;

-- @down
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (
    source_type in ('receipt_image', 'receipt_pdf', 'chat_text', 'csv_import', 'telegram')
  ),
  storage_path text,
  raw_text text,
  content_hash text,
  ai_status text not null default 'pending' check (
    ai_status in ('pending', 'processing', 'completed', 'failed')
  ),
  ai_extracted_json jsonb,
  ai_confidence numeric(5, 2) check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 100)),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_documents_user_hash
  on public.documents (user_id, content_hash);
create index if not exists idx_documents_user_created
  on public.documents (user_id, created_at desc);

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.documents to service_role;
alter table public.documents enable row level security;

create policy "documents_select_own" on public.documents
  for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "documents_insert_own" on public.documents
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "documents_update_own" on public.documents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "documents_delete_own" on public.documents
  for delete to authenticated
  using ((select auth.uid()) = user_id);

alter table public.action_drafts
  add column if not exists document_id uuid references public.documents(id) on delete set null;
create index if not exists idx_action_drafts_document_id
  on public.action_drafts (document_id);

drop index if exists public.idx_action_drafts_context_file_id;
alter table public.action_drafts drop column if exists context_file_id;

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "receipts_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "receipts_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "receipts_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
