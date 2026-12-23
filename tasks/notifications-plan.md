# Implementation Plan: Notifications UI & Pagination (`feat/notifications-ui`)

Branch: `feat/notifications-ui` (base `origin/main` @ `aa6b781`). Do not overwrite `tasks/plan.md` or `tasks/todo.md`.

## Overview

Build the end-to-end in-app notification experience for Artha without adding new dependencies or new notification producers: a small backwards-compatible pagination and Indonesian-message update on `GET/PATCH /api/notifications`, a workspace-scoped Supabase Realtime hook with visibility-gated fallback polling, a header Bell Icon with shadcn `Popover` left of the theme toggle, removal of `Notifikasi` from the sidebar while preserving `/notifications` with `pageTitle: "Notifikasi"`, and a full `/notifications` feed page with URL-synced filter and pagination.

## Locked Owner Decisions

1. **Producers:** Reuse existing worker producers only (`execute-approval.ts` and `execute-draft-actions.ts`, all emitting `channel: 'in_app'`). Do not add new producers (draft creation, manual approve/reject, document ingestion, or email sender) in this scope.
2. **Full page (`/notifications`):** Notification feed with filter (`Semua` / `Belum dibaca`) and server-backed pagination (`page` / `limit` mapped to backend `offset` / `limit`). No `Audit Log` tab in this scope.
3. **Header & navigation:** Bell Icon placed immediately left of the dark/light theme toggle in `frontend/src/layouts/main.layout.tsx` (`size-10 sm:size-8`), using a shadcn-style `Popover` primitive built on existing `radix-ui` (`^1.9.1`, zero new dependencies). Clicking a notification item automatically marks it as read and navigates to `/approvals?draft=<action_draft_id>` when `action_draft_id` is present. Remove `Notifikasi` from `SIDEBAR_NAV_ITEMS` while keeping route `/notifications` active with header title `"Notifikasi"`.
4. **Badge & fallback polling:** Cap the unread badge display at `"9+"`. Use `5s` (`5_000ms`) visibility-gated fallback polling when the tab is visible and Realtime channel health is `unavailable` (matching `useApprovalsRealtime.ts`).

## Current Realtime Status (Audit Baseline @ `aa6b781`)

| Layer | Status | Evidence |
| :--- | :--- | :--- |
| Database publication | Ready | `public.notifications` is added to `supabase_realtime` (`0001_initial_schema.sql:471-478`), RLS `select` policy active for `authenticated` (`auth.uid() = user_id`), migration `2026-12-22_230521` preserves `channel = 'in_app'` default. |
| Backend producers | Partial | Only `execute-approval.repository.ts:181,265` inserts rows (called from `execute-approval.ts:170,292` and `execute-draft-actions.ts:70,125,166`). No producers exist yet in `chat`, `approvals` create/decide, `contexts`, `seed.ts`, or email sending. |
| Frontend consumption | Missing | `frontend/src/features/notifications/` contains only `FeaturePlaceholder`. No API client, realtime hook, header bell, or feed UI exists yet. |

**Conclusion:** Notifications are **not** realtime end-to-end on `main` @ `aa6b781`. Phase 2 closes the frontend gap for existing worker producers.

## Architecture Decisions

- **Additive, backwards-compatible list contract:** Extend `GET /api/notifications` with `offset` (`0..10_000`, default `0`) and `meta: { total, limit, offset }`, while preserving top-level `unread_count` computed independently of `is_read`, `offset`, and `limit` for `(user_id, workspace_id)`.
- **Error sanitization & Bahasa Indonesia copy:** Match `approvals.mapper.ts` by logging structured `{ scope, operation, code }` JSON on DB errors and throwing `AppException` with safe Bahasa Indonesia messages (never leaking raw `error.message` to clients).
- **Deterministic pagination order:** Order rows by `created_at desc, id desc` so concurrent inserts sharing a timestamp never duplicate or disappear across page boundaries.
- **Popover without new dependencies:** Add `frontend/src/components/ui/popover.tsx` wrapping the already-installed `radix-ui` unified package (no edits to `package.json`, `bun.lock`, or `global.css`).
- **Sidebar removal safety:** `features:sync` only prunes entries whose `src/features/<id>/` folder is missing; removing `notifications` from `SIDEBAR_NAV_ITEMS` is safe, and `frontend/src/App.tsx` must map `/notifications` explicitly so `pageTitle` stays `"Notifikasi"`.
- **URL state scoped to `/notifications`:** Keep URL query state (`filter`, `page`, `limit`) strictly inside `NotificationsPage` via `nuqs` (`useQueryStates` with `createEnumFilterParser`, `pageParser`, `createLimitParser`), avoiding unused `q`/`sort`/`order` keys and never coupling global `AuthenticatedShell` state to URL params.

## Phase Plan

### Phase 1: Docs & Backend Foundation (Current Scope)
- **T-N1 (S):** Write `tasks/notifications-plan.md` and `tasks/notifications-todo.md`.
- **T-N2 (M):** Add `offset` + `meta { total, limit, offset }` + deterministic ordering + error sanitization + Bahasa Indonesia messages to `backend/src/modules/notifications/*` and update `backend/tests/modules/notifications.test.ts`.
- **CP1:** Run `cd backend && bun run test && bun run typecheck && bun run build` and verify clean atomic commits on `feat/notifications-ui`.

### Phase 2: Frontend Realtime, Header Bell & Full Page (Next Scope)
- **T-N3 (S):** Add `frontend/src/components/ui/popover.tsx` wrapping `radix-ui` `Popover`.
- **T-N4 (M):** Add `frontend/src/features/notifications/` API client (`getNotifications`, `markNotificationRead`, `markAllNotificationsRead`), Zod schemas/types, `useNotifications`, and `useNotificationsRealtime` (mirroring `useApprovalsRealtime.ts`, `5s` visibility-gated fallback polling when `unavailable`).
- **T-N5 (M):** Wire `useNotifications` in `AuthenticatedShell`, add `NotificationBell` popover left of theme toggle in `main.layout.tsx` (cap `"9+"`, click marks read and navigates to `/approvals?draft=<id>`), remove `notifications` from `SIDEBAR_NAV_ITEMS`, keep `/notifications` `pageTitle: "Notifikasi"` in `App.tsx`, and update `frontend/tests/navigation-and-user.test.ts`.
- **T-N6 (M):** Replace `NotificationsPage` placeholder with full feed UI, URL-synced `Semua` / `Belum dibaca` filter and pagination (`page`/`limit` -> `offset`/`limit`), mark-read/mark-all actions, honest loading/empty/error states, and deep links to `/approvals?draft=<id>`.
- **T-N7 (S):** Add frontend unit tests for schemas, helpers, badge cap `"9+"`, realtime filter/polling guard, and update `tasks/url-state-todo.md` T-U6 note if appropriate.
- **CP2:** Full backend & frontend test/lint/typecheck/build verification plus light/dark and 44px mobile touch-target smoke check.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| RLS policies on `public.notifications` (`0001_initial_schema.sql:402-418`) check `(select auth.uid()) = user_id` only, not `workspace_id` ownership | Medium | Realtime subscription filters by `workspace_id=eq.<activeWorkspaceId>` and clears state on workspace switch; all backend `service_role` API queries explicitly filter by both `user_id` and verified `workspace_id`. Note optional future RLS hardening migration if team workspaces are introduced. |
| Removing `notifications` from `SIDEBAR_NAV_ITEMS` breaks header `pageTitle` (`App.tsx:42`) and `navigation-and-user.test.ts` | Medium | Explicitly resolve `/notifications` -> `"Notifikasi"` in `App.tsx` (or a shared route-title helper) and update `navigation-and-user.test.ts` from 6 to 5 sidebar items in T-N5. |
| Concurrent notifications with identical `created_at` cause pagination drift | Low | Add secondary `.order('id', { ascending: false })` tie-breaker in `supabaseNotificationsRepository.listPage`. |
| Users expect `pending_review` creation or email alerts immediately | Low | Document honestly in plan and empty state copy that current in-app notifications reflect executed/failed approval jobs (existing producers only). |
| Raw DB errors or English messages leak to Indonesian UI | Medium | Log structured `{ scope, operation, code }` only and return sanitized Bahasa Indonesia `AppException` messages across all notification endpoints. |
| `offset` past end of filtered result returns empty `items` | Low | Preserve exact filtered `meta.total` from Supabase `{ count: 'exact' }` so frontend pagination can clamp/recover cleanly. |

## Open Questions

- None blocking Phase 1 or Phase 2. Future follow-up (out of scope): adding producers for new `pending_review` drafts, manual approve/reject decisions, document parsing failures, and email delivery (`email_message_id` / `sent_at`).
