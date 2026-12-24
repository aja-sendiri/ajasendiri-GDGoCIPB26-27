-- @up
create table if not exists public.gmail_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  refresh_token_encrypted text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_gmail_connections_updated_at on public.gmail_connections;
create trigger trg_gmail_connections_updated_at
  before update on public.gmail_connections
  for each row execute function public.set_updated_at();

alter table public.gmail_connections enable row level security;
revoke all on public.gmail_connections from public, anon, authenticated;
grant select, insert, update, delete on public.gmail_connections to service_role;

-- @down
revoke all on public.gmail_connections from service_role;
drop table if exists public.gmail_connections;
