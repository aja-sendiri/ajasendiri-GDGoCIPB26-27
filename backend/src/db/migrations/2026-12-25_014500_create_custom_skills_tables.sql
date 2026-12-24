-- @up
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid null references public.workspaces(id) on delete cascade,
  user_id uuid null references auth.users(id) on delete cascade,
  slug text not null check (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    and char_length(slug) between 2 and 40
  ),
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '' check (char_length(description) <= 160),
  icon text not null default 'sparkles' check (
    icon in (
      'sparkles',
      'package',
      'shopping-cart',
      'trending-up',
      'file-text',
      'bell',
      'flask-conical',
      'wrench',
      'calculator',
      'mail',
      'clipboard-list',
      'tag'
    )
  ),
  instructions text not null check (char_length(instructions) between 1 and 1500),
  is_builtin boolean not null default false,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_skills_builtin_scope check (
    (is_builtin = true and workspace_id is null and user_id is null)
    or (is_builtin = false and workspace_id is not null and user_id is not null)
  )
);

create unique index if not exists uq_skills_builtin_slug
  on public.skills (slug)
  where is_builtin = true;

create unique index if not exists uq_skills_workspace_slug
  on public.skills (workspace_id, slug)
  where is_builtin = false;

create index if not exists idx_skills_workspace_user_updated
  on public.skills (workspace_id, user_id, updated_at desc)
  where is_builtin = false;

drop trigger if exists trg_skills_updated_at on public.skills;
create trigger trg_skills_updated_at
  before update on public.skills
  for each row execute function public.set_updated_at();

insert into public.skills (
  workspace_id,
  user_id,
  slug,
  name,
  description,
  icon,
  instructions,
  is_builtin,
  is_enabled
)
values
  (
    null,
    null,
    'stok',
    'Cek Stok',
    'Cek stok menipis dan berikan saran restock.',
    'package',
    'Prioritaskan pengecekan data produk melalui tool read_products untuk mengidentifikasi barang dengan stok menipis atau habis. Sajikan ringkasan nama produk, sisa stok, dan saran restock yang terukur. Bila pengguna ingin membuat penyesuaian stok atau purchase order, ajukan lewat create_action_draft.',
    true,
    true
  ),
  (
    null,
    null,
    'pembelian',
    'Draf Pembelian',
    'Bantu menyusun draf catatan pembelian barang.',
    'shopping-cart',
    'Bantu pengguna menyusun draf catatan pembelian atau purchase order secara rapi. Periksa data pemasok dan produk melalui tool read_contacts dan read_products terlebih dahulu bila relevan. Jika rincian jumlah, harga, atau pemasok belum lengkap, tanyakan melalui ask_user sebelum memanggil create_action_draft.',
    true,
    true
  ),
  (
    null,
    null,
    'penjualan',
    'Draf Penjualan',
    'Bantu menyusun draf catatan transaksi penjualan.',
    'trending-up',
    'Bantu pengguna menyusun draf catatan penjualan dengan memverifikasi nama produk, ketersediaan stok, dan data pelanggan lewat read_products dan read_contacts bila tersedia. Pastikan setiap transaksi diajukan sebagai draf melalui create_action_draft.',
    true,
    true
  ),
  (
    null,
    null,
    'invoice',
    'Draf Invoice',
    'Bantu membuat draf invoice untuk pelanggan.',
    'file-text',
    'Bantu pengguna menyusun draf invoice pelanggan dengan rincian item, kuantitas, harga, dan kontak penerima yang akurat berdasarkan hasil tool. Bila data pelanggan atau jatuh tempo belum jelas, minta klarifikasi menggunakan ask_user sebelum membuat draf lewat create_action_draft.',
    true,
    true
  ),
  (
    null,
    null,
    'tagihan',
    'Tindak Lanjut Tagihan',
    'Buat draf pesan tindak lanjut tagihan jatuh tempo.',
    'bell',
    'Periksa riwayat persetujuan dan kontak terkait menggunakan read_approvals_history dan read_contacts bila diperlukan untuk merangkum tagihan jatuh tempo. Susun draf pesan pengingat yang sopan, singkat, dan profesional melalui create_action_draft bila diminta mengirim tindak lanjut.',
    true,
    true
  )
on conflict (slug) where is_builtin = true do nothing;

create table if not exists public.chat_message_skills (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, skill_id)
);

create index if not exists idx_chat_message_skills_skill_id
  on public.chat_message_skills (skill_id);

alter table public.skills enable row level security;
revoke all on public.skills from public, anon, authenticated;
grant select, insert, update, delete on public.skills to service_role;

alter table public.chat_message_skills enable row level security;
revoke all on public.chat_message_skills from public, anon, authenticated;
grant select, insert, update, delete on public.chat_message_skills to service_role;

-- @down
revoke all on public.chat_message_skills from service_role;
drop table if exists public.chat_message_skills;

revoke all on public.skills from service_role;
drop trigger if exists trg_skills_updated_at on public.skills;
drop index if exists public.idx_skills_workspace_user_updated;
drop index if exists public.uq_skills_workspace_slug;
drop index if exists public.uq_skills_builtin_slug;
drop table if exists public.skills;
