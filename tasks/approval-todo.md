# Task Checklist: Approval Center HITL (`#14`)

Companion plan: [tasks/approval-plan.md](approval-plan.md). Does not replace [tasks/plan.md](plan.md), [tasks/todo.md](todo.md), [tasks/vite-plus-plan.md](vite-plus-plan.md), [tasks/vite-plus-todo.md](vite-plus-todo.md), [tasks/workspaces-plan.md](workspaces-plan.md), or [tasks/workspaces-todo.md](workspaces-todo.md).

Rules: Max 5 files per task, scopes strictly `S`/`M`, atomic Conventional Commits, zero em dashes, zero explanatory comments in source code/SQL (only required `-- @up` / `-- @down` directives), no new npm dependencies, strict TypeScript (no `any`, `as unknown as`, `@ts-ignore`), and Bahasa Indonesia UI copy with foreign technical terms in *italic*.

---

## Phase 1: Data Integrity, Enriched List API, and Core UI Fixes

### [x] T1: Additive migration, `execution_error` fix, and DB error sanitization
- **Description:** Add `rejection_reason`, `execution_error`, and `retry_count` columns to `public.action_drafts`, update executor failure/success SQL so `summary` is never overwritten by failure reasons and `execution_error` clears when executed, and sanitize all raw Supabase `error.message` throws in `approvals.repository.ts`.
- **Acceptance criteria:**
  1. Timestamped migration after `2026-12-22_233600` defines `-- @up` and `-- @down` cleanly with zero non-directive comments and static test coverage in `migration-cli.test.ts`.
  2. `markDraftFailed` writes `execution_error` without overwriting `summary`; `markDraftExecuted` clears `execution_error = null`.
  3. All 8 Supabase error sites in `approvals.repository.ts` log server-side and throw safe generic `AppException(500, ...)` messages.
- **Verification:** `cd backend && bun run test && bun run typecheck`
- **Dependencies:** None
- **Files likely touched:** `backend/src/db/migrations/2026-12-23_105000_add_approval_notes_and_execution_error.sql`, `backend/src/jobs/handlers/execute-approval.repository.ts`, `backend/src/modules/approvals/approvals.repository.ts`, `backend/tests/cli/migration-cli.test.ts`, `backend/tests/jobs/execute-approval.test.ts`
- **Estimated scope:** `M`

### [x] T2: Expand `GET /api/approvals` filters, pagination, `counts`, and resource fields
- **Description:** Add `action_type`, wildcard-escaped `q`, `limit` (default 50, max 100), and `offset` (default 0) filters, return cross-status `meta.counts` scoped to `(user_id, workspace_id)` outside the active `status` filter, and additively extend `ActionDraftResource` without removing existing keys.
- **Acceptance criteria:**
  1. `GET /api/approvals` keeps `{ items, meta: { total, limit, offset, counts } }` with `counts` independent of active `status` filter and `total` reflecting the active query filter.
  2. Search `q` escapes `%`, `_`, and `\` safely and filters only within `(user_id, workspace_id)`.
  3. `ActionDraftResource` includes additive nullable fields: `reviewed_at`, `executed_at`, `rejection_reason`, `execution_error`, `retry_count`, `contact_id`, `context_file_id`, `agent_run_id`, `risk_level`, and safe `payload` (without `user_id`/`idempotency_key`).
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T1`
- **Files likely touched:** `backend/src/modules/approvals/approvals.dto.ts`, `backend/src/modules/approvals/approvals.request.ts`, `backend/src/modules/approvals/approvals.queries.ts`, `backend/src/modules/approvals/approvals.resource.ts`, `backend/tests/modules/approvals.test.ts`
- **Estimated scope:** `M`

### [x] T3: Fix `'executing'` schema bug, separate `failed` tab, wire `counts`, and align copy
- **Description:** Add `'executing'` and additive optional fields to frontend `approvalStatusSchema`, split `Gagal` (`failed`) from `Ditolak` (`rejected`), display `executing` state with `Loader2Icon`, bind `App.tsx` sidebar `pendingApprovalCount` to backend `meta.counts.pending_review`, add responsive `action_type` filter and debounced search `q` toolbar, and align copy to Bahasa Indonesia.
- **Acceptance criteria:**
  1. Responses containing `status: 'executing'` parse cleanly without failing the queue view.
  2. `failed` items render under their own `Gagal` tab and `executing` items display an active loading badge.
  3. `pendingApprovalCount` reads `meta.counts.pending_review` (falling back safely if `meta` is absent) and resets cleanly on workspace switch/error.
  4. Toolbar filters (`action_type` and debounced `q`) work cleanly on desktop and 390px mobile viewport without breaking abort safety.
- **Verification:** `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `T2`
- **Files likely touched:** `frontend/src/features/approvals/types/schema.ts`, `frontend/src/features/approvals/api/getApprovals.ts`, `frontend/src/features/approvals/hooks/useApprovals.ts`, `frontend/src/features/approvals/components/approval-list.tsx`, `frontend/tests/approvals.test.ts`
- **Estimated scope:** `M`

### [x] CP1: Checkpoint Phase 1
- **Verification:**
  - `cd backend && bun run routes:sync && bun run check:file-size && bun run test && bun run typecheck && bun run build`
  - `cd frontend && bun install --frozen-lockfile && bun run lint && bun run build && bun run test`
  - Clean `git status --short`, zero new comments/em dashes/unsafe casts, `package.json`/`bun.lock` untouched.

---

## Phase 2: Rejection Reasons, Retries, Action Previews, and Detail Sheet

### [x] T4: Rejection reason (`decision_note`) on reject decision
- **Description:** Accept optional `decision_note` (max 500 chars) on `PATCH /api/approvals/:id/decision`, persist `rejection_reason` and include it in audit metadata, and replace the plain reject confirm dialog with a focused reject dialog using `textarea` UI primitive.
- **Acceptance criteria:**
  1. `PATCH /api/approvals/:id/decision` persists `rejection_reason` when `decision === 'reject'` and rejects invalid length with `400`.
  2. Audit log metadata records the note cleanly without altering approve transitions.
  3. Frontend reject dialog sends `decision_note` and displays saved `rejection_reason` on rejected drafts.
- **Verification:** `cd backend && bun run test && bun run typecheck` and `cd frontend && bun run lint && bun run test`
- **Dependencies:** `T1`, `T3`
- **Files likely touched:** `backend/src/modules/approvals/approvals.request.ts`, `backend/src/modules/approvals/approvals.service.ts`, `frontend/src/components/ui/textarea.tsx`, `frontend/src/features/approvals/components/approval-reject-dialog.tsx`, `frontend/src/features/approvals/api/decideApproval.ts`
- **Estimated scope:** `M`

### [x] T5: Retry failed drafts with versioned job idempotency key
- **Description:** Add `POST /api/approvals/:id/retry` (`requireAuthStrict`, `requireWorkspace`) transitioning `failed` -> `approved` atomically, incrementing `retry_count`, recording `approval_retried` in `audit_logs`, and enqueueing `execute_approved_action` with `exec:${id}:retry:${nextRetryCount}`. Add retry button and confirmation UI.
- **Acceptance criteria:**
  1. Non-`failed` drafts return `409`; missing/cross-workspace drafts return `404`.
  2. Retries use a unique versioned idempotency key so `job_queue` does not silently deduplicate them.
  3. UI shows retry button only for `failed` drafts with honest error/success feedback.
- **Verification:** `cd backend && bun run test && bun run typecheck` and `cd frontend && bun run lint && bun run test`
- **Dependencies:** `T1`, `T3`
- **Files likely touched:** `backend/src/modules/approvals/approvals.route.ts`, `backend/src/modules/approvals/approvals.controller.ts`, `backend/src/modules/approvals/approvals.service.ts`, `frontend/src/features/approvals/api/retryApproval.ts`, `frontend/src/features/approvals/components/approval-card.tsx`
- **Estimated scope:** `M`

### [x] T6: Action-specific previews, right `Sheet` detail drawer, and `?draft=<uuid>` deep-link
- **Description:** Render tailored previews for all 6 `action_type` values from validated `payload`, add visual `confidence_score` and `risk_level` indicators, and open draft details in a right-side `Sheet` synchronized with `?draft=<uuid>` via `useSearchParams`.
- **Acceptance criteria:**
  1. All 6 `action_type` values show tailored structured previews (items table/list, reference number, message body) with safe fallback for partial payloads.
  2. Visiting `/approvals?draft=<uuid>` opens the matching draft drawer automatically; closing clears the query parameter cleanly.
  3. Card and drawer stay responsive on 390px mobile and satisfy WCAG AA contrast and `min-h-11` tap targets.
- **Verification:** `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `T2`, `T3`
- **Files likely touched:** `frontend/src/features/approvals/components/approval-payload-preview.tsx`, `frontend/src/features/approvals/components/approval-detail-sheet.tsx`, `frontend/src/features/approvals/components/approval-card.tsx`, `frontend/src/features/approvals/pages/approvals.page.tsx`, `frontend/tests/approvals.test.ts`
- **Estimated scope:** `M`

### [x] CP2: Checkpoint Phase 2
- **Verification:**
  - Deep-link `?draft=<uuid>`, tailored 6-type previews, reject reason persistence, and failed retry flow pass unit tests and builds cleanly.

---

## Phase 3: Enriched Relations, Realtime Status, and Final Verification

### [ ] T7: Enrich `GET /api/approvals/:id` with contact, context file signed URL, and audit trail
- **Description:** Return concise owned `contact` info, `context_file` metadata plus short-lived signed URL (via storage helper), and `action_draft` audit log summary scoped to `(user_id, workspace_id)` in `GET /api/approvals/:id`, then display them inside `ApprovalDetailSheet`.
- **Acceptance criteria:**
  1. Signed URLs are generated only for storage paths owned by the active `(user_id, workspace_id)`.
  2. `audit_logs` are read strictly scoped to `(user_id, workspace_id)` and `entity_type = 'action_draft'`.
  3. Drawer displays honest empty/unavailable states when relations are deleted or signed URL creation fails.
- **Verification:** `cd backend && bun run test && bun run typecheck` and `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `T6`
- **Files likely touched:** `backend/src/modules/approvals/approvals.detail.ts`, `backend/src/modules/approvals/approvals.controller.ts`, `backend/src/modules/approvals/approvals.resource.ts`, `frontend/src/features/approvals/api/getApprovalDetail.ts`, `frontend/src/features/approvals/components/approval-detail-sheet.tsx`
- **Estimated scope:** `M`

### [ ] T8: Realtime `action_drafts` subscription and fallback polling
- **Description:** Add `useApprovalsRealtime` subscribing to `postgres_changes` on `public.action_drafts` filtered by `workspace_id=eq.<wsId>` with proper React 19 `useEffect` cleanup (`unsubscribe` + `removeChannel`), plus short fallback polling only while items are in `approved` or `executing`.
- **Acceptance criteria:**
  1. Switching workspaces tears down the previous channel before subscribing to the next one.
  2. Status transitions `approved -> executing -> executed/failed` refresh queue and sidebar count automatically.
  3. When Supabase Realtime is unconfigured or disconnected, fallback polling activates only while active `approved`/`executing` rows exist and cleans up cleanly on unmount.
- **Verification:** `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `T3`, `T6`
- **Files likely touched:** `frontend/src/features/approvals/hooks/useApprovalsRealtime.ts`, `frontend/src/features/approvals/hooks/useApprovals.ts`, `frontend/tests/approvals.test.ts`
- **Estimated scope:** `S`

### [ ] CP3: Checkpoint Complete
- **Verification:**
  - `cd backend && bun run routes:sync && bun run check:file-size && bun run test && bun run typecheck && bun run build`
  - `cd frontend && bun install --frozen-lockfile && bun run lint && bun run build && bun run test`
  - Update `docs/competition.md` attribution if any new shadcn UI primitive was added.
  - Note manual browser + live Supabase smoke check pending until remote migration is applied.
