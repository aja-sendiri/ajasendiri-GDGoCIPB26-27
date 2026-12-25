# Plan: Connect Frontend `/files` Page to `/api/contexts` (Item 64)

Branch: `feat/files-page` (base `main` @ `2e29442`). Do not push or open a PR.

## Scope (Approved by Owner)

List + search/filter/pagination + drag-drop upload + delete + signed download URL.

## Design Decisions

1. **Backward-compatible `GET /api/contexts`:**
   - Add optional validated query params `q`, `limit`, `offset`.
   - Escape wildcard characters (`%`, `_`, `\`) and strip `*` before PostgREST `ilike` on `file_name` using existing `escapeIlikePattern` and `normalizeSearchQuery`.
   - Return `{ items, total, limit, offset }`. When neither `limit` nor `offset` is sent, return all matching rows so `@` mention autocomplete in `/chat` keeps working unchanged.
   - Keep `user_id` and `workspace_id` filters strict and validate `workspace_id === X-Workspace-Id`.
2. **Signed download URL `GET /api/contexts/:id/download`:**
   - Protected by `requireAuth` and `requireWorkspace`.
   - Check `(id, user_id, workspace_id)` ownership (`404` if missing or empty `storage_path`).
   - Verify storage path ownership via `isDeletableContextStoragePath` (`403` otherwise) so traversal and cross-workspace paths are rejected while legacy default paths remain accessible only in the default workspace.
   - Generate Supabase Storage signed URL with `300s` TTL and sanitized `download` filename (strip control chars, quotes, slashes, semicolons). Never leak raw storage errors.
3. **Frontend `/files` feature & reuse:**
   - Extend `frontend/src/features/chat/api/listContextFiles.ts` and `frontend/src/features/chat/types/schema.ts` with optional `source_type`, `ai_status`, `q`, `limit`, `offset`, `signal`, and optional `total`/`limit`/`offset` response parsing so `/chat` stays compatible.
   - Reuse `uploadContextFile`, `useChatFileDrop`, `CHAT_ACCEPTED_FILE_TYPES`, `validateChatUploadFile`, `formatFileSize`, `formatFriendlyFileType`, `PageHeader`, `DataTabs`, `ConfirmActionDialog`, `Select`, `Input`, `Button`, `Alert`, `Empty`, `Skeleton`, and `useListQueryState`/nuqs parsers.
   - Add `deleteContextFile` and `getContextDownloadUrl` in `frontend/src/features/files/api/`.
   - Sync URL state (`q` debounced 500ms, `type`, `status`, `page`, `limit`) strictly inside `FilesPage` with `useLayoutEffect` page reset and stale-offset skip on workspace switch (matching `/notifications`).
   - Keep every hand-written source file `<= 350` lines, zero new comments, zero em dashes, zero `any`/`as unknown as`/`@ts-ignore`, zero native `<select>`, and `tabular-nums` sans-serif for numbers.

## Verification Gates

- **CP1 (Backend):** `cd backend && bun test && bun run typecheck && bun run check:file-size && bun run build`
- **CP2 (Frontend):** `cd frontend && bun run lint && bun test && bun run build` plus static hygiene checks.
