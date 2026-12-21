# AGENTS.md

Repository instructions for AI coding agents working on **Artha**.

## Language Preference

- **Repository artifacts:** Prefer **English** for UI copy, code identifiers, error messages, commit messages, PR descriptions, and documentation unless the user explicitly requests another language (e.g., Bahasa Indonesia).
- **Agent responses:** Always match the user's conversation language (reply in Bahasa Indonesia when the user writes in Bahasa Indonesia, English when they write in English).

## Source of Truth

- Always read [CODEBASE.md](CODEBASE.md) before planning or modifying code.
- If a feature branch diverges from `CODEBASE.md`, verify live facts directly from `backend/package.json`, `frontend/package.json`, `backend/src/routes/index.ts`, `frontend/src/routes/index.tsx`, and `backend/src/db/migrations/` before editing.
- Do not rely on outdated stashes or old branches (`wip/local-before-checkpoint1`, `stash@{0}`) for architectural decisions.

## Engineering Standards

- **Modularity (SRP):** Keep files focused on a single responsibility and reuse existing generators (`cd backend && bun run make:modules`, `cd frontend && bun run make:module`) and helpers (`helpers/response.ts`, `lib/api-client.ts`).
- **Backend conventions:** Follow the 6-file module pattern (`route`, `controller`, `service`, `request`, `dto`, `resource`), return `{ success, message, data }` envelopes via `helpers/response.ts`, throw `AppException`, and use `.js` extensions on relative imports (`nodenext`).
- **Frontend conventions:** Follow feature-sliced layout under `src/features/<name>/`, route all API calls through `apiRequest<T>()` with runtime validation, and use `@/` imports.
- **Database migrations:** Add new timestamped migrations in `backend/src/db/migrations/` with `-- @up` and `-- @down` markers. Never rewrite already-applied migrations.
- **No explanatory code comments:** Do not add `//`, `/* */`, `{/* */}`, `#`, or `--` comments unless required as tool/SQL directives (such as `-- @up` / `-- @down`).
- **Type safety:** Avoid `any`; validate external input with Zod or explicit runtime type guards and keep `import type` clean under `verbatimModuleSyntax`.
- **No fabricated data:** Never invent statistics, testimonials, or realistic-looking fake business data in UI components.

## UI, Theme & Accessibility

- Use semantic theme tokens in [frontend/src/global.css](frontend/src/global.css) (no hardcoded colors, verify both light and dark modes).
- Avoid generic AI decoration and avoid em dashes (`—`) in UI copy.
- Maintain WCAG AA contrast and at least 44px touch targets on mobile.
- Keep `cursor-pointer` on enabled interactive elements (`button`, `a[href]`, `select`, checkboxes/radios, `[role="button"]`) and `cursor-not-allowed` on disabled controls (Tailwind CSS v4 defaults buttons to `cursor: default`).
- Preserve visible `focus-visible` outlines, full keyboard navigation, and proper semantic/ARIA attributes (`<label htmlFor>`, `aria-label`, `aria-pressed`, `role="status"`, `role="alert"`).

## Security Guardrails

- Never commit `.env` files, credentials, private keys, or generated `dist/` outputs.
- Keep `service_role` keys and database URLs strictly inside `backend/`.
- Strip internal or sensitive fields in `*.resource.ts` before returning API responses.
- Validate all external payloads and path/redirect inputs against allowlists or schemas.

## Git & Verification Workflow

- **Atomic Conventional Commits:** Make one commit per logical concern (`build`, `chore`, `refactor`, `feat`, `fix`, `test`, `docs`) with short imperative single-line subjects (`<= 72` chars, lowercase, no trailing period, no co-author trailer). Keep manifests with lockfiles and features with their tests.
- Never use `git add .`, `git add -A`, or `git commit -a` blindly; inspect `git status` and `git diff` before staging.
- Before concluding code changes, run the relevant checks:
  - Backend: `cd backend && bun run test && bun run typecheck && bun run build`
  - Frontend: `cd frontend && bun run lint && bun run build` (plus targeted `bun test` when tests exist)
