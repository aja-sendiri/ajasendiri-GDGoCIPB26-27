-- @up
alter table public.notifications drop constraint if exists notifications_channel_check;

update public.notifications set channel = 'in_app' where channel = 'telegram';

alter table public.notifications
  add constraint notifications_channel_check check (channel in ('in_app', 'email', 'both'));

alter table public.notifications rename column telegram_message_id to email_message_id;

-- @down
alter table public.notifications rename column email_message_id to telegram_message_id;

alter table public.notifications drop constraint if exists notifications_channel_check;

update public.notifications set channel = 'in_app' where channel = 'email';

alter table public.notifications
  add constraint notifications_channel_check check (channel in ('in_app', 'telegram', 'both'));
