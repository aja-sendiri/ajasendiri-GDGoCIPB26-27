# Item 65: Gmail Inbox Sync Checklist

- [x] Check and rename branch to `feat/gmail-inbox-sync`
- [x] Install dependencies in `backend/` and `frontend/` with frozen lockfile
- [x] Verify Gmail API v1 docs via Context7 and inspect repo conventions
- [x] Write `tasks/gmail-inbox-plan.md` and `tasks/gmail-inbox-todo.md`

## Phase 1: Backend
- [x] Add reversible SQL migration `2026-12-25_014500_add_gmail_inbox_sync.sql` (NOT applied to live Supabase)
- [x] Update `google-oauth.ts` and add `gmail-api.ts` (fetch + HTML/plain-text parser)
- [x] Extend `JobType` with `sync_gmail` and active-job dedup in job queue
- [x] Add `sync-gmail` worker handler (`dto`, `repository`, handler) with attachment extraction
- [x] Register `sync_gmail` handler and 10-minute scheduler in `worker.ts`
- [x] Update `gmail` module (`PATCH /settings`, `POST /sync`, `GET /messages`, `GET /messages/:id`)
- [x] Add read-only chat tools `list_gmail_messages` & `read_gmail_message` and register in orchestrator
- [x] Add backend unit tests under `backend/tests/modules/gmail/` and update `backend/tests/modules/gmail.test.ts`
- [x] CP1: backend `bun run test` (209 pass, 0 fail), `typecheck`, `check:file-size` (0 errors), `build`

## Phase 2: Frontend
- [x] Update Gmail schemas and API client in `frontend/src/features/settings/`
- [x] Update `useGmailConnection` and add `useGmailMessages` (zero synchronous setState in effect)
- [x] Update `GmailSettingsSection` (privacy copy, reconnect banner, workspace Select, sync Switch, Sync button)
- [x] Add `GmailInboxSection`, `GmailMessageDialog`, and `gmail-format.ts` (search, filter, pagination, safe plain-text view, attachment badges)
- [x] Add frontend unit tests in `frontend/tests/gmail-settings.test.ts`
- [x] CP2: frontend `lint` (`vp check` 0 warnings/errors), `bun test` (148 pass, 0 fail), `build`

## Final Audit & Wrap
- [x] Static checks (zero new comments, em dashes, native select, `dangerouslySetInnerHTML`, `any`, all new files <= 350 lines)
- [ ] Atomic Conventional Commits on `feat/gmail-inbox-sync`
- [ ] Send `worker_done` (no live migration, no push, no PR, no merge)
