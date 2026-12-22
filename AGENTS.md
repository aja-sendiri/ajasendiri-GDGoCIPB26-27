# AGENTS.md

Operating instructions for contributors and AI coding agents working on **Artha**.

## Language Policy

- **UI copy & competition deliverables:** Write user-facing UI text, user-facing error messages, `README.md`, and competition docs (`docs/competition.md`) in **Bahasa Indonesia** with foreign technical terms in *italic* (Tech League 2026 guidebook rule, p. 13).
- **Code & internal technical docs:** Keep code identifiers, file names, API field names, commit messages, PR titles, `CODEBASE.md`, `AGENTS.md`, `backend/README.md`, `frontend/README.md`, and technical `docs/*.md` in **English**.
- **Agent replies:** Match the user's conversation language (Bahasa Indonesia when the user writes in Bahasa Indonesia, English when in English).

## Context Pointers (Read What Matches Your Task)

Start from [CODEBASE.md](CODEBASE.md), then load only the docs relevant to the change:

- Backend module, API route, auth, or unit test: [docs/backend.md](docs/backend.md)
- Frontend feature, UI component, styling, or React performance: [docs/frontend.md](docs/frontend.md)
- SQL migration, RLS policy, grants, Storage, or Realtime: [docs/database.md](docs/database.md)
- HITL workflow, `action_drafts` lifecycle, synthetic data, or 4 agentic criteria: [docs/domain.md](docs/domain.md)
- AI, streaming, queue, or document parsing (`ai`, `@ai-sdk/groq`, `@ai-sdk/react`, `bullmq`, `ioredis`, `unpdf`, `exceljs`, `jszip`): [docs/research/agent-stack-best-practices.md](docs/research/agent-stack-best-practices.md)
- Divergence resolution, library API verification, or pre-launch audit: [docs/quality.md](docs/quality.md)
- Competition rules, deliverables, AI/third-party attribution log, or code freeze: [docs/competition.md](docs/competition.md)

Verify live facts directly from `backend/package.json`, `frontend/package.json`, `backend/src/routes/index.ts`, `frontend/src/routes/index.tsx`, and `backend/src/db/migrations/` when a branch diverges from docs. Treat old branches or stashes as non-authoritative.

## Engineering Standards

- **Modularity & SRP:** Keep every file focused on one cohesive responsibility. Extract helpers, hooks, sub-components, or sub-modules before a file becomes monolithic. Reuse existing generators (`cd backend && bun run make:modules`, `cd frontend && bun run make:module`) and shared helpers (`helpers/response.ts`, `lib/api-client.ts`).
- **File size & decomposition:** Keep hand-written source files at a soft target of `<= 350` lines (review and plan splits above `350`) and a hard cap of `500` lines, enforced by `cd backend && bun run check:file-size` (also run during `typecheck` and `build`). Exempt test files (`tests/**`), generated/vendored UI primitives (`frontend/src/components/ui/**`), SQL migrations (`backend/src/db/migrations/**`), and lockfiles. When a backend module outgrows its 6-file layout, extract cohesive role-named files (`<name>.repository.ts`, `<name>.schemas.ts`, `<name>.transactions.ts`, or local helpers) rather than placing runtime DB adapters in `*.dto.ts`.
- **Verify library APIs first:** Read installed types/source in `node_modules/` and official docs for the exact version in `package.json` before implementing against evolving libraries (`ai` v7, `hono` v5, `react-router` v8, `tailwindcss` v4, `zod` v4, `bullmq` v6).
- **Consistency precedence:** Follow repo docs > tooling configs > dominant code pattern > user decision > general best practices (see [docs/quality.md](docs/quality.md)).
- **Backend essentials:** Follow the 6-file module layout (`route`, `controller`, `service`, `request`, `dto`, `resource`), return `{ success, message, data }` via `helpers/response.ts`, throw `AppException` with Hono `ContentfulStatusCode`, use `.js` extensions on relative imports (`nodenext`), and inject repository interfaces into services for `bun test`.
- **Frontend essentials:** Follow feature-sliced layout under `src/features/<name>/`, use `@/` imports across `frontend/src/`, route backend requests through `apiRequest<T>()` with runtime validation, and remember `features:sync` only prunes deleted feature folders (matching sidebar `entry.id` to `src/features/<id>/`).
- **Database essentials:** Add timestamped migrations in `backend/src/db/migrations/` with `-- @up` and `-- @down` markers; leave applied migrations immutable. Always add `grant select, insert, update, delete ... to service_role;` (and matching `revoke` in `-- @down`) for every new table.
- **Clean code & types:** Write self-documenting code without explanatory comments (`//`, `/* */`, `{/* */}`, `#`, `--`), keeping only required tool/SQL directives (`-- @up` / `-- @down`). Use strict TypeScript with Zod or explicit runtime type guards and clean `import type` imports instead of `any`.
- **UI, theme & accessibility:** Use semantic tokens from [frontend/src/global.css](frontend/src/global.css) (verified in light and dark modes), WCAG AA contrast, 44px minimum mobile touch targets, `cursor-pointer` on enabled interactive controls, `cursor-not-allowed` on disabled controls, visible `focus-visible` outlines, keyboard navigation, and proper labels/ARIA attributes. Write clear copy without em dashes (`—`).

## Security, Data & Competition Guardrails

- Keep `.env` files, credentials, private keys, `service_role` keys, and `DATABASE_URL` strictly out of Git and confined to `backend/`.
- Remember `getSupabaseAdmin()` bypasses RLS: enforce explicit `user_id` ownership filters in every backend repository query.
- Strip internal or sensitive fields in `*.resource.ts` before returning API responses, and validate all external inputs, URLs/redirects, and uploaded files against strict schemas and limits.
- Use strictly synthetic/fictional data in seeds, demo accounts, screenshots, videos, and UI states; never invent realistic personal data or unverified business metrics.
- Whenever adding a new dependency, UI template, external asset, or significant AI-assisted contribution, update the attribution and AI declaration log in [docs/competition.md](docs/competition.md).
- Respect the Tech League 2026 **code freeze** after `2027-01-06 23:59 WIB` (maintenance only; see [docs/competition.md](docs/competition.md)).

## Git & Verification Workflow

- Make atomic Conventional Commits (`build`, `chore`, `refactor`, `feat`, `fix`, `test`, `docs`) with short imperative lowercase single-line subjects (`<= 72` chars, no trailing period, no co-author trailer). Keep manifests with lockfiles and features with their tests.
- Inspect `git status` and `git diff` before staging specific paths (avoid blind `git add .`, `git add -A`, or `git commit -a`).
- Run matching verification before concluding changes:
  - Backend: `cd backend && bun run test && bun run typecheck && bun run build`
  - Frontend: `cd frontend && bun run test && bun run lint && bun run build`
  - Docs-only: verify relative markdown links, check claims against live files, and confirm no secrets or restricted strings appear.
