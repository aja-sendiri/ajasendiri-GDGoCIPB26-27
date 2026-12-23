# Implementation Plan: Multi-Workspace Backend, RLS, and Sidebar Switcher (`#22`)

## Overview

Enable a single Artha account to own and switch between multiple isolated workspaces (outlets) across the database, backend API, background worker jobs, and frontend sidebar. This plan lives in separate files (`tasks/workspaces-plan.md` and `tasks/workspaces-todo.md`) so the completed plans in [tasks/plan.md](plan.md), [tasks/todo.md](todo.md), [tasks/vite-plus-plan.md](vite-plus-plan.md), and [tasks/vite-plus-todo.md](vite-plus-todo.md) remain untouched.

## Locked Decisions (2026-12-22)

1. **Switcher UI pattern:** Follow **`components/version-switcher.tsx`** from the shadcn/ui sidebar blocks (`https://ui.shadcn.com/blocks/sidebar`: `DropdownMenu` + `SidebarMenuButton` + `ChevronsUpDown` + `Check`). Add `dropdown-menu.tsx` (not `collapsible.tsx`) plus `dialog.tsx` for quick workspace creation.
2. **Active scope mode:** **Require 1 active workspace (MVP).** No `"Semua Workspace"` cross-workspace aggregation mode in this release; every read/write and Chat AI flow operates inside exactly one selected workspace.
3. **Ownership model:** **Single-owner multi-workspace first.** Model ownership via `workspaces.owner_id = auth.uid()` and isolate access checks behind a single seam helper `assertWorkspaceAccess(userId, workspaceId)` so future expansion to `workspace_members` requires minimal refactoring.
4. **Creation and management UX:** **Quick create dialog inside `WorkspaceSwitcher` plus full management in `/settings`** (list workspaces, rename, set default workspace, and delete when unblocked).
5. **Sequencing with PR #25 (`feat/files`):** **Rebase and merge PR #25 into `main` first** before writing or applying the `workspaces` migration and `context_files.workspace_id` foreign key.
6. **Workspace scope transport (default architecture):** Pass the active workspace via the **`X-Workspace-Id` HTTP header**, injected centrally in `frontend/src/lib/api-client.ts`, persisted in `localStorage` keyed by `user.id`, and validated against `workspaces.owner_id = user.id` in backend middleware `requireWorkspace`.

## Live Baseline Snapshot (`origin/main` @ `f68554f`)

- **Database schema (15 tables, zero `workspace_id`):**
  - `0001_initial_schema.sql`: `profiles`, `contacts`, `products`, `documents`, `action_drafts`, `transactions`, `stock_movements`, `notifications`, `audit_logs`.
  - `2026-12-22_164000_create_chat_agent_tables.sql`: `conversations`, `chat_messages`, `agent_runs`, `agent_run_events`, `tool_calls`.
  - `2026-12-22_164100_create_job_queue_and_draft_links.sql`: `job_queue` (no `user_id`, no `workspace_id`, global unique `idempotency_key`).
  - No `workspaces` or `workspace_members` table exists; no separate `invoices` or `purchase_orders` tables exist (represented via `action_drafts.action_type` and `transactions.status = 'draft'`).
  - `handle_new_user()` (latest in `2026-12-21_190600_add_avatar_url_to_profiles.sql`) and `backend/src/cli/commands/seed.ts` only create/upsert `public.profiles`.
- **PR #25 (`origin/feat/files` @ `765346d`, author `Ozakae`, merge-base `1a1a5c2`):**
  - Status: `CONFLICTING` / `DIRTY` against `main` (`backend/src/routes/index.ts` and `backend/src/middleware/auth.ts` drift) and `CHANGES_REQUESTED` from `kjiovani`.
  - Adds `public.context_files` with nullable `workspace_id uuid` (no FK to `workspaces`), partial index `idx_context_files_workspace_id`, RLS checking only `auth.uid() = user_id`, and `2026-12-22_152411_unify_documents_into_context_files.sql` (drops `documents`, replaces `action_drafts.document_id` with `context_file_id`).
  - Required review items before merge: path traversal guard on `storage_path`, reject SVG uploads + verify raster magic bytes, remove `as unknown as`, and remove explanatory comments in code/SQL. Minor notes: keep `docs/database.md` in English, add ~16 MB `bodyLimit`, and note `contexts.service.ts` is 396 lines (>350 soft warning in `check:file-size`).
- **Backend guardrails (`bun run check:file-size` passed: 122 files, 2 warnings, 0 errors):**
  - Warnings (`351-500`): `backend/src/jobs/worker-runner.ts` (`385`), `backend/src/modules/approvals/approvals.service.ts` (`367`).
  - Near warning (`296-346`): `agent.repository.ts` (`346`), `read-tools.ts` (`338`), `run-orchestrator.ts` (`335`), `lib/ai.ts` (`327`), `postgres-job-queue.ts` (`316`), `execute-approval.ts` (`296`).
- **Frontend state:**
  - `frontend/src/components/ui/` has 16 primitives (`alert-dialog`, `alert`, `badge`, `button`, `card`, `empty`, `input-otp-context`, `input-otp`, `input`, `separator`, `sheet`, `sidebar`, `skeleton`, `sonner`, `tabs`, `tooltip`). Missing `dropdown-menu.tsx` and `dialog.tsx` (`radix-ui@^1.9.1` and `shadcn@^4.24.1` are already installed).
  - `AppSidebar` renders a static brand header inside `<Sidebar collapsible="icon">`.
  - `useApprovals.ts` is the only live backend consumer; Dashboard, Chat AI, Files, Notifications, and Settings are still mock/placeholder pages.
  - `features:sync` (`frontend/plop-helpers/sync-features.js`) prunes deleted feature folders matching `entry.id`; placing switcher components in `src/features/workspaces/` (without a sidebar nav item) keeps route sync safe.

## Dependency Graph

```text
T-W0 (PR #25 feat/files rebased & merged into main)
  |
  v
T-W1 (Migration: workspaces + workspace_id backfill + handle_new_user + seed)
  |
  v
T-W2a (workspaces dto/request/resource/service + assertWorkspaceAccess seam)
  |
  v
T-W2b (workspaces controller/route + requireWorkspace middleware + routes/index.ts)
  |
  v
[CP1: Schema, Default Workspace & CRUD API]
  |
  +--> T-W3a (extract approvals.repository.ts + scope approvals module)
  |      |
  |      v
  |    T-W3b (scope job_queue payload + execute-approval & draft actions)
  |      |
  |      v
  |    T-W3c (approvals & executor cross-workspace IDOR tests)
  |
  +--> T-W4a (scope chat schemas/transactions/repository/service/controller)
  |      |
  |      v
  |    T-W4b (scope chat route + agent.repository split + chat tests)
  |      |
  |      v
  |    T-W5 (scope read-tools, draft-tool, run-orchestrator + tests)
  |
  +--> T-W6 (context_files FK -> workspaces + contexts ownership & tests)
         |
         v
       [CP2: Backend Workspace Isolation & IDOR Gate]
         |
         v
       T-W7 (dropdown-menu.tsx, dialog.tsx, WorkspaceContext, api-client header)
         |
         +--> T-W8 (WorkspaceSwitcher in AppSidebar + CreateWorkspaceDialog + App.tsx)
         |
         +--> T-W9 (Workspace management section in /settings + frontend tests)
         |
         +--> T-W10 (useApprovals(activeWorkspaceId) abort/reset/refetch + tests)
                |
                v
              [CP3: End-to-End Frontend & Pre-PR Gate]
```

## Task List

Detailed acceptance criteria, verification commands, dependencies, file lists, and scopes live in [tasks/workspaces-todo.md](workspaces-todo.md).

- **Phase 0: Prerequisite Gate** (`T-W0`)
- **Phase 1: Schema, Default Workspace & CRUD API** (`T-W1`, `T-W2a`, `T-W2b`) -> **CP1**
- **Phase 2: Backend Workspace Isolation (`approvals`, `jobs`, `chat`, `contexts`)** (`T-W3a`, `T-W3b`, `T-W3c`, `T-W4a`, `T-W4b`, `T-W5`, `T-W6`) -> **CP2**
- **Phase 3: Frontend Workspace Context, Switcher UI, `/settings` & Refetch** (`T-W7`, `T-W8`, `T-W9`, `T-W10`) -> **CP3**

## Architecture Notes

- **Database schema invariants:**
  - `public.workspaces` columns: `id uuid primary key default gen_random_uuid()`, `owner_id uuid not null references auth.users(id) on delete cascade`, `name text not null`, `slug text`, `is_default boolean not null default false`, `created_at`, `updated_at`.
  - Enforce at most one default workspace per owner with a partial unique index `uq_workspaces_owner_default on public.workspaces (owner_id) where is_default = true`.
  - Every `service_role` grant follows [docs/database.md](../docs/database.md): `grant select, insert, update, delete on public.workspaces to service_role;` and matching `revoke` in `-- @down`.
  - Pin `set search_path = ''` and revoke `execute` from `public, anon, authenticated` on updated `handle_new_user()` (`security definer`).
  - Backfill flow in `T-W1`: add nullable `workspace_id`, insert one default workspace per existing `auth.users` row (preferring `profiles.business_name` or `'Workspace Utama'`), populate `workspace_id` on all domain tables, then enforce `ALTER COLUMN workspace_id SET NOT NULL`.
  - Replace `uq_products_user_sku (user_id, sku)` with `uq_products_workspace_sku (workspace_id, sku) where sku is not null` so two outlets can share identical SKUs. Keep `idempotency_key` unique constraints scoped cleanly (either `(workspace_id, idempotency_key)` or `(user_id, idempotency_key)`; prefer `(workspace_id, idempotency_key)` where retry keys are workspace-local).
- **Zero cross-workspace leak (`service_role` bypasses RLS):**
  - Every backend query must filter by both `user_id` and `workspace_id` after `requireWorkspace` calls `assertWorkspaceAccess(user.id, workspaceId)`.
  - Every cross-table reference (`contact_id`, `product_id`, `conversation_id`, `action_draft_id`, `context_file_id`) must verify ownership inside the **same** `workspace_id`.
  - `job_queue` payloads (`agent_run`, `execute_approved_action`) must include `workspace_id`, validated by Zod in worker handlers and matched against the DB row during atomic claim (`draft.workspace_id = payload.workspace_id`).
- **Module layout & file-size discipline:**
  - Extract `approvals.repository.ts` in `T-W3a` to eliminate the `367`-line warning on `approvals.service.ts` before adding `workspace_id` parameters.
  - Keep `agent.repository.ts` (`346`), `read-tools.ts` (`338`), `run-orchestrator.ts` (`335`), and `contexts.service.ts` (`396` on PR #25) within the `<= 350` soft target by extracting cohesive role-named helpers rather than stuffing extra lines into near-limit files. Do not touch `worker-runner.ts` (`385`) unless strictly required.
- **Language & UI standards:**
  - User-facing UI copy (workspace switcher labels, dialogs, `/settings`, errors) must be in Bahasa Indonesia with foreign technical terms in *italic*, matching [AGENTS.md](../AGENTS.md) and [docs/frontend.md](../docs/frontend.md).
  - Verify light/dark semantic tokens, `44px` minimum mobile touch targets, `cursor-pointer` / `cursor-not-allowed`, visible `focus-visible` outlines, and zero em dashes.
- **Code freeze awareness:**
  - Tech League 2026 code freeze is `2027-01-06 23:59 WIB` (see [docs/competition.md](../docs/competition.md)). Defer `workspace_members` collaboration and `"Semua Workspace"` aggregation until post-freeze/post-MVP.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Cross-workspace data leak / IDOR because `getSupabaseAdmin()` bypasses RLS | High | Centralize ownership verification in `assertWorkspaceAccess(userId, workspaceId)` via `requireWorkspace`, always filter queries by both `user_id` and `workspace_id`, validate FK ownership within the same workspace, and add negative cross-workspace tests in `T-W3c`, `T-W4b`, `T-W5`, and `T-W6` |
| `job_queue` outbox executes without `workspace_id` context | High | Add `workspace_id` to `AgentRunJobPayload` and `ExecuteApprovedActionJobPayload`, require Zod UUID validation in worker handlers, and assert `workspace_id` matches during `claimApprovedDraft` and `claimRun` |
| Migration backfill fails or breaks existing user rows before `SET NOT NULL` | High | Use a deterministic three-step migration (`ADD NULL` -> insert 1 default workspace per existing `auth.users` & update rows -> `SET NOT NULL`), include complete `-- @down`, and test on a populated database with `migrate`, `migrate:rollback`, and `migrate:status` |
| Unique constraint collision across outlets (`uq_products_user_sku`, `idempotency_key`) | Med | Replace `uq_products_user_sku` with `uq_products_workspace_sku` (`where sku is not null`) and scope draft/chat idempotency keys to `(workspace_id, idempotency_key)` so outlets do not block each other |
| PR #25 (`origin/feat/files`) merge conflicts & unvalidated `workspace_id` | High | Enforce `T-W0` first: rebase/merge PR #25 with `kjiovani`'s 4 review fixes and `routes/index.ts` conflict resolution before writing `T-W1` and `T-W6` (`context_files.workspace_id` FK) |
| File-size guard failure (`> 500` hard cap or expanding `> 350` warnings) | Med | Extract `approvals.repository.ts` in `T-W3a`, split near-limit `agent.repository.ts` / `read-tools.ts` / `run-orchestrator.ts` helpers during `T-W4b` / `T-W5`, and run `cd backend && bun run check:file-size` at every checkpoint |
| Stale UI state or race condition during workspace switching | Med | Abort in-flight requests via `AbortController`, reset `pendingDecision`/items on `activeWorkspaceId` change in `T-W10`, and key `localStorage` persistence by `user.id` (falling back to the default workspace if a stored ID is deleted or unauthorized) |
| Default workspace deletion leaves account with zero active workspaces | Med | Reject `DELETE /api/workspaces/:id` with `409` when deleting the user's last remaining workspace (or default workspace without reassigning default) and disable destructive actions cleanly in `/settings` |

## Open Follow-Ups (Post-MVP, Not Blocking)

- Optional `workspace_members` table and role-based policies (built behind the `assertWorkspaceAccess` seam).
- Optional `"Semua Workspace"` read-only aggregation mode for Dashboard KPIs and Approvals.
- Update `docs/database.md`, `docs/backend.md`, `docs/frontend.md`, and `docs/competition.md` attribution log (if new shadcn primitives/assets warrant logging) during pre-PR wrap-up.
