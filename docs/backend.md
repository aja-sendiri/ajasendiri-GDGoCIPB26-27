# Backend Architecture & Contracts

Guide for `backend/` (Hono API server on Bun, ESM `nodenext`, Supabase Postgres). Check [backend/package.json](../backend/package.json) for current dependency versions and scripts.

## Modular 6-File Pattern

Generate new modules with `cd backend && bun run make:modules <name...> [--minimal] [--no-route] [--force]`. Reference implementation: `backend/src/modules/approvals/`.

| File | Responsibility |
| :--- | :--- |
| `<name>.route.ts` | Create Hono sub-router (`<name>Route`) and bind handlers; auto-mounted in `src/routes/index.ts` via `bun run routes:sync` |
| `<name>.controller.ts` | Resolve auth, validate inputs via request helpers, call service, return `successResponse()` |
| `<name>.service.ts` | Domain rules, state transitions, audit logging, repository adapter with explicit column lists and Zod row parsing |
| `<name>.request.ts` | Zod schemas and parsers for params, query, and JSON body |
| `<name>.dto.ts` | Internal input/output types and repository interface |
| `<name>.resource.ts` | Map DB rows to public response shape and omit internal fields |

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

## Active Endpoints (`main`)

Base path `/api/approvals` ([approvals.route.ts](../backend/src/modules/approvals/approvals.route.ts)):

- `GET /api/approvals`
- `GET /api/approvals/:id`
- `POST /api/approvals`
- `PATCH /api/approvals/:id/decision`
- `DELETE /api/approvals/:id`

## Auth, Supabase & Security Gotchas

- **Service role bypasses RLS:** [backend/src/lib/supabase.ts](../backend/src/lib/supabase.ts) creates a singleton admin client using `SUPABASE_SERVICE_ROLE_KEY`. Enforce record ownership (`eq('user_id', userId)`) explicitly in every repository query; never rely on RLS when querying through `getSupabaseAdmin()`.
- **Lazy initialization:** `getSupabaseAdmin()` throws `AppException(500, ...)` on first call if `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing, rather than failing at server boot.
- **Current auth posture on `main`:** [backend/src/middleware/auth.ts](../backend/src/middleware/auth.ts) exports `resolveOptionalUserId(c)`. When a Bearer token is supplied, it validates it via `supabase.auth.getUser(token)`; when omitted, it returns `null` (and `createApproval` currently falls back to `findDefaultUserId()` in [approvals.service.ts](../backend/src/modules/approvals/approvals.service.ts)). Keep new sensitive endpoints authenticated explicitly and coordinate auth changes across callers.
- **Validate DB rows at the boundary:** Follow `approvals.service.ts` by selecting explicit column allowlists and parsing returned rows with Zod. Postgres `numeric` columns arrive as `number | string | null`; normalize them in `*.resource.ts`.
- **Strip internal fields:** `toApprovalResource()` omits `user_id`, `idempotency_key`, `reviewed_at`, `executed_at`, and `updated_at`. Preserve the same boundary in every new resource mapper.
- **CORS:** [backend/src/middleware/cors.ts](../backend/src/middleware/cors.ts) allows `env.frontendUrl` with `Authorization` and `Content-Type` headers.

## Environment Variables

| Key | Read By | Purpose |
| :--- | :--- | :--- |
| `PORT` | `src/config/env.ts` | HTTP port (default `3000`) |
| `FRONTEND_URL` | `src/config/env.ts` | Allowed CORS origin (default `http://localhost:5173`) |
| `SUPABASE_URL` | `src/config/env.ts` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/config/env.ts` | Server-only Supabase admin key |
| `DATABASE_URL` | `src/cli/lib/db.ts` | Postgres Session pooler URI (port `5432`) for migration CLI only |
| `SUPABASE_ANON_KEY` | Reserved in `.env.example` | Not read by `src/config/env.ts` on `main` yet |

## Testing Pattern

Tests live in `backend/tests/` and run with `cd backend && bun run test` (`bun test`).

- Inject a repository interface into service functions with the Supabase repository as default parameter (see `ApprovalsRepository` in [approvals.dto.ts](../backend/src/modules/approvals/approvals.dto.ts) and [approvals.test.ts](../backend/tests/modules/approvals.test.ts)).
- Unit-test service transitions, conflict/not-found errors, resource field stripping, and route wiring against fake in-memory repositories without requiring live Supabase credentials.
- Test CLI helpers under `backend/tests/cli/`.

## CLI Commands

Defined in [backend/package.json](../backend/package.json) and [backend/src/cli/index.ts](../backend/src/cli/index.ts): `dev`, `routes:sync`, `make:modules`, `make:migration`, `migrate`, `migrate:status`, `migrate:rollback`, `migrate:fresh`, `test`, `typecheck`, `build`, `start`.
