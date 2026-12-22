# Backend Architecture & Contracts

Guide for `backend/` (Hono API server on Bun, ESM `nodenext`, Supabase Postgres). Check [backend/package.json](../backend/package.json) for current dependency versions and scripts.

## Modular 6-File Pattern

Generate new modules with `cd backend && bun run make:modules <name...> [--minimal] [--no-route] [--force]`. Reference implementation: `backend/src/modules/approvals/`.

| File | Responsibility |
| :--- | :--- |
| `<name>.route.ts` | Create Hono sub-router (`<name>Route`) and bind handlers; auto-mounted in `src/routes/index.ts` via `bun run routes:sync` |
| `<name>.controller.ts` | Resolve auth, validate inputs via request helpers, call service, return `successResponse()` |
| `<name>.service.ts` | Domain rules, state transitions, audit logging, and repository adapter (or delegates to `<name>.repository.ts` when extracted) |
| `<name>.request.ts` | Zod schemas and parsers for params, query, and JSON body |
| `<name>.dto.ts` | Internal input/output types and repository interface only (no runtime DB adapters) |
| `<name>.resource.ts` | Map DB rows to public response shape and omit internal fields |

Optional role-named sub-files when a module grows beyond the 6-file layout (see [AGENTS.md](../AGENTS.md) for the file-size rule): `<name>.repository.ts` (Supabase/SQL adapter), `<name>.schemas.ts` (shared DB column lists and Zod row schemas), and `<name>.transactions.ts` (transactional SQL workflows). Shared Postgres URL, `timestampSchema`, and unique-violation helpers live in [backend/src/lib/db-helpers.ts](../backend/src/lib/db-helpers.ts).

### Layering & Modularity

- Keep dependency flow strictly one-way: `route -> controller -> service -> lib / config / exceptions`.
- Keep each file scoped to one responsibility. Extract shared helpers, pure mappers, and sub-modules when a file grows beyond a single cohesive concern.
- Use `.js` extensions on all relative TypeScript imports (`module: "nodenext"`) and `import type` for type-only imports (`verbatimModuleSyntax: true`).
- `backend/tsconfig.json` enforces `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax`.

## HTTP Envelope & Error Handling

Every API response uses [backend/src/helpers/response.ts](../backend/src/helpers/response.ts):

- Success: `{ success: true, message: string, data: T }` via `successResponse(c, data, message?, statusCode?)`
- Error: `{ success: false, message: string }` via `errorResponse(c, message, statusCode?)`

Throw `new AppException(statusCode, message)` from [backend/src/exceptions/app-exception.ts](../backend/src/exceptions/app-exception.ts) for expected domain or HTTP errors. `statusCode` is typed as Hono `ContentfulStatusCode` (statuses with response bodies, not raw `number` or `204`). [backend/src/middleware/error-handler.ts](../backend/src/middleware/error-handler.ts) maps `AppException` and `HTTPException` to `errorResponse()` and turns unexpected errors into `500`.

Routes mount under `/api` in [backend/src/app.ts](../backend/src/app.ts) (`corsMiddleware` on `/api/*`, global `onError`, JSON `404`). Run `bun run routes:sync` whenever module routes change (automatically run by `dev`, `typecheck`, and `build`).

## Active Endpoints (`feat/chat-ai`)

- `/api/health` ([health.route.ts](../backend/src/modules/health/health.route.ts)):
  - `GET /api/health` (public readiness check returning liveness, uptime, `supabaseConfigured`, `aiConfigured`)
- `/api/auth` ([auth.route.ts](../backend/src/modules/auth/auth.route.ts)):
  - `GET /api/auth/session` (`requireAuth`)
  - `GET /api/auth/me` (`requireAuth`)
  - `PATCH /api/auth/me` (`requireAuthStrict`)
  - `POST /api/auth/logout` (`requireAuthStrict`)
- `/api/approvals` ([approvals.route.ts](../backend/src/modules/approvals/approvals.route.ts)):
  - `GET /api/approvals` (`requireAuth`)
  - `GET /api/approvals/:id` (`requireAuth`)
  - `POST /api/approvals` (`requireAuth`)
  - `PATCH /api/approvals/:id/decision` (`requireAuthStrict`, atomic outbox enqueue on approve)
  - `DELETE /api/approvals/:id` (`requireAuth`)
- `/api/chat` ([chat.route.ts](../backend/src/modules/chat/chat.route.ts)):
  - `POST /api/chat/conversations` (`requireAuth`)
  - `GET /api/chat/conversations` (`requireAuth`)
  - `GET /api/chat/conversations/:id` (`requireAuth`)
  - `POST /api/chat/messages` (`requireAuth`, Postgres burst/daily `429` limits, atomic outbox `202 Accepted`)
  - `GET /api/chat/runs/:runId` (`requireAuth`)
  - `POST /api/chat/runs/:runId/cancel` (`requireAuth`, `409` on terminal state)
  - `GET /api/chat/runs/:runId/events` (`requireAuth`, replayable SSE via `Last-Event-ID` / `?afterSeq=`)

## Auth, Supabase & Security Gotchas

- **Service role bypasses RLS:** [backend/src/lib/supabase.ts](../backend/src/lib/supabase.ts) creates a singleton admin client using `SUPABASE_SERVICE_ROLE_KEY`. Enforce record ownership (`eq('user_id', userId)`) explicitly in every repository query; never rely on RLS when querying through `getSupabaseAdmin()`.
- **Lazy initialization:** `getSupabaseAdmin()` throws `AppException(500, ...)` on first call if `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing, rather than failing at server boot.
- **Strict auth posture:** [backend/src/middleware/auth.ts](../backend/src/middleware/auth.ts) exports `requireAuth` and `requireAuthStrict` (the legacy `resolveOptionalUserId` helper and `findDefaultUserId()` fallback were removed). High-impact mutations (`PATCH /api/auth/me`, `POST /api/auth/logout`, `PATCH /api/approvals/:id/decision`) use `requireAuthStrict`.
- **Validate DB rows at the boundary:** Select explicit column allowlists and parse returned rows with Zod. Postgres `numeric` columns arrive as `number | string | null`; normalize them in `*.resource.ts`.
- **Strip internal fields:** Resource mappers omit `user_id`, `idempotency_key`, raw tool `args`, and internal error traces.
- **CORS:** [backend/src/middleware/cors.ts](../backend/src/middleware/cors.ts) allows `env.frontendUrl` with `Authorization` and `Content-Type` headers.

## Environment Variables

| Key | Read By | Purpose |
| :--- | :--- | :--- |
| `PORT` | `src/config/env.ts` | HTTP port (default `3000`) |
| `FRONTEND_URL` | `src/config/env.ts` | Allowed CORS origin (default `http://localhost:5173`) |
| `SUPABASE_URL` | `src/config/env.ts` | Supabase project URL |
| `SUPABASE_ANON_KEY` | `src/config/env.ts` | User-scoped Supabase auth verification client |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/config/env.ts` | Server-only Supabase admin key |
| `DATABASE_URL` | `src/cli/lib/db.ts`, `src/jobs/job-queue.ts` | Postgres Session pooler URI (port `5432`) for migrations, transactional outbox, and worker |
| `AUTH_VERIFY_MODE` | `src/config/env.ts` | `claims` (default) or `strict` |
| `APP_ENCRYPTION_KEY` | `src/config/env.ts` | Optional 32-byte key (64-char hex or canonical base64) |
| `AI_PROVIDER` | `src/config/env.ts`, `src/lib/ai.ts` | `openai-compatible` (default), `google`, or `groq` |
| `AI_BASE_URL` | `src/config/env.ts`, `src/lib/ai.ts` | Required HTTP/HTTPS base URL for `openai-compatible` (no userinfo/query/hash) |
| `AI_API_KEY` | `src/config/env.ts`, `src/lib/ai.ts` | Provider API key (server-only) |
| `AI_MODEL` | `src/config/env.ts`, `src/lib/ai.ts` | Model identifier for active provider |
| `AI_MAX_STEPS` | `src/config/env.ts` | Bounded agent loop step cap (default `6`, range `1..12`) |
| `WORKER_POLL_INTERVAL_MS` | `src/config/env.ts` | Queue poll interval (default `1000`, range `100..60000`) |
| `WORKER_LEASE_SECONDS` | `src/config/env.ts` | Visibility lease duration (default `120`, range `15..3600`) |
| `WORKER_CONCURRENCY` | `src/config/env.ts` | Max concurrent worker jobs (default `2`, range `1..20`) |
| `CHAT_DAILY_RUN_LIMIT` | `src/config/env.ts` | Per-user daily `POST /api/chat/messages` quota (default `50`, range `1..1000`) |
| `CHAT_BURST_RUN_LIMIT_PER_MIN` | `src/config/env.ts` | Per-user 1-minute burst quota (default `10`, range `1..120`) |

## Testing Pattern

Tests live in `backend/tests/` and run with `cd backend && bun run test` (`bun test`).

- Inject a repository interface into service functions with the Supabase repository as default parameter (see `ApprovalsRepository` in [approvals.dto.ts](../backend/src/modules/approvals/approvals.dto.ts) and [approvals.test.ts](../backend/tests/modules/approvals.test.ts)).
- Unit-test service transitions, conflict/not-found errors, resource field stripping, and route wiring against fake in-memory repositories without requiring live Supabase credentials.
- Test CLI helpers under `backend/tests/cli/`, durable queue/executor workers under `backend/tests/jobs/`, and agent tools/orchestrator/SSE/evals under `backend/tests/modules/chat/`.

## CLI Commands

Defined in [backend/package.json](../backend/package.json) and [backend/src/cli/index.ts](../backend/src/cli/index.ts): `dev`, `routes:sync`, `make:modules`, `make:migration`, `migrate`, `migrate:status`, `migrate:rollback`, `migrate:fresh`, `seed`, `check:file-size`, `test`, `typecheck`, `build`, `start`, `worker`.
