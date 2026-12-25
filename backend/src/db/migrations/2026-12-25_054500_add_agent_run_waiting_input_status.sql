-- @up
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    join pg_attribute att on att.attrelid = rel.oid and att.attnum = any(con.conkey)
    where nsp.nspname = 'public'
      and rel.relname = 'agent_runs'
      and con.contype = 'c'
      and att.attname = 'status'
  loop
    execute format('alter table public.agent_runs drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.agent_runs
  add constraint agent_runs_status_check
  check (status in ('queued', 'running', 'waiting_input', 'completed', 'failed', 'cancelled'));

-- @down
update public.agent_runs
set status = 'completed',
    completed_at = coalesce(completed_at, now())
where status = 'waiting_input';

alter table public.agent_runs drop constraint if exists agent_runs_status_check;

alter table public.agent_runs
  add constraint agent_runs_status_check
  check (status in ('queued', 'running', 'completed', 'failed', 'cancelled'));
