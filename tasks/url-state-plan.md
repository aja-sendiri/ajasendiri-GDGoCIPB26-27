# Implementation Plan: URL Query State Foundation (`nuqs@2.10.3`)

## Overview

Establish a type-safe, secure URL query state foundation in `frontend/` using **`nuqs@2.10.3`** (`MIT`), reusable parsers under `frontend/src/lib/url-state/`, and a CWE-598-safe OTP step persistence pattern on `/auth?step=otp`.

This plan stays isolated in `tasks/url-state-plan.md` and `tasks/url-state-todo.md` on branch **`feat/url-state`** (base `origin/main` @ `e142356`) so active plans and open PRs remain untouched.

## Locked Owner Decisions (2026-12-23)

1. **Library:** Pin **`nuqs@2.10.3`** (`MIT`) as an exact version in `frontend/package.json` without `catalog:`.
2. **OTP URL security pattern:** Use `/auth?step=otp` as a UI step flag only, backed by versioned `sessionStorage` (`artha:pending-otp:v1`) with a 10-minute TTL. Never store `email`, `otp`, `token`, or `session_key` in the URL (CWE-598).
3. **Parser scope:** Ship complete reusable, tree-shakable helpers covering `search` (`q` sanitized + `debounce(250)`), `pagination` (`page`, `limit`), `sort` (`sort`, `order`), `filter` (whitelisted enum), `uuid` (strict UUID v1-v5), atomic `withPageReset()`, and a thin `useListQueryState` hook.
4. **PR isolation:** Work strictly on `feat/url-state` with zero changes to `frontend/src/features/approvals/**` or `frontend/src/App.tsx` (avoiding conflict with open PR #30 `feat/approval`) and zero changes to `backend/**` or `frontend/src/features/notifications/**` (avoiding conflict with open PR #29 `feat/notifications`).

## Context7 MCP Verification Findings

Verified before implementation via Context7 MCP:

- **`/47ng/nuqs`** (indexed `v2.10.1`, closest to installed `2.10.3`):
  - `nuqs/adapters/react-router/v8` exports `NuqsAdapter` and `useOptimisticSearchParams` (re-exporting v7 adapter to future-proof React Router v8 divergence).
  - `NuqsAdapter` supports `defaultOptions={{ history: 'replace', shallow: true, clearOnDefault: true }}`. Using `history: 'replace'` globally avoids polluting browser Back/Forward history.
  - `limitUrlUpdates: debounce(250)` delays URL updates while keeping returned React state immediate for controlled inputs.
  - Built-in parsers (`parseAsString`, `parseAsInteger`, `parseAsStringLiteral`) and `createParser({ parse, serialize, eq })` support `.withDefault()` and `.withOptions()`. Returning `null` from `parse()` rejects invalid inputs cleanly.
  - `nuqs/adapters/testing` provides `withNuqsTestingAdapter` (`searchParams`, `onUrlUpdate`, `hasMemory`) for isolated hook tests.
  - Local `node_modules/nuqs/package.json` confirmed version `2.10.3`, license `MIT`, single dependency `@standard-schema/spec@1.1.0`, and optional peer `react-router: "^5 || ^6 || ^7 || ^8"`.
- **`/remix-run/react-router`** (current docs, closest to installed `8.5.5`):
  - `useNavigate()` supports `{ replace: true, state }`; `useLocation().state` provides client-only route state.
  - Stock `useSearchParams()` does not reflect `nuqs` shallow history updates, so use `useOptimisticSearchParams()` from `nuqs/adapters/react-router/v8` when reading shallow-updated query parameters directly.

## Architectural Rule: `AuthenticatedShell` Collision Avoidance

In `frontend/src/App.tsx`, `AuthenticatedShell` mounts `useApprovals(activeWorkspaceId, ...)` across every authenticated route (`/`, `/approvals`, `/chat`, `/files`, `/notifications`, `/settings`).

- **Rule:** Never call `useQueryState`, `useQueryStates`, or `useListQueryState` inside `AuthenticatedShell`, global context providers, or shared hooks mounted across unrelated routes.
- **Reason:** Generic parameter names like `q`, `page`, `limit`, `sort`, `order`, or `tab` would collide and leak across routes.
- **Required pattern:** Mount URL state hooks exclusively inside route-level page components (or hooks invoked only by that page), and pass derived values down as props when needed.

## Phases & Dependency Graph

```text
Phase 1: Foundation & Parsers
  T-U1 (url-state plan & todo)
    |
    v
  T-U2 (install nuqs@2.10.3, NuqsAdapter, parsers, pending-otp-storage, useListQueryState)
    |
    v
  [CP1: Foundation & Build Gate]

Phase 2: Auth OTP Pattern, Tests & Docs
  T-U3 (wire /auth?step=otp safely with sessionStorage TTL)
    |
    v
  T-U4 (unit tests, docs/frontend.md, docs/competition.md, todo sync)
    |
    v
  [CP2: Verification & Zero-Overlap Gate]

Phase 3: Deferred Route Integrations (After PR #30 Merge)
  T-U5 (wire ApprovalsPage /approvals query state: tab, q, page, sort, order, etc.)
  T-U6 (wire FilesPage /files & NotificationsPage /notifications when UIs are ready)
```

## Non-Touch Boundaries

- `frontend/src/features/approvals/**` (PR #30 `feat/approval`)
- `frontend/src/App.tsx` (PR #30 `feat/approval`)
- `backend/**` (PR #29 `feat/notifications`)
- `frontend/src/features/notifications/**` (PR #29 `feat/notifications`)
- `tasks/plan.md`, `tasks/todo.md`, `tasks/vite-plus-*.md`, `tasks/workspaces-*.md`, `tasks/approval-*.md`

## Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| PII or OTP tokens leaking into browser history / referrer logs (CWE-598) | High | Keep only `?step=otp` in URL; store email and `nextPath` in versioned `sessionStorage` with 10m TTL and auto-cleanup |
| Blocked or corrupted `sessionStorage` crashing `/auth` | Med | Wrap all storage access in `try/catch`, validate JSON schema and version, sanitize `nextPath` via `getSafeRedirectPath()` |
| Open redirect via tampered `nextPath` | High | Always normalize through `getSafeRedirectPath(value, '/')` on both save and read |
| `setState` synchronously inside `useEffect` triggering Oxlint `react/set-state-in-effect` | Med | Resolve OTP step during render via pure helper `resolveAuthStepState()`; use effect only to clear stale URL param |
| URL param collision across routes | High | Enforce route-scoped URL state rule (never inside `AuthenticatedShell`) |
| Merge conflict with PR #30 or PR #29 | High | Keep diff strictly confined to `main.tsx`, `lib/url-state/`, `features/auth/`, `tests/`, `docs/`, and `tasks/url-state-*.md` |
