# Todo: Refine Approval (#63)

Companion plan: [tasks/refine-approval-plan.md](refine-approval-plan.md).

## Phase 1: Foundation, Copy & Crosscheck Hygiene

- [x] Create branch `feat/refine-approval` from `main` (`b4cd687`).
- [x] Crosscheck `backend/src/modules/approvals/*` (all 12 files read; ownership filters, atomic transactions, payload/audit sanitization verified; 23/23 backend approval tests pass).
- [x] Update sidebar label `'Approval'` to `'Persetujuan'` in `frontend/src/config/navigation.ts` and update `frontend/tests/navigation-and-user.test.ts`.
- [x] Simplify `ApprovalsPage` header copy (`"Persetujuan"`) in `frontend/src/features/approvals/pages/approvals.page.tsx`.
- [x] Migrate all 44 `../` relative imports in `frontend/src/features/approvals/` to `@/features/approvals/...`.

## Checkpoint: Foundation

- [x] `cd frontend && bun run lint && bun run test` passes.

## Phase 2: Desktop UI/UX Simplification

- [x] Refine `ApprovalToolbar` with compact `Muat ulang` button (spinner when refreshing) and smooth ease-in-out filter reset button when search/filter is active (preserve Select ARIA & test contracts).
- [x] Refine `ApprovalListLoading` (3 proportional skeleton cards), `ApprovalPagination` (compact responsive spacing while preserving `approvals-url-state.test.ts` assertions), and wire `isRefreshing`/`onRefresh` into `ApprovalToolbar`.
- [x] Simplify `ApprovalCard` desktop layout: clean metadata header, prominent Rupiah amount when present, cap inline details to 4 items with overflow hint (`+N rincian lainnya`), remove raw `action_type` mono label from card footer.

## Checkpoint: Desktop Core

- [x] `cd frontend && bun run lint && bun run build` passes and changed files stay `<= 350` lines.

## Phase 3: Dedicated Mobile UI & Detail Sheet

- [x] Add dedicated compact mobile layout in `ApprovalCardMobile` (`md:hidden`) with accessible stretched heading button (no nested buttons or block inside `<button>`), capped highlights, `>= 44px` `+N rincian lainnya` trigger, and 2-column side-by-side `Tolak` / `Setujui` action buttons.
- [x] Upgrade `ApprovalDetailSheet` to adaptive mobile bottom sheet (`side="bottom"` when `useIsMobile()`, rounded top corners, grab handle, `max-h-[90dvh]`, safe-area sticky 2-column action footer) and show technical `action_type` metadata inside the sheet.
- [x] Add/update unit tests in `frontend/tests/approvals.test.ts` covering refined card, canonical label anti-spoofing, non-pending mobile states, `ApprovalPayloadPreview` details preservation, toolbar reset wrapper, and 3 loading skeletons.

## Checkpoint: Review Gate & Complete

- [x] `cd frontend && bun run test && bun run lint && bun run build` passes.
- [x] `cd backend && bun run check:file-size` passes (0 errors, no modified file > 350 lines).
- [x] Parallel read-only subagent review (`research`, `Model: "inherit"`) for `security.md` and `review.md`.
- [x] Single fix pass applied for all verified review & UI security findings + targeted QA re-check.
- [x] Verify no new comments (`/no-comment`), no em dashes, light/dark semantic tokens, and competition compliance (no new deps/PII).
- [x] Update `.agent-workflow/state.md` and STOP before `git commit`, `git push`, or PR.
