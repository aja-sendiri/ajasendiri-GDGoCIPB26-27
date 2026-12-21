-- @up
grant usage on schema public to service_role;

grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.contacts to service_role;
grant select, insert, update, delete on public.products to service_role;
grant select, insert, update, delete on public.documents to service_role;
grant select, insert, update, delete on public.action_drafts to service_role;
grant select, insert, update, delete on public.transactions to service_role;
grant select, insert, update, delete on public.stock_movements to service_role;
grant select, insert, update, delete on public.notifications to service_role;
grant select, insert, update, delete on public.audit_logs to service_role;

-- @down
revoke select, insert, update, delete on public.audit_logs from service_role;
revoke select, insert, update, delete on public.notifications from service_role;
revoke select, insert, update, delete on public.stock_movements from service_role;
revoke select, insert, update, delete on public.transactions from service_role;
revoke select, insert, update, delete on public.action_drafts from service_role;
revoke select, insert, update, delete on public.documents from service_role;
revoke select, insert, update, delete on public.products from service_role;
revoke select, insert, update, delete on public.contacts from service_role;
revoke select, insert, update, delete on public.profiles from service_role;
