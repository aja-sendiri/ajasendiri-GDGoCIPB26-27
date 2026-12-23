-- @up
alter table public.job_queue
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists ref_id uuid,
  add column if not exists progress smallint not null default 0
    constraint chk_job_queue_progress check (progress between 0 and 100);

update public.job_queue
set user_id = (payload->>'user_id')::uuid
where user_id is null
  and payload->>'user_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (select 1 from auth.users u where u.id = (payload->>'user_id')::uuid);

update public.job_queue
set ref_id = (coalesce(payload->>'draft_id', payload->>'run_id'))::uuid
where ref_id is null
  and coalesce(payload->>'draft_id', payload->>'run_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

update public.job_queue set progress = 100 where status = 'completed';

create index if not exists idx_job_queue_workspace_user_created
  on public.job_queue (workspace_id, user_id, created_at desc);

-- @down
drop index if exists public.idx_job_queue_workspace_user_created;

alter table public.job_queue
  drop column if exists progress,
  drop column if exists ref_id,
  drop column if exists user_id;
