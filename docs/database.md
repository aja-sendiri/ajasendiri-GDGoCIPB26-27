# Database & Migrations

Guide for Supabase Postgres schema, migrations, Storage, and Realtime. The SQL files under `backend/src/db/migrations/` are the authoritative schema definition.

## Migration Workflow

Run from `backend/`:

- Create: `bun run make:migration <name> [--create=<table>]`
- Apply pending: `bun run migrate`
- Inspect status: `bun run migrate:status`
- Roll back latest batch(es): `bun run migrate:rollback [--step=<n>]`
- Destructive reset (`public` schema): `bun run migrate:fresh [--force]`

### Format & Rules

Every timestamped migration uses explicit markers:

```sql
-- @up
-- forward SQL

-- @down
-- rollback SQL
```

- Never edit an already-applied migration; create a new timestamped migration for schema changes.
- Keep migrations idempotent where practical (`if not exists`, `drop ... if exists`) and always write the matching `-- @down` rollback section.
- Use `snake_case` for SQL identifiers and plural names for tables.

## Connection Gotcha (CLI)

[backend/src/cli/lib/db.ts](../backend/src/cli/lib/db.ts) connects with Bun `SQL` using `DATABASE_URL` (`prepare: false`, `max: 1`) and acquires a Postgres advisory lock (`748291645`) during migration runs. Use the **Supabase Session pooler URI (port `5432`)** in `backend/.env` rather than a transaction pooler or browser-facing URL.

## Core Schema (`0001_initial_schema.sql`)

[0001_initial_schema.sql](../backend/src/db/migrations/0001_initial_schema.sql) defines 9 core tables:

- `public.profiles` (`notify_in_app` and `notify_email` boolean preferences default to `true`; `telegram_chat_id` and `telegram_link_token` are dropped in `2026-12-23_161417_add_notification_preferences_to_profiles.sql`)
- `public.gmail_connections` (one row per user: Gmail address and AES-256-GCM encrypted refresh token; RLS enabled with no policies, `service_role` only; `2026-12-24_012956_create_gmail_connections.sql`)
- `public.workspaces` (added in [2026-12-22_230000_create_workspaces_and_scope_tables.sql](../backend/src/db/migrations/2026-12-22_230000_create_workspaces_and_scope_tables.sql); `owner_id -> auth.users(id)`, partial unique index `uq_workspaces_owner_default` on `(owner_id) where is_default = true`, RLS `owner_id = (select auth.uid())`, granted to `authenticated` and `service_role`; [2026-12-22_233600_add_icon_to_workspaces_and_tighten_rls.sql](../backend/src/db/migrations/2026-12-22_233600_add_icon_to_workspaces_and_tighten_rls.sql) adds `icon text not null default 'store'` constrained by `chk_workspaces_icon` to 12 whitelisted Lucide icon keys, drops `workspaces_delete_own`, and revokes direct `DELETE` from `authenticated` so deletions must go through the backend `service_role` API for default/last-workspace guards and Storage cleanup)
- `public.contacts` (`workspace_id NOT NULL` FK)
- `public.products` (`workspace_id NOT NULL` FK, unique partial index `uq_products_workspace_sku` on `(workspace_id, sku) where sku is not null`)
- `public.documents` (dropped and replaced by `public.context_files` in `2026-12-22_152411_unify_documents_into_context_files.sql`)
- `public.context_files` (`workspace_id NOT NULL` FK `context_files_workspace_id_fkey`, backfilled in `2026-12-22_230000_create_workspaces_and_scope_tables.sql`)
- `public.action_drafts` (`workspace_id NOT NULL` FK, unique constraint `uq_action_drafts_workspace_idempotency` on `(workspace_id, idempotency_key)`, `context_file_id` FK; [2026-12-23_105000_add_approval_notes_and_execution_error.sql](../backend/src/db/migrations/2026-12-23_105000_add_approval_notes_and_execution_error.sql) adds `rejection_reason`, `execution_error`, and `retry_count` with length/non-negative checks)
- `public.transactions` (`workspace_id NOT NULL` FK)
- `public.stock_movements` (`workspace_id NOT NULL` FK)
- `public.notifications` (`workspace_id NOT NULL` FK; `channel` is `in_app`, `email`, or `both` and `telegram_message_id` is renamed to `email_message_id` in `2026-12-22_230521_switch_notifications_channel_to_email.sql`)
- `public.audit_logs` (`workspace_id NOT NULL` FK)
- `public.conversations`, `public.chat_messages` (`uq_chat_messages_workspace_idempotency`), `public.agent_runs` (`uq_agent_runs_workspace_idempotency`), `public.agent_run_events`, `public.tool_calls` (all `workspace_id NOT NULL` FKs; [2026-12-24_213500_add_chat_files_policies_and_modes.sql](../backend/src/db/migrations/2026-12-24_213500_add_chat_files_policies_and_modes.sql) adds `mode` on `conversations`/`agent_runs` plus `public.chat_message_files`, `public.chat_session_policies`, and `public.workspace_action_policies` with owner-scoped RLS and `service_role` grants)
- `public.job_queue` (nullable `workspace_id` FK with partial index `idx_job_queue_workspace_id`; `2026-12-23_213454_add_progress_and_owner_to_job_queue.sql` adds `user_id` FK to `auth.users`, `ref_id` (draft or agent run id), `progress smallint 0-100` set to `100` on completion, and index `idx_job_queue_workspace_user_created`, with backfill from `payload`; this replaces the separate `background_jobs` table from the ERD; `2026-12-24_005225_allow_send_email_jobs.sql` allows `job_type = 'send_email'`)

Additional resources created in `0001_initial_schema.sql`:

- Private Storage bucket: `receipts` (policies revoked by the unify migration; use the `context-files` bucket from `2026-12-21_160500_create_context_files_table.sql`, and delete `receipts` from the Supabase Dashboard because Supabase blocks deleting buckets via SQL).
- Business files live in `public.context_files`; `action_drafts.context_file_id` references it (replacing `document_id`).
- Realtime publication (`supabase_realtime`): `public.notifications` and `public.action_drafts`.

## Grants, RLS & Security Definer Rules

- **Grant `service_role` on every new table:** Because the backend API uses `SUPABASE_SERVICE_ROLE_KEY`, add `grant select, insert, update, delete on public.<table> to service_role;` (plus matching `revoke` in `-- @down`), following [2026-12-21_094901_grant_service_role_access.sql](../backend/src/db/migrations/2026-12-21_094901_grant_service_role_access.sql). Without it, backend queries fail with permission errors even when `authenticated` policies exist.
- **Keep RLS enabled on user-owned tables:** Grant minimum required privileges to `authenticated`, enable RLS, and compare ownership with `(select auth.uid()) = user_id` (matching `0001_initial_schema.sql`).
- **Remember service role bypasses RLS:** RLS protects direct client/authenticated access only. Backend services must still scope every query by both `user_id` and verified `workspace_id` explicitly (see [docs/backend.md](backend.md)).
- **Default workspace provisioning:** `handle_new_user()` (updated in [2026-12-22_230000_create_workspaces_and_scope_tables.sql](../backend/src/db/migrations/2026-12-22_230000_create_workspaces_and_scope_tables.sql)) creates one default workspace (`is_default = true`) for every new signup alongside `public.profiles`, matching the backfill for existing accounts and [backend/src/cli/commands/seed.ts](../backend/src/cli/commands/seed.ts).
- **Harden `security definer` functions:** Pin `set search_path = ''`, schema-qualify all references, and explicitly `revoke execute on function ... from public, anon, authenticated;` unless client execution is intentional (matching `set_updated_at()` and `handle_new_user()` in `0001_initial_schema.sql`).
