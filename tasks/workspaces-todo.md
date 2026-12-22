# Task Checklist: Multi-Workspace Backend, RLS, and Sidebar Switcher (`#22`)

Companion plan: [tasks/workspaces-plan.md](workspaces-plan.md). Does not replace [tasks/plan.md](plan.md), [tasks/todo.md](todo.md), [tasks/vite-plus-plan.md](vite-plus-plan.md), or [tasks/vite-plus-todo.md](vite-plus-todo.md).

Rules: Max 5 files per task, scopes strictly `S`/`M`, atomic Conventional Commits, zero em dashes, zero explanatory comments in source code/SQL (only required `-- @up` / `-- @down` directives), and Bahasa Indonesia UI copy with foreign technical terms in *italic*.

---

## Phase 0: Prerequisite Gate (PR #25)

### [x] T-W0: Rebase and merge PR #25 (`feat/files`) into `main`
- **Description:** Coordinate completion of PR #25 (`origin/feat/files` @ `765346d`, author `Ozakae`) before writing the `workspaces` migration so `public.context_files` exists cleanly on `main` without competing edits to `backend/src/routes/index.ts`, `backend/src/middleware/auth.ts`, or `action_drafts`.
- **Acceptance criteria:**
  1. PR #25 is rebased onto latest `main` with `backend/src/routes/index.ts` keeping `approvals`, `auth`, `chat`, `health`, and `contexts`, and `backend/src/middleware/auth.ts` preserving `requireAuth` / `requireAuthStrict`.
  2. All 4 required changes from `kjiovani` are resolved: `storage_path` path traversal protection, SVG upload rejection plus raster magic-byte validation, removal of `as unknown as`, and removal of explanatory comments in source code/SQL.
  3. Minor notes addressed or tracked explicitly: English `docs/database.md`, ~16 MB `bodyLimit`, and `contexts.service.ts` (396 lines > 350 soft warning in `check:file-size`).
- **Verification:** `git fetch origin && git merge-base --is-ancestor origin/feat/files origin/main` (or verify PR #25 squash-merge commit on `origin/main`) and `cd backend && bun run test && bun run typecheck && bun run build`.
- **Dependencies:** None (external PR gate)
- **Files likely touched:** None in `feat-workspaces` until PR #25 merges (PR #25 owns its files)
- **Estimated scope:** `M`

---

## Phase 1: Schema, Default Workspace & CRUD API

### [x] T-W1: Add `public.workspaces` migration, domain backfill, `handle_new_user()`, and `seed.ts`
- **Description:** Create a timestamped SQL migration adding `public.workspaces` (`owner_id -> auth.users(id)`, `name`, `slug`, `is_default`, timestamps, partial unique index for 1 default per owner, RLS own `owner_id = auth.uid()`, `grant ... to service_role`), adding `workspace_id` across domain tables (`contacts`, `products`, `action_drafts`, `transactions`, `stock_movements`, `notifications`, `audit_logs`, `conversations`, `chat_messages`, `agent_runs`, `agent_run_events`, `tool_calls`) via nullable -> backfill 1 default workspace per existing user -> `NOT NULL`, replacing `uq_products_user_sku` with `uq_products_workspace_sku`, updating `handle_new_user()` (pinned `search_path = ''`, revoked execute), and updating `seed.ts` to ensure the demo user has a default workspace.
- **Acceptance criteria:**
  1. Migration includes idempotent `-- @up` and complete reversible `-- @down` with matching `revoke` statements.
  2. Existing rows are backfilled deterministically into a single default workspace per user before `SET NOT NULL` is applied.
  3. `handle_new_user()` and `seed.ts` both create a default workspace safely (`on conflict` / idempotent) without leaking privileges.
- **Verification:** `cd backend && bun run migrate && bun run migrate:status && bun run seed && bun test tests/cli/migration-cli.test.ts` (plus rollback check on dev DB).
- **Dependencies:** `T-W0`
- **Files likely touched:**
  - `backend/src/db/migrations/<timestamp>_create_workspaces_and_scope_tables.sql`
  - `backend/src/cli/commands/seed.ts`
  - `backend/tests/cli/migration-cli.test.ts`
- **Estimated scope:** `M`

### [x] T-W2a: Implement `workspaces` DTO, request validation, resource, service, and `assertWorkspaceAccess` seam
- **Description:** Build the core data and business logic layer for multi-workspace CRUD (`list`, `create`, `rename`, `setDefault`, `delete` blocked if last workspace or active default without reassignment), auto-provisioning a default workspace if an authenticated account unexpectedly has none, and exposing the single `assertWorkspaceAccess(userId, workspaceId)` seam helper ready for future `workspace_members` support.
- **Acceptance criteria:**
  1. Repository interface is injected into service functions for `bun test` without a live database.
  2. `assertWorkspaceAccess(userId, workspaceId)` returns the workspace record when owned by `userId` and throws `AppException(404)` (or `403`) otherwise.
  3. `deleteWorkspace` rejects removing the user's final workspace with `409`, and `workspaces.resource.ts` strips internal fields cleanly.
- **Verification:** `cd backend && bun test tests/modules/workspaces.test.ts && bun run typecheck`
- **Dependencies:** `T-W1`
- **Files likely touched:**
  - `backend/src/modules/workspaces/workspaces.dto.ts`
  - `backend/src/modules/workspaces/workspaces.request.ts`
  - `backend/src/modules/workspaces/workspaces.resource.ts`
  - `backend/src/modules/workspaces/workspaces.service.ts`
  - `backend/tests/modules/workspaces.test.ts`
- **Estimated scope:** `M`

### [x] T-W2b: Wire `/api/workspaces` HTTP routes and `requireWorkspace` middleware
- **Description:** Expose `GET /api/workspaces`, `POST /api/workspaces`, `PATCH /api/workspaces/:id`, `PATCH /api/workspaces/:id/default`, and `DELETE /api/workspaces/:id` behind `requireAuth` / `requireAuthStrict`, and implement `requireWorkspace` middleware that reads `X-Workspace-Id`, validates UUID format (`400`), calls `assertWorkspaceAccess(user.id, workspaceId)`, and sets `c.set('workspaceId', ...)` and `c.set('workspace', ...)`.
- **Acceptance criteria:**
  1. Missing or malformed `X-Workspace-Id` header returns `400` JSON envelope on `requireWorkspace`-protected routes.
  2. Foreign workspace UUID returns `404`/`403` and never leaks workspace metadata.
  3. `routes:sync` stays clean with `/api/workspaces` registered in `backend/src/routes/index.ts`.
- **Verification:** `cd backend && bun run routes:sync && bun test tests/modules/workspaces.test.ts && bun run typecheck`
- **Dependencies:** `T-W2a`
- **Files likely touched:**
  - `backend/src/modules/workspaces/workspaces.controller.ts`
  - `backend/src/modules/workspaces/workspaces.route.ts`
  - `backend/src/middleware/workspace.ts`
  - `backend/src/routes/index.ts`
- **Estimated scope:** `S`

### [x] Checkpoint 1: Schema, Default Workspace & CRUD API
- [x] `cd backend && bun run routes:sync && bun run check:file-size && bun run test && bun run typecheck && bun run build` passes (remote DB migration intentionally not run on this branch).
- [x] `workspaces` CRUD endpoints enforce auth, ownership, single-default invariant, and last-workspace delete guard.
- [x] `check:file-size` reports zero errors and no new warnings.

---

## Phase 2: Backend Workspace Isolation (`approvals`, `jobs`, `chat`, `contexts`)

### [x] T-W3a: Extract `approvals.repository.ts` and scope `approvals` module by `workspace_id`
- **Description:** Extract `supabaseApprovalsRepository` out of `approvals.service.ts` (currently 367 lines, WARN) into `approvals.repository.ts`, require `requireWorkspace` on all `/api/approvals` routes, and filter every list/find/create/transition/decideWithOutbox/delete query by both `user_id` and `workspace_id`.
- **Acceptance criteria:**
  1. `approvals.service.ts` and `approvals.repository.ts` are each well below `350` lines.
  2. Every `/api/approvals` endpoint requires `X-Workspace-Id` via `requireWorkspace` and rejects drafts belonging to another workspace.
  3. `decideWithOutbox` enqueues `execute_approved_action` with `workspace_id`.
- **Verification:** `cd backend && bun run check:file-size && bun run typecheck`
- **Dependencies:** `CP1`
- **Files likely touched:**
  - `backend/src/modules/approvals/approvals.dto.ts`
  - `backend/src/modules/approvals/approvals.repository.ts`
  - `backend/src/modules/approvals/approvals.service.ts`
  - `backend/src/modules/approvals/approvals.controller.ts`
  - `backend/src/modules/approvals/approvals.route.ts`
- **Estimated scope:** `M`

### [x] T-W3b: Scope `job_queue` payloads and post-approval executor by `workspace_id`
- **Description:** Add `workspace_id` to `AgentRunJobPayload` and `ExecuteApprovedActionJobPayload`, validate it with Zod in `execute-approval.ts`, assert `draft.workspace_id === payload.workspace_id` inside `claimApprovedDraft`, and scope all `products`, `transactions`, `stock_movements`, `audit_logs`, and `notifications` reads/writes to that `workspace_id`.
- **Acceptance criteria:**
  1. Invalid or missing `workspace_id` in `execute_approved_action` job payload fails validation safely without mutating state.
  2. Referencing a `product_id` from another workspace fails with `DomainExecutionError` and leaves stock unchanged.
  3. Inserted `transactions`, `stock_movements`, `audit_logs`, and `notifications` carry the draft's `workspace_id`.
- **Verification:** `cd backend && bun run check:file-size && bun run typecheck`
- **Dependencies:** `T-W3a`
- **Files likely touched:**
  - `backend/src/jobs/job-queue.dto.ts`
  - `backend/src/jobs/handlers/execute-approval.dto.ts`
  - `backend/src/jobs/handlers/execute-approval.repository.ts`
  - `backend/src/jobs/handlers/execute-approval.ts`
  - `backend/src/jobs/handlers/execute-draft-actions.ts`
- **Estimated scope:** `M`

### [x] T-W3c: Add cross-workspace isolation tests for `approvals` and executor
- **Description:** Update and expand unit tests for `approvals` and `execute-approval` to verify strict workspace scoping, outbox `workspace_id` propagation, and cross-workspace IDOR rejections.
- **Acceptance criteria:**
  1. Tests verify workspace A cannot list, view, decide, or delete drafts owned by workspace B (even under the same `user_id`).
  2. Executor tests verify mismatched `workspace_id` payload or foreign `product_id` is rejected with zero side effects.
- **Verification:** `cd backend && bun test tests/modules/approvals.test.ts tests/jobs/execute-approval.test.ts`
- **Dependencies:** `T-W3b`
- **Files likely touched:**
  - `backend/tests/modules/approvals.test.ts`
  - `backend/tests/jobs/execute-approval.test.ts`
- **Estimated scope:** `S`

### [x] T-W4a: Scope `chat` schemas, transactions, repository, service, and controller by `workspace_id`
- **Description:** Thread `workspaceId` through `conversations`, `chat_messages`, `agent_runs`, `agent_run_events`, and `tool_calls` queries and atomic `enqueueMessageRunInTransaction` (including `agent_run` job payload), while preserving user-level or workspace-level rate limits cleanly.
- **Acceptance criteria:**
  1. `enqueueMessageRunInTransaction` verifies `conversation_id` belongs to both `user_id` and `workspace_id` and embeds `workspace_id` in the `agent_run` job payload.
  2. `cancelRunInTransaction` and all read queries filter by `user_id` and `workspace_id`.
- **Verification:** `cd backend && bun run check:file-size && bun run typecheck`
- **Dependencies:** `T-W3b`
- **Files likely touched:**
  - `backend/src/modules/chat/chat.schemas.ts`
  - `backend/src/modules/chat/chat.transactions.ts`
  - `backend/src/modules/chat/chat.repository.ts`
  - `backend/src/modules/chat/chat.service.ts`
  - `backend/src/modules/chat/chat.controller.ts`
- **Estimated scope:** `M`

### [x] T-W4b: Protect `chat` routes with `requireWorkspace`, split `agent.repository.ts`, and update `chat` tests
- **Description:** Attach `requireWorkspace` to `chat.route.ts`, add `workspace_id` scoping to `agent.repository.ts` (extracting cohesive assistant-message or event helper so `agent.repository.ts` stays below `350` lines instead of expanding from `346`), and add cross-workspace isolation assertions in `chat.test.ts`.
- **Acceptance criteria:**
  1. `agent.repository.ts` remains `<= 350` lines with zero new `check:file-size` warnings.
  2. All `/api/chat/*` routes enforce `X-Workspace-Id` and return `404` for conversations/runs in another workspace of the same user.
- **Verification:** `cd backend && bun test tests/modules/chat/chat.test.ts && bun run check:file-size`
- **Dependencies:** `T-W4a`
- **Files likely touched:**
  - `backend/src/modules/chat/chat.route.ts`
  - `backend/src/modules/chat/agent/agent.dto.ts`
  - `backend/src/modules/chat/agent/agent.repository.ts`
  - `backend/src/modules/chat/agent/agent-message.helper.ts`
  - `backend/tests/modules/chat/chat.test.ts`
- **Estimated scope:** `M`

### [x] T-W5: Scope `read-tools`, `draft-tool`, and `run-orchestrator` by `workspace_id`
- **Description:** Pass `workspaceId` into `agent_run` job validation in `run-orchestrator.ts` (currently 335 lines), `read-tools.ts` (338 lines), and `draft-tool.ts`, ensuring `read_products`, `read_contacts`, `read_approvals_history`, and `create_action_draft` (including `contact_id` ownership check and duplicate warning lookup) only touch the run's workspace. Extract small helper code if edits would push `read-tools.ts` or `run-orchestrator.ts` above `350` lines.
- **Acceptance criteria:**
  1. `agent_run` handler validates `workspace_id` UUID from job payload and rejects runs belonging to a different workspace.
  2. Tools cannot read products/contacts/approvals or attach a `contact_id` from another workspace.
  3. `read-tools.ts` and `run-orchestrator.ts` remain `<= 350` lines (do not expand `worker-runner.ts` at `385` lines).
- **Verification:** `cd backend && bun test tests/modules/chat/ && bun run check:file-size`
- **Dependencies:** `T-W4b`
- **Files likely touched:**
  - `backend/src/modules/chat/tools/read-tools.ts`
  - `backend/src/modules/chat/tools/draft-tool.ts`
  - `backend/src/modules/chat/agent/run-orchestrator.ts`
  - `backend/tests/modules/chat/read-tools.test.ts`
  - `backend/tests/modules/chat/draft-tool.test.ts`
- **Estimated scope:** `M`

### [x] T-W6: Add `context_files.workspace_id` foreign key and enforce workspace ownership in `contexts`
- **Description:** After PR #25 merges (`T-W0`), backfill any null `context_files.workspace_id` rows to the owner's default workspace, add the FK to `public.workspaces(id)` (`NOT NULL` or strict backfill policy matching PR #25 schema), enforce `requireWorkspace` on `/api/contexts`, and verify ownership in `contexts.service.ts` (keeping it `<= 350` lines if still over warning after PR #25).
- **Acceptance criteria:**
  1. Migration adds FK constraint `context_files_workspace_id_fkey` and complete `-- @down`.
  2. `contexts` list/upload/duplicate hash checks strictly filter by `user_id` and verified `workspace_id` rather than trusting raw query/body UUIDs.
  3. Cross-workspace `context_files` test confirms zero leakage and zero duplicate collision across outlets.
- **Verification:** `cd backend && bun run migrate && bun test tests/modules/contexts.test.ts && bun run check:file-size`
- **Dependencies:** `T-W0`, `CP1`
- **Files likely touched:**
  - `backend/src/db/migrations/<timestamp>_add_context_files_workspace_fk.sql`
  - `backend/src/modules/contexts/contexts.service.ts`
  - `backend/src/modules/contexts/contexts.route.ts`
  - `backend/tests/modules/contexts.test.ts`
- **Estimated scope:** `S`

### [x] Checkpoint 2: Backend Workspace Isolation & IDOR Gate
- [x] `cd backend && bun run test && bun run typecheck && bun run build` passes with zero errors (`120 pass, 0 fail, 1104 expect() calls`).
- [x] `check:file-size` shows zero errors and reduced warning count (`approvals.service.ts` cleared; only untouched `worker-runner.ts` 385 remains).
- [x] Negative cross-workspace tests pass for `workspaces`, `approvals`, `execute-approval`, `chat`, tools, and `contexts`.

---

## Phase 3: Frontend Workspace Context, Switcher UI, `/settings` & Refetch

### [x] T-W7: Add `dropdown-menu.tsx`, `dialog.tsx`, `WorkspaceContext`, and `X-Workspace-Id` header injection
- **Description:** Add shadcn/ui `dropdown-menu.tsx` and `dialog.tsx` (using already-installed `radix-ui` / `shadcn`, no `collapsible.tsx`), create `workspace-context.ts` and `WorkspaceContext.tsx` under `frontend/src/features/workspaces/` (loads user's workspaces, picks stored ID from `localStorage` keyed by `user.id` or falls back to default workspace, exposes `activeWorkspaceId`, `activeWorkspace`, `workspaces`, `setActiveWorkspace`, `refreshWorkspaces`), and inject `X-Workspace-Id` centrally in `frontend/src/lib/api-client.ts`.
- **Acceptance criteria:**
  1. `apiRequest<T>()` attaches `X-Workspace-Id` when an active workspace is registered (and allows skipping for `/api/workspaces` bootstrap requests or explicit overrides).
  2. Invalid/deleted workspace ID in `localStorage` falls back automatically to the account's default workspace without crashing.
  3. Zero changes to `frontend/src/config/navigation.ts` or `features:sync` pruning behavior.
- **Verification:** `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `CP2`
- **Files likely touched:**
  - `frontend/src/components/ui/dropdown-menu.tsx`
  - `frontend/src/components/ui/dialog.tsx`
  - `frontend/src/features/workspaces/context/workspace-context.ts`
  - `frontend/src/features/workspaces/context/WorkspaceContext.tsx`
  - `frontend/src/lib/api-client.ts`
- **Estimated scope:** `M`

### [x] T-W8: Build `WorkspaceSwitcher` (`version-switcher.tsx` pattern) and `CreateWorkspaceDialog` in `AppSidebar`
- **Description:** Implement `workspaces.api.ts` (`list`, `create`, `rename`, `setDefault`, `delete`), `WorkspaceSwitcher` following shadcn/ui `components/version-switcher.tsx` (`DropdownMenu` + `SidebarMenuButton` + `ChevronsUpDown` + `Check` + quick action to open `CreateWorkspaceDialog` and link to `/settings`), wrap `AuthenticatedShell` in `WorkspaceProvider`, and render `WorkspaceSwitcher` inside `SidebarHeader` in `AppSidebar` (accessible on desktop expanded, icon collapsed, and mobile sheet).
- **Acceptance criteria:**
  1. UI copy is in Bahasa Indonesia with foreign technical terms in *italic*, semantic light/dark tokens, `44px` minimum mobile touch targets, `cursor-pointer` / `cursor-not-allowed`, and visible `focus-visible` outlines.
  2. Switching workspace updates `activeWorkspaceId` and `localStorage`, showing a checkmark next to the active outlet.
  3. Quick creation via dialog adds the new workspace, refreshes the list, and selects it immediately with clear error states.
- **Verification:** `cd frontend && bun run lint && bun run build && bun run test`
- **Dependencies:** `T-W7`
- **Files likely touched:**
  - `frontend/src/features/workspaces/api/workspaces.api.ts`
  - `frontend/src/features/workspaces/components/workspace-switcher.tsx`
  - `frontend/src/features/workspaces/components/create-workspace-dialog.tsx`
  - `frontend/src/components/custom/app-sidebar.tsx`
  - `frontend/src/App.tsx`
- **Estimated scope:** `M`

### [x] T-W9: Add workspace management section to `/settings` and frontend unit tests
- **Description:** Create `WorkspaceSettingsSection` allowing owners to view all workspaces, create a new workspace, rename an existing workspace, set the default workspace, and delete non-final workspaces with confirmation (`AlertDialog` / `confirm-action-dialog.tsx`), mount it in `SettingsPage`, export public helpers from `features/workspaces/index.ts`, and add unit tests for workspace storage/fallback logic and API validation.
- **Acceptance criteria:**
  1. Rename, set default, and delete flows refresh `WorkspaceContext` and keep `activeWorkspaceId` valid (switching to default if active workspace is deleted).
  2. Delete button is disabled (`cursor-not-allowed`) when only 1 workspace remains.
  3. Unit tests cover `localStorage` keying by `user.id`, fallback on stale ID, and runtime envelope guards.
- **Verification:** `cd frontend && bun run test && bun run lint && bun run build`
- **Dependencies:** `T-W8`
- **Files likely touched:**
  - `frontend/src/features/workspaces/components/workspace-settings-section.tsx`
  - `frontend/src/features/workspaces/index.ts`
  - `frontend/src/features/settings/pages/settings.page.tsx`
  - `frontend/tests/workspaces.test.ts`
- **Estimated scope:** `S`

### [x] T-W10: Wire `useApprovals(activeWorkspaceId)` to abort, reset, and refetch on switch
- **Description:** Update `useApprovals` and `getApprovals` to accept `activeWorkspaceId: string | null`, wait until an active workspace is ready before fetching, abort any in-flight request via `AbortController` when switching workspaces, clear stale `items` and `pendingDecision`, refetch fresh data for the newly active workspace, and add focused tests.
- **Acceptance criteria:**
  1. Switching from workspace A to workspace B immediately aborts pending A requests and never flashes workspace A drafts under workspace B.
  2. `pendingApprovalCount` badge in `AppSidebar` updates to reflect the newly active workspace.
  3. Deciding a draft in workspace B sends the matching `X-Workspace-Id` header and updates only workspace B's list.
- **Verification:** `cd frontend && bun run test && bun run lint && bun run build`
- **Dependencies:** `T-W8`
- **Files likely touched:**
  - `frontend/src/features/approvals/hooks/useApprovals.ts`
  - `frontend/src/features/approvals/api/getApprovals.ts`
  - `frontend/tests/approvals.test.ts`
- **Estimated scope:** `S`

### [x] Checkpoint 3: End-to-End Frontend & Pre-PR Gate
- [x] `cd frontend && bun install --frozen-lockfile && bun run test && bun run lint && bun run build` passes cleanly.
- [x] `cd backend && bun run routes:sync && bun run check:file-size && bun run test && bun run typecheck && bun run build` passes cleanly.
- [x] Relative markdown links verified, zero em dashes, zero explanatory comments added, and `git status -s` clean before opening PR.
- [ ] Manual browser smoke check against a live Supabase DB (with `2026-12-22_230000_create_workspaces_and_scope_tables.sql` applied) confirms switching, creating, renaming, setting default, and deleting workspaces in light/dark modes and mobile viewport.
