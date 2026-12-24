# Custom Skills Plan (Item 63)

## Scope

Implement workspace-scoped custom skills with 5 built-in presets (`stok`, `pembelian`, `penjualan`, `invoice`, `tagihan`), a `/skills` management page with sidebar entry (`order: 5`), and inline Bricka `/` pill tokens in `/chat`.

## Verified Bricka API

Verified directly from `frontend/node_modules/@mirayavandiepen/bricka/dist/index.d.ts` and `dist/styles.css` (`@mirayavandiepen/bricka@0.1.0`):

- `Trigger`: supports `char`, `label`, `items`, `filter`, `debounce`, `limit`, `icon`, `emptyMessage`, `shortcut`, `renderItem`, `renderToken`, and `onSelect`.
- `ContextItem<TData>`: carries `id`, `label`, `type`, `description`, `icon`, `group`, `keywords`, `text`, `disabled`, and `data`.
- `onSelect`: omitting `onSelect` (or not returning `false`) inserts an inline pill token into the composer value.
- `getTokens(value, '/')`: extracts all tokens created by the `/` trigger as `Array<ContextItem>`.
- `serialize(value)`: returns JSON-safe segments with React nodes dropped.
- `isEmpty(value)`: returns `false` when at least one token or non-whitespace text exists.
- `dist/styles.css`: defines `.bricka-token[data-trigger='/']` and dark theme rules under `@media (prefers-color-scheme: dark)` and `.dark`. Artha overrides these under `html:not(.dark)` and `html.dark` in `frontend/src/global.css`.

## Architecture

### Phase 1: Backend

1. Reversible SQL migration `backend/src/db/migrations/2026-12-25_014500_create_custom_skills_tables.sql` (`-- @up` / `-- @down`):
   - `public.skills` with scope check (`is_builtin = true` requires `workspace_id IS NULL AND user_id IS NULL`; custom requires both non-null), slug regex check, length checks, icon allowlist check, partial unique indexes for built-in and per-workspace slugs, `set_updated_at()` trigger, and idempotent seed of 5 built-in skills.
   - `public.chat_message_skills` junction table with primary key `(message_id, skill_id)`.
   - RLS enabled, privileges revoked from `public, anon, authenticated`, and granted only to `service_role`.
2. Backend module `backend/src/modules/skills/`:
   - `skills.dto.ts`, `skills.request.ts`, `skills.resource.ts`, `skills.repository.ts`, `skills.service.ts`, `skills.controller.ts`, `skills.route.ts`.
   - Protected by `requireAuth` and `requireWorkspace`.
   - Routes: `GET /api/skills`, `GET /api/skills/:id`, `POST /api/skills`, `PATCH /api/skills/:id`, `DELETE /api/skills/:id`.
   - Built-in skills are read-only (`403` on PATCH and DELETE). Slug collisions with built-in or same-workspace custom skills return `409`. Cross-workspace access returns `404`.
3. Chat integration (`backend/src/modules/chat/`):
   - Constants: `MAX_SKILL_IDS_PER_MESSAGE = 3`, `MAX_SKILL_INSTRUCTIONS_CHARS = 1500`, `MAX_TOTAL_SKILLS_CHARS = 4000`.
   - `chat.request.ts` / `chat.dto.ts`: optional deduplicated `skill_ids` (max 3 UUIDs).
   - `chat.transactions.ts`: verifies each skill is enabled and accessible in `(user_id, workspace_id)` or built-in; persists links to `chat_message_skills`.
   - `agent/prompts.ts` & `agent/run-orchestrator.ts`: escapes `<custom_skill` and `<untrusted_data` tags, strips control/bidi characters, and injects `<custom_skill level="1" slug="...">` below Level 0 HITL system instructions.
4. Unit tests for `skills` CRUD, conflicts, isolation, built-in protection, icon allowlist, prompt escaping, and Level 0 retention.

### Phase 2: Frontend

1. Navigation & routes:
   - Add `skills` (`Skills`, `/skills`, `sparkles`, `order: 5`) to `frontend/src/config/navigation.ts`.
   - Register `/skills` -> `SkillsPage` in `frontend/src/routes/index.tsx`.
2. Feature `frontend/src/features/skills/`:
   - `types/schema.ts`, `api/skills-api.ts`, `components/skill-icon.tsx`, `components/skill-form-dialog.tsx`, `pages/skills.page.tsx`, `index.ts`.
   - Bahasa Indonesia copy, light/dark semantic tokens, 44px mobile touch targets, synchronous skeleton on workspace switch, search clear control, filter tabs (`Semua` / `Bawaan` / `Kustom`), `Duplikat` action for built-in skills, and `ConfirmActionDialog` for deletes.
3. Inline Bricka `/` pill tokens in `/chat`:
   - Style `.bricka-token[data-trigger='/']` under `html:not(.dark)` and `html.dark`.
   - Load active skills per workspace in `createSlashCommandTrigger` with caching, stale guard, and clean error fallback.
   - Omit `return false` so Bricka inserts inline pill tokens with icon and slug.
   - Extract deduplicated `skill_ids` (max 3) via `getTokens(value, '/')` and submit to `POST /api/chat/messages`.
4. Unit tests for skills API schema parsing, slugify helper, and Bricka `/` token extraction separated from `@` file tokens.

## Guardrails

- Do not apply SQL migration to live Supabase.
- Do not push, merge, open PR, or start daemon servers.
- Zero new comments (except required SQL `-- @up` / `-- @down` directives), zero em dashes, zero `any` / `as unknown as` / `@ts-ignore`, and all hand-written source files `<= 350` lines.
