# Custom Skills Todo (Item 63)

## Setup

- [x] Verify worktree (`goldfish`) and rename branch to `feat/custom-skills`
- [x] Run `bun install --frozen-lockfile` in `backend/` and `frontend/`
- [x] Inspect Bricka `dist/index.d.ts` and `dist/styles.css`
- [x] Write `tasks/custom-skills-plan.md` and `tasks/custom-skills-todo.md`

## Phase 1: Backend

- [x] Add reversible SQL migration `2026-12-25_014500_create_custom_skills_tables.sql` (not applied to live DB)
- [x] Create `backend/src/modules/skills/` module and wire `/api/skills` route
- [x] Integrate `skill_ids` validation, persistence, and Level 1 prompt injection in `backend/src/modules/chat/`
- [x] Add unit tests for `skills` and `chat` skill integration
- [x] Checkpoint CP1: `bun test` (206 pass), `bun run typecheck`, `bun run check:file-size`, `bun run build`

## Phase 2: Frontend

- [x] Add `/skills` sidebar item (`order: 5`) and route
- [x] Build `frontend/src/features/skills/` (API, schema, icon renderer, icon meta, hook, card, form dialog, page)
- [x] Update Bricka `/` trigger for inline skill pill tokens and `.bricka-token[data-trigger='/']` styling
- [x] Extract and submit `skill_ids` in `useChatComposer`, `useChatSend`, and `enqueueMessage`
- [x] Add/update unit tests for navigation, Bricka tokens, and skills helpers
- [x] Checkpoint CP2: `bun run lint` (`vp check`), `bun test` (148 pass), `bun run build`

## Final Verification & Handoff

- [x] Static audit (no comments, no em dashes, no `any` / `as unknown as` / `@ts-ignore`, no `font-mono`, file size `<= 350`)
- [x] Atomic Conventional Commits on `feat/custom-skills`
- [ ] Report results via `orca orchestration send --type worker_done`
