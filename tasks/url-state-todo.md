# Task Breakdown: URL Query State Foundation (`nuqs@2.10.3`)

Branch: `feat/url-state` (base `origin/main` @ `e142356`). Do not push or open a PR.

## Phase 1: Foundation & Parsers

- [x] **T-U1** Document plan and task breakdown (`tasks/url-state-plan.md`, `tasks/url-state-todo.md`).
  - Record 4 locked owner decisions (`nuqs@2.10.3`, `/auth?step=otp` + `sessionStorage` TTL 10m, full parser set, isolated branch `feat/url-state`).
  - Record Context7 MCP findings for `/47ng/nuqs` and `/remix-run/react-router`.
  - Record `AuthenticatedShell` collision avoidance rule and Phase 3 deferred scope.
  - Commit: `docs(tasks): add nuqs url state plan and todo breakdown`.

- [x] **T-U2** Install `nuqs@2.10.3`, mount `NuqsAdapter`, and add shared reusable helpers.
  - `cd frontend && bun add --exact nuqs@2.10.3` (no `catalog:`, clean `bun.lock`).
  - Wrap `<AuthProvider><App /></AuthProvider>` in `frontend/src/main.tsx` with `<NuqsAdapter defaultOptions={{ history: 'replace', shallow: true, clearOnDefault: true }}>` from `'nuqs/adapters/react-router/v8'`.
  - Create `frontend/src/lib/url-state/parsers.ts` (`DEFAULT_PAGE`, `DEFAULT_LIMIT`, `ALLOWED_PAGE_LIMITS`, `DEFAULT_SEARCH_DEBOUNCE_MS`, `SEARCH_URL_OPTIONS`, `pageParser`, `createLimitParser`, `searchQueryParser`, `sortOrderParser`, `createSortByParser`, `createEnumFilterParser`, `uuidParamParser`, `createListQueryParsers`, `withPageReset`, `sanitizeSearchParam`).
  - Create `frontend/src/lib/url-state/pending-otp-storage.ts` (`PENDING_OTP_STORAGE_KEY`, `PENDING_OTP_TTL_MS`, `savePendingOtp`, `readPendingOtp`, `clearPendingOtp`, `resolveAuthStepState`).
  - Create `frontend/src/lib/url-state/useListQueryState.ts` (thin wrapper over `useQueryStates` with debounced search and atomic `page: 1` reset).
  - Commit: `feat(frontend): add nuqs adapter and shared url state parsers`.

- [x] **CP1** Bundler, lint, and file-size check after Phase 1 foundation.

## Phase 2: Auth OTP Pattern, Tests & Docs

- [x] **T-U3** Wire `/auth?step=otp` safely in `frontend/src/features/auth/pages/auth.page.tsx`.
  - Use `useQueryState('step', authStepParser)` with `['email', 'otp']` default `'email'`.
  - Persist `{ version: 1, email, expiresAt, nextPath }` in `sessionStorage` on OTP send, never in URL.
  - Reloading `/auth?step=otp` restores OTP step when valid, otherwise falls back cleanly to `'email'`, clears stale `?step=otp`, and displays an Indonesian notice.
  - Clear `pendingOtp` on OTP verification success, email change, and Google sign-in start.
  - Read `safeNext` consistently from `location.state`, `pendingOtp.nextPath`, or `useOptimisticSearchParams().get('next')` sanitized with `getSafeRedirectPath()`.
  - Commit: `feat(auth): persist otp step safely with url flag and sessionStorage`.

- [x] **T-U4** Add unit tests and sync documentation.
  - Add `frontend/tests/url-state.test.ts` covering parsers, `pending-otp-storage`, `resolveAuthStepState`, and `nuqs/adapters/testing` compatibility notes.
  - Update `docs/frontend.md` with URL query state conventions, CWE-598 allowed vs forbidden parameters, route-scoped rule, and `useListQueryState` example.
  - Update `docs/competition.md` Section 6.C to add `nuqs` (`MIT`) to frontend dependencies without touching PR #29 entries.
  - Update this checklist marking `T-U1`..`T-U4`, `CP1`, and `CP2` complete while leaving Phase 3 unchecked.
  - Commit: `test(frontend): add url state tests and document nuqs conventions`.

- [x] **CP2** Full verification & zero-overlap gate:
  - `cd frontend && bun install --frozen-lockfile && bun run lint && bun run build && bun run test`
  - `cd backend && bun run check:file-size`
  - Verify `git branch --show-current` = `feat/url-state`, clean `git status --short`, zero overlap with PR #30 / PR #29 / existing `tasks/*.md`.
  - Verify zero `catalog:`, zero new em dashes, zero new comments, zero `any`/`as unknown as`/`@ts-ignore`, valid commit subjects and markdown links.
  - Measure `dist/` bundle delta against pre-`nuqs` baseline (`index-COkuB7Dr.js`: `864.77 kB` / `255.82 kB` gzip).

## Phase 3: Deferred Route Integrations (Waiting for PR #30 Merge)

- [x] **T-U5** Wire `ApprovalsPage` (`/approvals`) to `nuqs` after PR #30 (`feat/approval`) merges into `main`.
  - Keep URL state strictly inside `ApprovalsPage` via `useApprovalsUrlState` (never inside `AuthenticatedShell` or global `useApprovals`).
  - Sync safe params (`status`, `type`, `q`, `page`, `limit`, `draft` UUID; `sort`/`order` deferred because `GET /api/approvals` does not support them yet).
  - Add responsive Indonesian pagination UI (`page`/`limit` mapped to backend `offset`/`limit`, default `limit=50`, options `[20, 50, 100]`, max offset `10_000`) and atomic reset `{ type: 'all', q: '', page: 1 }`.
  - Preserve `history: 'push'` for opening `?draft=<uuid>` (close uses `replace: true`), `history: 'replace'` for filters/pagination, and invalid `?draft=` error alert via `useOptimisticSearchParams()`.
- [x] **T-U6** Wire `FilesPage` (`/files`) and `NotificationsPage` (`/notifications`) to `useListQueryState` when their UIs are implemented (`NotificationsPage` wired in `feat/notifications-ui` via `useNotificationsUrlState`; `FilesPage` wired in `feat/files-page` via `useFilesUrlState`).
