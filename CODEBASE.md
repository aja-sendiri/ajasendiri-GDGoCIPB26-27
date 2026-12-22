# CODEBASE.md

Compact architecture index for **Artha** (`main` branch). Read the linked doc under `docs/` for detailed contracts, gotchas, and checklists. Check [backend/package.json](backend/package.json) and [frontend/package.json](frontend/package.json) for exact dependency versions and scripts.

## Product & Topology

- **Product:** Human-in-the-Loop (HITL) AI operations copilot for Indonesian SMBs (UMKM), built for **Tech League 2026 - Software Development** (GDGoC IPB University).
- **Runtime:** Bun (`bun@1.4.0` declared in `frontend/package.json`; local runtime verified on `1.4.5`).
- **Packages:** Independent `backend/` (Hono API server on `:3000`) and `frontend/` (React + Vite+ SPA on `:5173`), with no root `package.json` and no cross-package relative imports.
  - Note: Empty/legacy local directories (`apps/`, `packages/`, `research/`) are outside the active source layout.

## Documentation Map

| Topic | Authoritative Doc |
| :--- | :--- |
| Agent operating rules & language policy | [AGENTS.md](AGENTS.md) |
| Backend 6-file pattern, auth/RLS gotchas, testing | [docs/backend.md](docs/backend.md) |
| Frontend feature slices, `@/`, `features:sync`, React perf | [docs/frontend.md](docs/frontend.md) |
| Postgres migrations, `service_role` grants, Storage, Realtime | [docs/database.md](docs/database.md) |
| HITL lifecycle, 4 agentic AI criteria, target invariants | [docs/domain.md](docs/domain.md) |
| Consistency rules, API verification, pre-launch checklist | [docs/quality.md](docs/quality.md) |
| Tech League 2026 rules, code freeze, AI/third-party attribution | [docs/competition.md](docs/competition.md) |
| Primary-source research (AI SDK v7, Groq, BullMQ, PDF/XLSX) | [docs/research/agent-stack-best-practices.md](docs/research/agent-stack-best-practices.md) |

## Cross-Package Contracts

- **API envelope:** `{ success: true, message, data }` or `{ success: false, message }` under `/api` ([response.ts](backend/src/helpers/response.ts), [api-client.ts](frontend/src/lib/api-client.ts)).
- **Active backend modules on `feat/chat-ai`:** `approvals` (`/api/approvals`), `auth` (`/api/auth`), `chat` (`/api/chat`), and `health` (`/api/health`) in [backend/src/routes/index.ts](backend/src/routes/index.ts).
- **Active frontend module:** `approvals` (`/approvals` in [frontend/src/routes/index.tsx](frontend/src/routes/index.tsx)).
- **Entry points:** `backend/src/index.ts` (HTTP), `backend/src/jobs/worker.ts` (persistent worker via `bun run worker`), `backend/src/cli/index.ts` (CLI), `frontend/src/main.tsx` (SPA).
- **Generators:** `cd backend && bun run make:modules <name...>` and `bun run make:migration <name>`; `cd frontend && bun run make:module`.

## Naming Conventions

| Artifact | Convention | Example |
| :--- | :--- | :--- |
| Directories | `kebab-case` | `src/features/approvals/` |
| Backend module files / export | `<module>.<role>.ts` / `<module>Route` | `approvals.service.ts`, `chat.repository.ts`, `approvalsRoute` |
| Frontend feature files | `kebab-case.<role>.tsx` | `approvals.page.tsx`, `approval-card.tsx` |
| Frontend hooks & API helpers | `camelCase.ts` | `useApprovals.ts`, `getApprovals.ts` |
| SQL tables & columns | `snake_case` (plural tables) | `action_drafts`, `idempotency_key` |
| TS types / values / consts | `PascalCase` / `camelCase` / `UPPER_SNAKE_CASE` | `ApprovalResource`, `apiRequest`, `SIDEBAR_NAV_ITEMS` |

## Known Drifts & Gaps

- **No CI workflow:** `.github/workflows/` does not exist yet; run backend and frontend verification scripts locally.
- **Frontend toolchain:** `frontend/` runs on `vite-plus` (`vp dev`, `vp build`, `vp preview`, lint-only `vp check` via `check.fmt: false` and `tsc -b` in `build`) plus `bun test` (`bun run test`).
- **Relative imports in `approvals`:** `frontend/src/features/approvals/` still uses `../` imports instead of `@/` (tracked for a separate refactor).
- **Waiting on PR `feat/files` (`#15`):** `T19a` (`context_file_id`, `risk_level`, `workspace_id`, `chat_message_files`), `T19c` (frontend `'executing'` badge/tab), `T20` (`contexts.parser.ts` hardening + `requireAuth`), and `T21` (`FileContextRepository` Supabase adapter) wait for `feat/files` PR merge.
- **Live Postgres / provider smoke tests pending:** `DATABASE_URL` and live AI credentials are not configured in this worktree; mock/unit suites pass locally.
- **Language alignment follow-up:** `frontend/src/config/navigation.ts` uses `'Approval'` and incoming auth work uses English UI/email copy; align user-facing text to Bahasa Indonesia per [AGENTS.md](AGENTS.md) when integrating.
