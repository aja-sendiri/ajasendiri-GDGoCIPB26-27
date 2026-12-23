# Implementation Plan: Approval Center HITL (`#14`)

## Overview

Upgrade the **Artha** **Approval** module (`aja-sendiri/artha#14`) from an initial sample queue into a complete, auditable, workspace-scoped Human-in-the-Loop (HITL) control center aligned with Tech League 2026 requirements. This plan lives in dedicated files (`tasks/approval-plan.md` and `tasks/approval-todo.md`) so the existing completed plans (`tasks/plan.md`, `tasks/todo.md`, `tasks/vite-plus-*.md`) and `tasks/workspaces-*.md` (9/10 done, 1 live DB smoke check remaining) remain untouched.

**Branch:** `feat/approval` (based on `origin/main` @ `e142356`, after PR #28 `feat/workspaces`).
**Code freeze:** `2027-01-06 23:59 WIB` (feature changes stop; maintenance only).

## Locked Owner Decisions (2026-12-23)

1. **Layout:** Card list + right-side `Sheet` detail drawer + URL deep-link `?draft=<uuid>` (using `useSearchParams` from `react-router` v8).
2. **Pre-execution mutations:** Rejection reason (`rejection_reason`) + retry for `failed` drafts (`POST /api/approvals/:id/retry`) in P1; payload editing is deferred to P2.
3. **Post-approval live status:** Supabase Realtime (`postgres_changes` filtered by `workspace_id=eq.<wsId>`) plus short fallback refresh/polling while any item is in `approved` or `executing`.
4. **Bulk actions:** No bulk approve/reject. Every decision remains an explicit single-item human review.
5. **Detail drawer enrichment:** Show concise `contact` summary, `context_file` metadata with signed URL, and `action_draft` audit trail summary from `GET /api/approvals/:id`.

## Cross-Team Coordination & Isolation Boundaries

### Chat AI Frontend Contract (Minimal Stable Seam)

- **Deep-link URL:** `/approvals?draft=<uuid>` opens the target draft in the detail `Sheet` without breaking sidebar active-state matching (`isNavItemActive`).
- **Backward-compatible `ActionDraftResource`:** Preserve all existing keys (`id`, `action_type`, `action_label`, `title`, `summary`, `confidence_score`, `total_amount`, `details`, `status`, `duplicate_warning`, `created_at`). Add new keys additively (`reviewed_at`, `executed_at`, `rejection_reason`, `execution_error`, `retry_count`, `contact_id`, `context_file_id`, `agent_run_id`, `risk_level`, `payload`).
- **Auto-refreshed badge:** Sidebar `pendingApprovalCount` reads backend `meta.counts.pending_review` (never array length), updated via Realtime in Phase 2/3 so Chat AI does not need cross-page callbacks.
- **Boundary:** Do not touch `frontend/src/features/chat/` on this branch.

### PR #29 (`origin/feat/notifications`) Isolation

- PR #29 (`f5268b8`, merge-base `e9f9872`) modifies `backend/src/routes/index.ts` (before PR #28 added `workspacesRoute`), adds `audit-logs` and `notifications` without `requireWorkspace` or `workspace_id` filtering, and still throws raw `error.message` on `500`.
- `execute-approval*.ts` only inserts `channel: 'in_app'`, so there is no schema conflict with PR #29's `telegram` -> `email` channel migration.
- **Boundary:** Do not touch `backend/src/routes/index.ts` on `feat/approval`. In `T7`, read `audit_logs` directly inside the `approvals` module repository scoped by `(user_id, workspace_id)` to avoid blocking on PR #29.

## Context7 MCP Verification Summary

Verified against live manifest versions (`@supabase/supabase-js ^2.120.1`, `react-router ^8.5.5`, `zod ^4.6.7`, `react ^19.3.1`):

- **Supabase Realtime (`/supabase/supabase-js`, `/websites/supabase_guides`):** Subscribe with `supabase.channel(name).on('postgres_changes', { event: '*', schema: 'public', table: 'action_drafts', filter: 'workspace_id=eq.<wsId>' }, handler).subscribe((status) => ...)`. Raw filter format `column=operator.value` (AND via comma) is evaluated server-side; `postgresChangesFilter().eq(...)` is also supported. Always clean up in React 19 `useEffect` via `channel.unsubscribe()` and `supabase.removeChannel(channel)`. RLS applies to `INSERT`/`UPDATE`, while `DELETE` does not check RLS and `old` contains only the primary key.
- **React Router (`/remix-run/react-router`):** `useSearchParams()` from `'react-router'` v8 returns `[searchParams, setSearchParams]`, working in declarative `BrowserRouter` mode to synchronize `?draft=<uuid>` deep-links and drawer state.

## Architecture Decisions

- **Preserve `ApprovalsRepository.list` signature:** `draft-tool.ts` and `read-tools.ts` expect `ActionDraftRowDto[]`. Add `countByStatus` (and helper queries in `approvals.queries.ts`) so chat modules remain untouched.
- **Envelope backward compatibility:** `GET /api/approvals` keeps `{ success, message, data: { items, meta: { total, limit, offset, counts } } }`. Frontend parses `meta` optionally so older responses remain valid during rollout.
- **Dedicated failure column:** Write executor domain failures to `action_drafts.execution_error` instead of `coalesce(summary, $4)`, and clear `execution_error = null` on `markDraftExecuted`.
- **Safe DB errors:** Log sanitized error details server-side via `console.error` and return generic `AppException(500, ...)` messages in `approvals.repository.ts`.
- **File size discipline:** Extract helper modules (`approvals.queries.ts`, `approvals.mapper.ts`) and focused UI sub-components so every hand-written source file stays within the 350-line soft target enforced alongside `check:file-size`.
- **Versioned retry idempotency key:** `T5` must enqueue retries using `exec:${draft.id}:retry:${nextRetryCount}` because `postgres-job-queue.ts` deduplicates on `on conflict (idempotency_key) do nothing`.

## Task List

### Phase 1: Data Integrity, Enriched List API, and Core UI Fixes
- [ ] `T1`: Additive migration (`rejection_reason`, `execution_error`, `retry_count`), fix `markDraftFailed`/`markDraftExecuted`, sanitize DB errors in `approvals.repository.ts`
- [ ] `T2`: Expand `GET /api/approvals` (`status`, `action_type`, escaped `q`, `limit`/`offset`, cross-status `counts`) and additive `ActionDraftResource` fields
- [ ] `T3`: Fix frontend `'executing'` schema bug, separate `failed` tab, bind sidebar `pendingApprovalCount` to `meta.counts`, add filter/search toolbar, align Bahasa Indonesia copy
- [ ] `CP1`: Backend and frontend verification clean, `check:file-size` passing, zero new comments/em dashes/unsafe casts

### Phase 2: Rejection Reasons, Retries, Action Previews, and Detail Sheet
- [ ] `T4`: Optional `decision_note` (`rejection_reason`) on reject + dialog with `Textarea`
- [ ] `T5`: `POST /api/approvals/:id/retry` (`failed` -> `approved`, versioned job key) + UI retry button
- [ ] `T6`: Specific previews for all 6 `action_type` values + right `Sheet` detail drawer + `?draft=<uuid>` deep-link + `confidence_score`/`risk_level` visuals
- [ ] `CP2`: End-to-end review flow verified via focused unit tests and build

### Phase 3: Enriched Relations, Realtime Status, and Final Verification
- [ ] `T7`: Enrich `GET /api/approvals/:id` with concise `contact`, `context_file` metadata + signed URL helper, and `action_draft` audit trail summary
- [ ] `T8`: `useApprovalsRealtime` hook (`postgres_changes` filtered by `workspace_id` + cleanup) + fallback polling for `approved`/`executing` items + mobile/a11y/theme pass
- [ ] `CP3`: Full verification suite clean and attribution updated in `docs/competition.md` if any new shadcn UI primitive is added

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| PR #29 merge conflict & missing `workspace_id` filter | High | Keep `backend/src/routes/index.ts` untouched; read `audit_logs` scoped inside `approvals` |
| Soft file-size limit (350 lines) exceeded | Med | Extract `approvals.queries.ts`, `approvals.mapper.ts`, and focused React sub-components before growing files near 350 lines |
| Retry job silently dropped by `job_queue` dedupe | High | Use versioned idempotency key `exec:${id}:retry:${retryCount}` in `T5` |
| `ILIKE` wildcard abuse in search `q` | Med | Escape `\`, `%`, and `_` and keep queries strictly parameterized and workspace-scoped |
| Live Supabase DB not configured in worktree | Med | Validate migrations statically in unit tests and note manual smoke check pending before release |
