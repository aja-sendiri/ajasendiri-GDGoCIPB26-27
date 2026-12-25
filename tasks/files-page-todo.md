# Task Breakdown: Connect `/files` Page to `/api/contexts` (Item 64)

Branch: `feat/files-page` (base `main` @ `2e29442`). Do not push or open a PR.

## Phase 1: Backend (`/api/contexts`)

- [x] **T-F1** Extend `GET /api/contexts` with validated optional `q`, `limit`, `offset`, escaped `ilike` search, and `{ items, total, limit, offset }` response.
- [x] **T-F2** Add `GET /api/contexts/:id/download` returning `{ url, expires_in: 300, file_name }` with ownership check, path guard, sanitized filename, and sanitized errors.
- [x] **T-F3** Add backend unit tests in `backend/tests/modules/contexts.test.ts` covering search escaping, pagination, backward compatibility, download success, `404` cross-workspace/no storage path, and `403` unsafe storage path.
- [x] **CP1** Run backend `bun test`, `bun run typecheck`, `bun run check:file-size`, and `bun run build`.

## Phase 2: Frontend (`/files` + Shared API Reuse)

- [x] **T-F4** Extend `listContextFiles` and `contextsListResourceSchema` backward-compatibly; add `deleteContextFile` and `getContextDownloadUrl` in `frontend/src/features/files/api/`.
- [x] **T-F5** Add `nuqs` URL state hook (`useFilesUrlState` + helpers) for `q`, `type`, `status`, `page`, `limit` with workspace-switch reset and stale-offset guard (T-U6).
- [x] **T-F6** Build `FilesPage` and modular components (`<= 350` lines each): header upload trigger, drag-drop overlay, toolbar with search + `DataTabs` + shadcn `Select`, responsive file list/table, delete confirmation dialog, pagination, skeleton/empty/error states, and inline alerts/toasts.
- [x] **T-F7** Add frontend unit tests covering `listContextFiles` parsing (with/without pagination meta), `deleteContextFile`, `getContextDownloadUrl`, URL state helpers, and stale-offset/pagination helpers.
- [x] **T-F8** Check off **T-U6** in `tasks/url-state-todo.md`.
- [x] **CP2** Run frontend `bun run lint`, `bun test`, `bun run build`, and static hygiene checks.
