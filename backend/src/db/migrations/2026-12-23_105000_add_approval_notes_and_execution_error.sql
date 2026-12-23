-- @up
alter table public.action_drafts
  add column if not exists rejection_reason text,
  add column if not exists execution_error text,
  add column if not exists retry_count integer not null default 0;

alter table public.action_drafts
  drop constraint if exists chk_action_drafts_rejection_reason_len,
  drop constraint if exists chk_action_drafts_execution_error_len,
  drop constraint if exists chk_action_drafts_retry_count_non_negative;

alter table public.action_drafts
  add constraint chk_action_drafts_rejection_reason_len
    check (rejection_reason is null or length(trim(rejection_reason)) <= 500),
  add constraint chk_action_drafts_execution_error_len
    check (execution_error is null or length(execution_error) <= 1000),
  add constraint chk_action_drafts_retry_count_non_negative
    check (retry_count >= 0);

-- @down
alter table public.action_drafts
  drop constraint if exists chk_action_drafts_retry_count_non_negative,
  drop constraint if exists chk_action_drafts_execution_error_len,
  drop constraint if exists chk_action_drafts_rejection_reason_len;

alter table public.action_drafts
  drop column if exists retry_count,
  drop column if exists execution_error,
  drop column if exists rejection_reason;
