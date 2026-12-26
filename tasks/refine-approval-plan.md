# Implementation Plan: Refine Approval (#63)

## Overview

Refine the `/approvals` experience on branch `feat/refine-approval` to fulfill Issue #63 (assigned by `@kjiovani`): simplify desktop UI/UX, add a dedicated mobile-first approval card and bottom-sheet detail experience, ensure full responsiveness across viewports, verify all approval flows, align navigation copy to Bahasa Indonesia (`Persetujuan`), and crosscheck backend and frontend approval modules.

## Architecture Decisions

- **Adaptive mobile detail sheet:** Reuse existing `useIsMobile()` (`frontend/src/hooks/use-mobile.ts`) inside `ApprovalDetailSheet` to render a `side="bottom"` drawer on mobile (`< 768px`, rounded top corners, handle indicator, `max-h-[90dvh]`, safe-area footer) and `side="right"` (`sm:max-w-lg`) on desktop.
- **Dedicated mobile card layout:** Keep a single semantic, keyboard-accessible structure in `ApprovalCard` with a compact mobile layout (`md:hidden`) featuring a tappable summary header/body button (no nested interactive elements), prominent Rupiah amount, capped inline highlights (`+N rincian lainnya`), and a 2-column side-by-side `Tolak` / `Setujui` action bar (`>= 44px` tap targets). Move raw `action_type` (`font-mono`) out of list cards into `ApprovalDetailSheet`.
- **Preserve URL-state & pagination test contracts:** Keep existing `ApprovalPagination` and `ApprovalToolbar` labels/ARIA/breakpoint tokens asserted by `frontend/tests/approvals-url-state.test.ts` (`lg:flex-row`, no `md:flex-row`, `Menampilkan `, `1-50`, `50 per halaman`, `Sebelumnya`, `Berikutnya`, shadcn `Select`).
- **Backend stability:** Crosscheck confirmed `backend/src/modules/approvals/*` enforces `user_id` + `workspace_id` ownership filters, atomic `WHERE status = ...` transactions with outbox enqueue, payload/audit key sanitization, and 23/23 passing tests. Avoid breaking API response/error contracts unnecessarily; document any advisory follow-ups in the PR summary.
- **Import standardization:** Convert all 44 `../` relative imports in `frontend/src/features/approvals/` to `@/features/approvals/...` per `AGENTS.md`.
- **Hygiene & motion:** Zero new code comments (`/no-comment`), smooth ease-in-out motion with `motion-reduce:transition-none`, files kept `<= 350` lines (soft cap), Bahasa Indonesia copy without em dashes.

## Task List

Tasks are tracked in [tasks/refine-approval-todo.md](refine-approval-todo.md):

### Phase 1: Foundation, Copy & Crosscheck Hygiene
- Task 1: Backend & frontend approvals crosscheck (verify edge cases & contracts).
- Task 2: Rename sidebar label `'Approval'` to `'Persetujuan'` and update `ApprovalsPage` header copy.
- Task 3: Migrate 44 relative imports (`../`) in `frontend/src/features/approvals/` to `@/`.

### Checkpoint: Foundation
- Backend approval tests and frontend tests/lint pass after copy + import cleanup.

### Phase 2: Desktop UI/UX Simplification
- Task 4: Refine `ApprovalToolbar` with compact refresh trigger and smooth ease-in-out filter reset action.
- Task 5: Refine `ApprovalListLoading` (3 card skeletons), `ApprovalPagination` spacing, and `ApprovalList` layout.
- Task 6: Simplify `ApprovalCard` desktop hierarchy (move raw `action_type` to detail sheet, cap inline details with overflow hint).

### Checkpoint: Desktop Core
- Frontend tests, lint, and build pass; desktop `/approvals` renders cleanly in light and dark modes.

### Phase 3: Dedicated Mobile UI & Detail Sheet
- Task 7: Add dedicated compact mobile layout to `ApprovalCard` (tappable summary trigger, 2-column 44px action bar, prominent amount).
- Task 8: Upgrade `ApprovalDetailSheet` to adaptive mobile bottom sheet (`useIsMobile()`), move `action_type` metadata into sheet, and polish sticky action footer.
- Task 9: Update and add focused unit tests covering refined card, mobile sheet props, toolbar reset/refresh, and `'Persetujuan'` navigation label.

### Checkpoint: Review Gate & Complete
- Run full frontend verification (`test`, `lint`, `build`) and `check:file-size` (plus backend suite if backend touched).
- Run parallel read-only `research` subagents (`Model: "inherit"`) for `.agent-workflow/checklists/security.md` and `.agent-workflow/checklists/review.md`.
- Single fix pass + brief QA re-check if findings arise.
- Update `.agent-workflow/state.md` and stop before `git commit`, `git push`, or PR.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Breaking `approvals-url-state.test.ts` markup assertions | Medium | Preserve required strings, `lg:flex-row`, and shadcn `Select` triggers; re-run `bun run test` after each slice. |
| Nested interactive elements inside mobile `ApprovalCard` | Medium | Use a dedicated `<button type="button">` for the tappable header/summary area separate from `CardFooter` action buttons. |
| Hydration or SSR mismatch from `useIsMobile()` | Low | `useIsMobile()` already uses `useSyncExternalStore` with `getServerSnapshot: () => false`. |
| Exceeding 350-line soft cap in `ApprovalCard` or `ApprovalDetailSheet` | Low | Extract a focused `ApprovalCardMobile` or detail metadata sub-component if a file approaches 320 lines. |
| Missing live DB / AI data during visual check | Low | Dev servers run continuously (`:3000`, `:5173`); note `UNKNOWN` for live authenticated flows if credentials/data aren't configured. |

## Open Questions

- None blocking; sidebar rename (`'Persetujuan'`) and branch (`feat/refine-approval`) confirmed by owner.
