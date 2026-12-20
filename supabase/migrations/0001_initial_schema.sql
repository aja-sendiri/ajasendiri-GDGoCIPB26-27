-- Artha Initial Database Schema (Minggu Pertama)
-- Jalankan file ini di Supabase SQL Editor atau via Supabase CLI (`supabase db push`).

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Helper Trigger Function: updated_at
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. Profiles (1-to-1 dengan auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  business_name text,
  telegram_chat_id text unique,
  telegram_link_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, business_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'business_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 3. Contacts (Supplier & Customer)
-- ============================================================================
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('supplier', 'customer')),
  name text not null,
  phone text,
  email text,
  telegram_handle text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contacts_user_type
  on public.contacts (user_id, type);

drop trigger if exists trg_contacts_updated_at on public.contacts;
create trigger trg_contacts_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. Products (Master Stok UMKM)
-- ============================================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text,
  name text not null,
  unit text not null default 'pcs',
  stock_qty numeric(12, 2) not null default 0,
  min_stock_threshold numeric(12, 2) not null default 5,
  buy_price numeric(15, 2) not null default 0,
  sell_price numeric(15, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_products_user_sku
  on public.products (user_id, sku)
  where sku is not null;

create index if not exists idx_products_user_name
  on public.products (user_id, name);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. Documents (Nota Foto/PDF, Chat Paste, Impor CSV)
-- ============================================================================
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
  ai_confidence numeric(4, 3),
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

-- ============================================================================
-- 6. Action Drafts (Inti Human-in-the-Loop Approval Queue)
-- ============================================================================
create table if not exists public.action_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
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
  title text not null,
  summary text,
  payload jsonb not null default '{}'::jsonb,
  total_amount numeric(15, 2),
  status text not null default 'pending_review' check (
    status in ('pending_review', 'approved', 'rejected', 'executed', 'failed')
  ),
  idempotency_key text not null,
  duplicate_warning text,
  reviewed_at timestamptz,
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_action_drafts_user_idempotency unique (user_id, idempotency_key)
);

create index if not exists idx_action_drafts_user_status
  on public.action_drafts (user_id, status, created_at desc);

drop trigger if exists trg_action_drafts_updated_at on public.action_drafts;
create trigger trg_action_drafts_updated_at
  before update on public.action_drafts
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 7. Transactions (Transaksi Terkonfirmasi)
-- ============================================================================
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_draft_id uuid unique references public.action_drafts(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  type text not null check (type in ('purchase', 'sale', 'adjustment')),
  reference_no text,
  total_amount numeric(15, 2) not null default 0,
  status text not null default 'unpaid' check (
    status in ('draft', 'unpaid', 'paid', 'cancelled')
  ),
  due_date date,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_created
  on public.transactions (user_id, created_at desc);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 8. Stock Movements (Buku Besar Mutasi Stok)
-- ============================================================================
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  delta_qty numeric(12, 2) not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_user_product
  on public.stock_movements (user_id, product_id, created_at desc);

-- ============================================================================
-- 9. Notifications (In-App Realtime + Telegram)
-- ============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_draft_id uuid references public.action_drafts(id) on delete set null,
  channel text not null default 'in_app' check (channel in ('in_app', 'telegram', 'both')),
  title text not null,
  body text not null,
  is_read boolean not null default false,
  telegram_message_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_read
  on public.notifications (user_id, is_read, created_at desc);

-- ============================================================================
-- 10. Audit Logs (Jejak Audit Imutabel)
-- ============================================================================
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid,
  event text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_user_created
  on public.audit_logs (user_id, created_at desc);

-- ============================================================================
-- 11. Row Level Security (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.products enable row level security;
alter table public.documents enable row level security;
alter table public.action_drafts enable row level security;
alter table public.transactions enable row level security;
alter table public.stock_movements enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: user hanya bisa baca/ubah profil miliknya sendiri
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Tabel milik user (user_id = auth.uid())
drop policy if exists "contacts_all_own" on public.contacts;
create policy "contacts_all_own" on public.contacts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "products_all_own" on public.products;
create policy "products_all_own" on public.products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "documents_all_own" on public.documents;
create policy "documents_all_own" on public.documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "action_drafts_all_own" on public.action_drafts;
create policy "action_drafts_all_own" on public.action_drafts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "transactions_all_own" on public.transactions;
create policy "transactions_all_own" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "stock_movements_all_own" on public.stock_movements;
create policy "stock_movements_all_own" on public.stock_movements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "notifications_all_own" on public.notifications;
create policy "notifications_all_own" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "audit_logs_select_own" on public.audit_logs;
create policy "audit_logs_select_own" on public.audit_logs
  for select using (auth.uid() = user_id);

drop policy if exists "audit_logs_insert_own" on public.audit_logs;
create policy "audit_logs_insert_own" on public.audit_logs
  for insert with check (auth.uid() = user_id);

-- ============================================================================
-- 12. Supabase Storage Bucket: receipts (Private per User Folder)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts_select_own" on storage.objects;
create policy "receipts_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "receipts_insert_own" on storage.objects;
create policy "receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 13. Supabase Realtime Publication (Notifications & Action Drafts)
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'action_drafts'
  ) then
    alter publication supabase_realtime add table public.action_drafts;
  end if;
end $$;
