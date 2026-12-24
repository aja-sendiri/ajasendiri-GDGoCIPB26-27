# Item 65: Gmail Inbox Sync, Attachment Extraction & Read-Only Chat Tools Plan

Branch: `feat/gmail-inbox-sync` (base `main` @ `2e29442`)

## Decisions Locked
1. Expand Gmail OAuth scope to `openid email gmail.send gmail.readonly` with re-consent detection (`needs_reconnect`, `can_read_inbox`).
2. Store synced emails per `user_id` (`public.gmail_messages`, `public.gmail_attachments`), with one optional target workspace (`attachment_workspace_id`) on `public.gmail_connections` for saving extracted attachments into `context_files`.
3. Sync triggers: automatic 10-minute scheduler in `worker.ts` (when `sync_enabled = true` and `needs_reconnect = false`), manual *Sync sekarang* endpoint (`POST /api/gmail/sync` -> `sync_gmail` job), and read-only chat tools (`list_gmail_messages`, `read_gmail_message`) wrapped in `<untrusted_data level="2" source="gmail">`.

## Phase 1: Backend
1. Reversible SQL migration `backend/src/db/migrations/2026-12-25_014500_add_gmail_inbox_sync.sql`:
   - Alter `public.gmail_connections` with `granted_scopes`, `attachment_workspace_id`, `sync_enabled`, `last_synced_at`, `last_history_id`, `last_sync_error`, `needs_reconnect`.
   - Extend `job_queue_job_type_check` to include `'sync_gmail'` while keeping `'agent_run'`, `'execute_approved_action'`, `'send_email'`.
   - Add partial unique index `idx_job_queue_active_sync_gmail` on `(user_id)` where `job_type = 'sync_gmail' and status in ('queued', 'running', 'retrying')`.
   - Create `public.gmail_messages` and `public.gmail_attachments` with RLS enabled, revoked from `public, anon, authenticated`, granted to `service_role`.
2. Google OAuth & Gmail API helpers:
   - Update `backend/src/lib/google-oauth.ts` with `READONLY_SCOPE`, `grantedScopes` return from `exchangeGoogleCode`, and exported `refreshAccessToken`.
   - Create `backend/src/lib/gmail-api.ts` with `fetchGmailMessageIds`, `fetchGmailMessageDetail`, `fetchGmailAttachmentBytes` (`AbortSignal.timeout(15_000)`), multipart/HTML-to-plain-text converter (strip script/style/tags, decode entities, cap 20,000 chars).
3. Job queue & worker:
   - Extend `JobType` with `'sync_gmail'` in `job-queue.dto.ts`, `postgres-job-queue.ts`, and `background-jobs.service.ts`.
   - Add `enqueueSyncGmail` and active-job dedup handling in `postgres-job-queue.ts`.
   - Create `backend/src/jobs/handlers/sync-gmail.dto.ts`, `sync-gmail.repository.ts`, `sync-gmail.ts` (idempotent upsert, attachment extraction <= 15 MB reusing `inferSourceType` + `assertFileSignature` + `computeSha256Hex` + `parseContextLocally` + storage upload + `context_files` dedup, sanitized `last_sync_error`, `GmailReconnectError` -> `needs_reconnect = true`).
   - Register `sync_gmail` and 10-minute `unref()` scheduler in `backend/src/jobs/worker.ts` (with clean shutdown cleanup).
4. Gmail module API (`backend/src/modules/gmail/`):
   - Keep `gmail.route.ts`, `gmail.controller.ts`, `gmail.service.ts`, `gmail.request.ts`, `gmail.dto.ts`, `gmail.resource.ts`, plus `gmail.repository.ts` and `gmail-messages.repository.ts` to keep every file well under 350 lines.
   - Endpoints:
     - `GET /api/gmail` returns `available`, `email`, `can_read_inbox`, `needs_reconnect`, `granted_scopes`, `attachment_workspace_id`, `sync_enabled`, `last_synced_at`, `last_sync_error`.
     - `POST /api/gmail/auth-url` requests `openid email gmail.send gmail.readonly`.
     - `POST /api/gmail/connect` persists `granted_scopes`, resets `needs_reconnect = false` and `last_sync_error = null`.
     - `PATCH /api/gmail/settings` (`requireAuthStrict`) validates workspace ownership before updating `attachment_workspace_id` and `sync_enabled`.
     - `POST /api/gmail/sync` (`requireAuthStrict`) returns `400` if reconnect required, else `202` `{ job_id, status: 'queued' | 'already_queued' }`.
     - `GET /api/gmail/messages` (`requireAuth`) supports `limit`, `offset`, `q` (escaped LIKE pattern), `has_attachments`.
     - `GET /api/gmail/messages/:id` (`requireAuth`) returns detail + attachments filtered by `user_id` (`404` if missing).
5. Read-only chat tools:
   - Create `backend/src/modules/chat/tools/gmail-tools.ts` (`list_gmail_messages`, `read_gmail_message`) using `<untrusted_data level="2" source="gmail">` framing with tag escaping.
   - Optional background refresh trigger in `list_gmail_messages` when `sync_enabled` and stale (> 10 min or never synced), handled safely without throwing.
   - Register minimally in `backend/src/modules/chat/agent/run-orchestrator.helpers.ts` and `run-orchestrator.ts`.
   - Update `prompts.ts` minimally to mention `list_gmail_messages` and `read_gmail_message` as read-only Level 2 untrusted data tools.
6. Backend tests (`backend/tests/modules/gmail/`):
   - Connection, `needs_reconnect`, `PATCH /settings` workspace isolation, `POST /sync` dedup, plain-text/HTML stripping, attachment magic-byte validation & dedup, `last_sync_error` sanitization, `GET /messages` isolation & LIKE escaping, chat tools `<untrusted_data level="2">` framing + tag injection escaping.

## Phase 2: Frontend
1. Update `frontend/src/features/settings/types/schema.ts` and `frontend/src/features/settings/api/gmail-api.ts` for new status fields, settings PATCH, manual sync POST, messages list & detail GET.
2. Update `frontend/src/features/settings/hooks/useGmailConnection.ts` and add `frontend/src/features/settings/hooks/useGmailMessages.ts`.
3. Update `frontend/src/features/settings/components/gmail-settings-section.tsx` (honest privacy copy, `needs_reconnect` banner, shadcn `Select` for `attachment_workspace_id`, `Switch` for `sync_enabled`, *Sync sekarang* button, last synced timestamp with `tabular-nums`, sanitized error alert).
4. Add `frontend/src/features/settings/components/gmail-inbox-section.tsx` and `gmail-message-dialog.tsx` (search `type="search"` with `cursor-text` and single clear `X`, "Ada lampiran" filter, pagination, plain-text JSX rendering with zero `dangerouslySetInnerHTML`, attachment extraction badges, mobile `>= 44px` touch targets, reduced-motion-safe subtle transitions).
5. Add unit tests in `frontend/tests/gmail-settings.test.ts`.

## Verification Gates
- CP1 (Backend): `cd backend && bun test && bun run typecheck && bun run check:file-size && bun run build`
- CP2 (Frontend): `cd frontend && bun run lint && bun test && bun run build`
- Static audit: zero new comments, zero new em dashes, zero native `<select>` outside `components/ui/`, zero `dangerouslySetInnerHTML`, zero `any`/`as unknown as`/`@ts-ignore`, all hand-written source files `<= 350` lines.
- Do NOT run live DB migration, push, PR, merge, or start daemon servers.
