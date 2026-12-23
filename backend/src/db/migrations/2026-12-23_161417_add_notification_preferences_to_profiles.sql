-- @up
alter table public.profiles
  add column if not exists notify_in_app boolean not null default true,
  add column if not exists notify_email boolean not null default true;

alter table public.profiles
  drop column if exists telegram_chat_id,
  drop column if exists telegram_link_token;

-- @down
alter table public.profiles
  add column if not exists telegram_chat_id text unique,
  add column if not exists telegram_link_token text unique;

alter table public.profiles
  drop column if exists notify_email,
  drop column if exists notify_in_app;
