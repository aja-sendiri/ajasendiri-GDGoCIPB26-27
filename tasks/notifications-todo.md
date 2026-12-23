# Task Breakdown: Notifications UI & Pagination (`feat/notifications-ui`)

Branch: `feat/notifications-ui` (base `origin/main` @ `aa6b781`). Do not push or open a PR.

## Phase 1: Docs & Backend Foundation

### Task T-N1: Write notifications plan and task breakdown

**Description:** Create `tasks/notifications-plan.md` and `tasks/notifications-todo.md` without modifying `tasks/plan.md` or `tasks/todo.md`. Record the 4 locked owner decisions, the current realtime audit baseline, the RLS `workspace_id` risk, and the Phase 1 / Phase 2 vertical-slice split.

**Acceptance criteria:**
- [ ] `tasks/notifications-plan.md` records all 4 owner decisions, realtime status by layer, RLS `workspace_id` mitigation, and vertical slices.
- [ ] `tasks/notifications-todo.md` defines S/M tasks with acceptance criteria, verification steps, dependencies, and CP1/CP2 checkpoints.
- [ ] `tasks/plan.md` and `tasks/todo.md` remain untouched.

**Verification:**
- [ ] `git status --short` confirms only new task files are added and existing plans are unchanged.
- [ ] Manual check confirms no em dashes and no comment markers outside markdown headings.

**Dependencies:** None

**Files likely touched:**
- `tasks/notifications-plan.md`
- `tasks/notifications-todo.md`

**Estimated scope:** Small (2 files)

### Task T-N2: Add offset pagination, filtered total meta, and Bahasa Indonesia messages

**Description:** Extend `backend/src/modules/notifications/` additively and backwards-compatibly. Add `offset` (`0..10_000`, default `0`) to query parsing, compute filtered `meta.total` with `{ count: 'exact' }` and `.range(offset, offset + limit - 1)` with deterministic ordering (`created_at desc, id desc`), keep top-level `unread_count` independent of `is_read` and pagination, sanitize DB errors matching `approvals.mapper.ts`, return Bahasa Indonesia success/error messages, and expand `backend/tests/modules/notifications.test.ts`.

**Acceptance criteria:**
- [ ] `GET /api/notifications` accepts `is_read`, `limit` (`1..100`, default `50`), and `offset` (`0..10_000`, default `0`), returning `{ items, unread_count, meta: { total, limit, offset } }`.
- [ ] `unread_count` is scoped to `(user_id, workspace_id, is_read = false)` independently of active `is_read` filter or `offset`/`limit`.
- [ ] All success, 400 validation, 404, and 500 messages are in Bahasa Indonesia without leaking raw DB `error.message`.
- [ ] Unit tests cover `offset`/range slicing, `meta`, independent `unread_count`, invalid `limit`/`offset > 10_000` (400), Bahasa Indonesia messages, and DB error sanitization.

**Verification:**
- [ ] Tests pass: `cd backend && bun run test`
- [ ] Typecheck & file-size pass: `cd backend && bun run typecheck`
- [ ] Build succeeds: `cd backend && bun run build`

**Dependencies:** T-N1

**Files likely touched:**
- `backend/src/modules/notifications/notifications.dto.ts`
- `backend/src/modules/notifications/notifications.request.ts`
- `backend/src/modules/notifications/notifications.service.ts`
- `backend/src/modules/notifications/notifications.resource.ts`
- `backend/src/modules/notifications/notifications.controller.ts`
- `backend/tests/modules/notifications.test.ts`

**Estimated scope:** Medium (6 small files, each well under 350 lines)

## Checkpoint CP1: After Phase 1 (Tasks T-N1 to T-N2)
- [ ] `cd backend && bun run test` passes
- [ ] `cd backend && bun run typecheck` passes (includes `routes:sync` and `check:file-size`)
- [ ] `cd backend && bun run build` succeeds
- [ ] Clean atomic commits on `feat/notifications-ui` with `git status --short` empty
- [ ] Report commit SHAs, exact `GET /api/notifications` schema, and verification results before starting Phase 2

## Phase 2: Frontend Realtime, Header Bell & Full Page

### Task T-N3: Add shadcn Popover UI primitive

**Description:** Create `frontend/src/components/ui/popover.tsx` wrapping the already-installed `radix-ui` `Popover` export using semantic tokens from `frontend/src/global.css`. Do not modify `package.json`, `bun.lock`, or `global.css`.

**Acceptance criteria:**
- [ ] Exports `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverAnchor` following existing `dropdown-menu.tsx` conventions.
- [ ] Works in light and dark modes with visible focus ring and accessible contrast.

**Verification:**
- [ ] `cd frontend && bun run lint && bun run build`

**Dependencies:** CP1

**Files likely touched:**
- `frontend/src/components/ui/popover.tsx`

**Estimated scope:** Small (1 file)

### Task T-N4: Add notifications API client, schemas, and realtime hook

**Description:** Build `frontend/src/features/notifications/` data layer (`types/schema.ts`, `api/notifications.ts`, `hooks/useNotifications.ts`, `hooks/useNotificationsRealtime.ts`). Mirror `useApprovalsRealtime.ts`: validate UUID workspace filter, subscribe to `public.notifications` filtered by `workspace_id=eq.<id>`, debounce `300ms`, track `'idle' | 'subscribed' | 'unavailable'`, and run `5_000ms` visibility-gated fallback polling when Realtime is `unavailable`.

**Acceptance criteria:**
- [ ] Runtime Zod validation matches `{ items, unread_count, meta: { total, limit, offset } }`.
- [ ] Workspace switch aborts in-flight requests, clears stale state immediately, and cleans up Realtime channel (`unsubscribe` + `removeChannel`).
- [ ] Fallback polling runs only while tab is visible and channel health is `unavailable` every `5_000ms`.

**Verification:**
- [ ] `cd frontend && bun run test && bun run lint`

**Dependencies:** CP1

**Files likely touched:**
- `frontend/src/features/notifications/types/schema.ts`
- `frontend/src/features/notifications/api/notifications.ts`
- `frontend/src/features/notifications/hooks/useNotifications.ts`
- `frontend/src/features/notifications/hooks/useNotificationsRealtime.ts`

**Estimated scope:** Medium (4 files)

### Task T-N5: Add header Bell Popover and remove Notifikasi from sidebar

**Description:** Add `NotificationBell` component immediately left of the theme toggle button in `frontend/src/layouts/main.layout.tsx` (`size-10 sm:size-8`, unread badge capped at `"9+"`, mark-all-read, item click marks read and navigates to `/approvals?draft=<action_draft_id>` when present, link `"Lihat semua"` to `/notifications`). Wire `useNotifications` in `AuthenticatedShell`, remove `notifications` from `SIDEBAR_NAV_ITEMS`, keep `/notifications` `pageTitle: "Notifikasi"` in `App.tsx`, and update `frontend/tests/navigation-and-user.test.ts` from 6 to 5 sidebar items.

**Acceptance criteria:**
- [ ] Bell button sits immediately left of dark/light toggle with `size-10 sm:size-8` and accessible Indonesian `aria-label`.
- [ ] Unread badge renders exact count `1..9` and `"9+"` for `>= 10`, hidden when `0`.
- [ ] `Notifikasi` is removed from sidebar while `/notifications` remains routable with header title `"Notifikasi"`.
- [ ] Clicking a notification marks it read and navigates to `/approvals?draft=<id>` when `action_draft_id` is non-null.

**Verification:**
- [ ] `cd frontend && bun run test && bun run lint && bun run build`

**Dependencies:** T-N3, T-N4

**Files likely touched:**
- `frontend/src/features/notifications/components/notification-bell.tsx`
- `frontend/src/layouts/main.layout.tsx`
- `frontend/src/App.tsx`
- `frontend/src/config/navigation.ts`
- `frontend/tests/navigation-and-user.test.ts`

**Estimated scope:** Medium (5 files)

### Task T-N6: Implement full /notifications page with URL-synced filter and pagination

**Description:** Replace `FeaturePlaceholder` in `frontend/src/features/notifications/pages/notifications.page.tsx` with a cohesive notification center backed by `GET /api/notifications`, `PATCH /api/notifications/:id/read`, and `PATCH /api/notifications/read-all`. Sync filter (`Semua` / `Belum dibaca`), `page`, and `limit` in the URL via `nuqs`, mapping `page`/`limit` to `offset`/`limit`.

**Acceptance criteria:**
- [ ] Filter `Semua` / `Belum dibaca` and pagination (`page`/`limit`) persist in URL and reset `page` to `1` on filter or limit change.
- [ ] Honest loading, empty, and error states in Bahasa Indonesia (no synthetic/fake notifications).
- [ ] Clicking an item marks it read and navigates to `/approvals?draft=<action_draft_id>` when present; `"Tandai semua dibaca"` calls `PATCH /read-all`.

**Verification:**
- [ ] `cd frontend && bun run test && bun run lint && bun run build`

**Dependencies:** T-N4, T-N5

**Files likely touched:**
- `frontend/src/features/notifications/pages/notifications.page.tsx`
- `frontend/src/features/notifications/hooks/useNotificationsUrlState.ts`
- `frontend/src/features/notifications/components/notification-item.tsx`
- `frontend/src/features/notifications/index.ts`

**Estimated scope:** Medium (4 files)

### Task T-N7: Add frontend unit tests and sync docs checklist

**Description:** Add unit tests covering notification schema parsing, badge `"9+"` formatting, URL state/offset calculation, and realtime filter/polling guards. Update `tasks/notifications-todo.md` checkboxes and document status against `tasks/url-state-todo.md` T-U6.

**Acceptance criteria:**
- [ ] All unit tests cover valid/invalid API payloads, badge cap (`0`, `1`, `9`, `10`, `120`), offset/page clamp, and visibility-gated `5s` polling rules.
- [ ] No new comments, em dashes, `any`, or files over 350 lines.

**Verification:**
- [ ] `cd frontend && bun run test && bun run lint && bun run build`

**Dependencies:** T-N5, T-N6

**Files likely touched:**
- `frontend/tests/notifications.test.ts`
- `tasks/notifications-todo.md`

**Estimated scope:** Small (2 files)

## Checkpoint CP2: After Phase 2 (Complete)
- [ ] `cd backend && bun run test && bun run typecheck && bun run build` passes
- [ ] `cd frontend && bun run test && bun run lint && bun run build` passes
- [ ] Manual browser check in light/dark modes and mobile viewport (`44px` tap targets) for Bell Popover, `"9+"` badge, auto mark-read navigation, and `/notifications` pagination
- [ ] Clean `git status --short` on `feat/notifications-ui`, ready for human review before PR
