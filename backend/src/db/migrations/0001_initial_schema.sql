create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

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
set search_path = ''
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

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
  confidence_score numeric(5, 2) check (confidence_score is null or (confidence_score >= 0 and confidence_score <= 100)),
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

create index if not exists idx_action_drafts_document_id
  on public.action_drafts (document_id);

create index if not exists idx_action_drafts_contact_id
  on public.action_drafts (contact_id);

drop trigger if exists trg_action_drafts_updated_at on public.action_drafts;
create trigger trg_action_drafts_updated_at
  before update on public.action_drafts
  for each row execute function public.set_updated_at();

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

create index if not exists idx_transactions_contact_id
  on public.transactions (contact_id);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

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

create index if not exists idx_stock_movements_product_id
  on public.stock_movements (product_id);

create index if not exists idx_stock_movements_transaction_id
  on public.stock_movements (transaction_id);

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

create index if not exists idx_notifications_action_draft_id
  on public.notifications (action_draft_id);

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

grant usage on schema public to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.action_drafts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.stock_movements to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert on public.audit_logs to authenticated;

alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.products enable row level security;
alter table public.documents enable row level security;
alter table public.action_drafts enable row level security;
alter table public.transactions enable row level security;
alter table public.stock_movements enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "contacts_select_own" on public.contacts;
create policy "contacts_select_own" on public.contacts
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "contacts_insert_own" on public.contacts;
create policy "contacts_insert_own" on public.contacts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "contacts_update_own" on public.contacts;
create policy "contacts_update_own" on public.contacts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "contacts_delete_own" on public.contacts;
create policy "contacts_delete_own" on public.contacts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "products_select_own" on public.products;
create policy "products_select_own" on public.products
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own" on public.products
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "products_update_own" on public.products;
create policy "products_update_own" on public.products
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "products_delete_own" on public.products;
create policy "products_delete_own" on public.products
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "documents_select_own" on public.documents;
create policy "documents_select_own" on public.documents
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "documents_insert_own" on public.documents;
create policy "documents_insert_own" on public.documents
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "documents_update_own" on public.documents;
create policy "documents_update_own" on public.documents
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "documents_delete_own" on public.documents;
create policy "documents_delete_own" on public.documents
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "action_drafts_select_own" on public.action_drafts;
create policy "action_drafts_select_own" on public.action_drafts
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "action_drafts_insert_own" on public.action_drafts;
create policy "action_drafts_insert_own" on public.action_drafts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "action_drafts_update_own" on public.action_drafts;
create policy "action_drafts_update_own" on public.action_drafts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "action_drafts_delete_own" on public.action_drafts;
create policy "action_drafts_delete_own" on public.action_drafts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "stock_movements_select_own" on public.stock_movements;
create policy "stock_movements_select_own" on public.stock_movements
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "stock_movements_insert_own" on public.stock_movements;
create policy "stock_movements_insert_own" on public.stock_movements
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "stock_movements_update_own" on public.stock_movements;
create policy "stock_movements_update_own" on public.stock_movements
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "stock_movements_delete_own" on public.stock_movements;
create policy "stock_movements_delete_own" on public.stock_movements
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "notifications_insert_own" on public.notifications;
create policy "notifications_insert_own" on public.notifications
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "audit_logs_select_own" on public.audit_logs;
create policy "audit_logs_select_own" on public.audit_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "audit_logs_insert_own" on public.audit_logs;
create policy "audit_logs_insert_own" on public.audit_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts_select_own" on storage.objects;
create policy "receipts_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "receipts_insert_own" on storage.objects;
create policy "receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "receipts_update_own" on storage.objects;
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

drop policy if exists "receipts_delete_own" on storage.objects;
create policy "receipts_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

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
