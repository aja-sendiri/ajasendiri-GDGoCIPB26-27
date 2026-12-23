-- @up
alter table public.job_queue drop constraint if exists job_queue_job_type_check;
alter table public.job_queue
  add constraint job_queue_job_type_check
  check (job_type in ('agent_run', 'execute_approved_action', 'send_email'));

-- @down
delete from public.job_queue where job_type = 'send_email';
alter table public.job_queue drop constraint if exists job_queue_job_type_check;
alter table public.job_queue
  add constraint job_queue_job_type_check
  check (job_type in ('agent_run', 'execute_approved_action'));
