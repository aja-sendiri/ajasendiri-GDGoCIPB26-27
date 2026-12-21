# CODEBASE.md

Authoritative technical reference for AI coding agents and contributors working on **Artha** (`main` branch). Every path, package, script, and contract below reflects the live codebase. When changing architecture, scripts, or schema, update this file in the same change.

---

## 1. Product & Repository Layout

- **Product:** **Artha**, a Human-in-the-Loop (HITL) AI operations copilot for Indonesian SMBs (UMKM) that unifies receipts/PDFs, inventory, contacts, and chats into a reviewable approval workflow.
- **Runtime:** **Bun** (`bun install`, `bun run dev`, `bun run test`, `bun run typecheck`, `bun run build`, `bun run lint`).
- **Topology:** Independent `backend/` and `frontend/` packages (no root `package.json`, no cross-package relative imports between `backend/` and `frontend/`).
  - Note: Legacy empty/ignored directories (`apps/`, `packages/`) may exist locally from earlier experiments; do not put new code in them.

```text
.
├── AGENTS.md                       # AI agent operating rules and commit/QA checklist
├── CODEBASE.md                     # This file (architecture & contract source of truth)
├── README.md                       # Quickstart and doc index
├── docs/
│   └── research/
│       └── agent-stack-best-practices.md
├── backend/                        # Hono v5 API server (Bun, ESM nodenext)
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── stubs/                      # Codegen templates for `bun run make:modules`
│   │   ├── crud/                   # 6-file CRUD stubs
│   │   └── minimal/                # 6-file minimal stubs
│   ├── tests/                      # Bun unit & route tests (`bun test`)
│   │   ├── cli/
│   │   └── modules/
│   └── src/
│       ├── index.ts                # Bun.serve entrypoint (port from env.port)
│       ├── app.ts                  # Hono app: CORS, error handler, 404, /api mount
│       ├── cli/                    # Custom CLI (`make:migration`, `make:modules`, `migrate*`, `routes:sync`, `dev`)
│       ├── config/env.ts           # Typed env reader (`PORT`, `FRONTEND_URL`, `SUPABASE_*`)
│       ├── db/
│       │   ├── migrations/         # Timestamped SQL files with `-- @up` / `-- @down`
│       │   └── schema/             # Reserved (`.gitkeep`)
│       ├── exceptions/app-exception.ts
│       ├── helpers/response.ts     # Standard `{ success, message, data }` helpers
│       ├── jobs/                   # Reserved for background workers (`.gitkeep`)
│       ├── lib/supabase.ts         # `getSupabaseAdmin()` service-role client
│       ├── middleware/
│       │   ├── auth.ts             # `resolveOptionalUserId(c)`
│       │   ├── cors.ts
│       │   └── error-handler.ts
│       ├── modules/                # Feature modules (6-file pattern)
│       │   └── approvals/          # Active reference module
│       └── routes/index.ts         # Auto-synced by `bun run routes:sync`
└── frontend/                       # React 19 + Vite 8 SPA (Tailwind CSS v4 + shadcn/ui)
    ├── .env.example
    ├── components.json             # shadcn/ui configuration
    ├── eslint.config.js            # ESLint 10 + TS + react-hooks + react-refresh
    ├── package.json
    ├── plopfile.js                 # Feature generator (`bun run make:module`)
    ├── plop-helpers/               # `sync-features.js` + generator actions
    ├── plop-templates/module/      # Handlebars templates for new features
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── vite.config.ts              # React + Tailwind v4 + feature sync plugin
    └── src/
        ├── main.tsx                # App bootstrap
        ├── App.tsx                 # Shell, `TooltipProvider`, `MainLayout`, `Toaster`
        ├── global.css              # Design tokens (light/dark, emerald primary, radius, font)
        ├── config/
        │   ├── env.ts              # Validated `VITE_API_URL`
        │   └── navigation.ts       # `SIDEBAR_NAV_ITEMS`, icon map, ordering, default route
        ├── layouts/main.layout.tsx # Responsive sidebar + header shell
        ├── routes/index.tsx        # `AppRoutes` and auto-synced `FEATURE_ROUTES`
        ├── lib/
        │   ├── api-client.ts       # `apiRequest<T>()`, `ApiError`, runtime envelope guards
        │   └── utils.ts            # `cn()` helper
        ├── types/api.ts            # `ApiResponse<T>` envelope types
        ├── hooks/
        │   ├── use-mobile.ts
        │   └── useTheme.ts
        ├── components/
        │   ├── ui/                 # shadcn/ui primitives (Radix-based, kebab-case)
        │   └── custom/             # App-specific reusable components
        └── features/               # Feature-sliced modules
            └── approvals/          # Active reference feature
```

---

## 2. Installed Stack

### Backend (`backend/package.json`)
- **HTTP & Validation:** `hono@^5.0.3`, `zod@^4.6.7`
- **Database / Auth / Storage:** `@supabase/supabase-js@^2.120.1`, Bun built-in `SQL` (used by migration CLI)
- **AI / Async / Docs (installed, wire only when implementing features):** `ai@^7.1.16`, `@ai-sdk/groq@^4.0.100`, `bullmq@^6.9.0`, `ioredis@^6.2.0`, `exceljs@^4.4.0`, `jszip@^3.10.2`, `unpdf@^3.1.0`
- **Tooling:** TypeScript `^7.0.2`, `@types/bun@^1.5.0`, `bun test`

### Frontend (`frontend/package.json`)
- **Core:** `react@^19.3.1`, `react-dom@^19.3.1`, `react-router@^8.5.5`, `vite@^8.4.3`
- **Styling & UI:** `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `tw-animate-css@^1.5.0`, `shadcn@^4.24.1`, `radix-ui@^1.9.1`, `lucide-react@^1.94.0`, `class-variance-authority@^0.7.1`, `sonner@^2.0.8`, `@fontsource-variable/geist@^5.3.1`
- **Forms / Validation / Layout / AI:** `react-hook-form@^7.94.0`, `@hookform/resolvers@^7.0.24`, `zod@^4.6.7`, `react-grid-layout@^3.1.0`, `@ai-sdk/react@^4.0.212`, `@supabase/supabase-js@^2.120.1`
- **Tooling:** TypeScript `~6.0.3`, ESLint `^10.17.0`, `plop@^4.0.5`
- **State / Fetching:** Plain React hooks + `apiRequest<T>()` in `src/lib/api-client.ts`. Do **not** assume TanStack Query is installed.

---

## 3. Backend Architecture & Contracts

### Modular 6-File Pattern (`backend/src/modules/<name>/`)
Generate new modules with `cd backend && bun run make:modules <name...> [--minimal] [--no-route] [--force]`.

| File | Responsibility |
| :--- | :--- |
| `<name>.route.ts` | Create Hono sub-router and attach handlers; auto-mounted in `src/routes/index.ts` via `routes:sync` |
| `<name>.controller.ts` | Parse request/params, validate with request schemas, call service, return `successResponse()` |
| `<name>.service.ts` | Business logic, Supabase queries, state checks, audit logging; throw `AppException` on domain errors |
| `<name>.request.ts` | Zod schemas and input validators |
| `<name>.dto.ts` | Internal input/output TypeScript interfaces |
| `<name>.resource.ts` | Map DB rows to public API JSON shape; strip internal or sensitive fields |

### Layering & ESM Rules
- Dependency direction: `route -> controller -> service -> lib / config / exceptions` (never import `route` or `controller` from `service` or `lib`).
- `backend/tsconfig.json` enforces `module: "nodenext"`, `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`.
- Always use **`.js` extensions** on relative TypeScript imports (e.g., `'./approvals.controller.js'`).
- Use `import type` for type-only imports.

### HTTP Response Envelope & Error Handling
All endpoints return the standard envelope from [response.ts](backend/src/helpers/response.ts):

```ts
// Success
{ success: true, message: string, data: T }

// Error
{ success: false, message: string }
```

- Throw `new AppException(statusCode, message)` for expected HTTP/domain errors ([app-exception.ts](backend/src/exceptions/app-exception.ts)).
- Global `errorHandler` ([error-handler.ts](backend/src/middleware/error-handler.ts)) converts `AppException` and `HTTPException` to `errorResponse()` and returns `500` for unexpected errors.
- All API routes are mounted under `/api` in [app.ts](backend/src/app.ts).

### Active Backend Endpoints (`main`)
Base path: `/api/approvals` ([approvals.route.ts](backend/src/modules/approvals/approvals.route.ts))
- `GET /api/approvals`
- `GET /api/approvals/:id`
- `POST /api/approvals`
- `PATCH /api/approvals/:id/decision`
- `DELETE /api/approvals/:id`

Note: `backend/src/middleware/auth.ts` currently exports `resolveOptionalUserId(c)` on `main`. When integrating stricter auth (e.g., from feature branches), preserve backward compatibility or update callers explicitly.

---

## 4. Database & Migrations

Migrations live in `backend/src/db/migrations/` and are managed by the Bun CLI (`backend/src/cli/commands/migrate.ts`).

- Create migration: `bun run make:migration <name> [--create=<table>]`
- Run pending: `bun run migrate`
- Check status: `bun run migrate:status`
- Rollback batch: `bun run migrate:rollback [--step=<n>]`
- Fresh reset (destructive): `bun run migrate:fresh [--force]`

### Migration Format
Every timestamped migration file uses explicit section markers:

```sql
-- @up
-- forward SQL here

-- @down
-- rollback SQL here
```

- Never edit an already-applied migration; create a new timestamped migration instead.
- `0001_initial_schema.sql` defines 9 core tables (`public.profiles`, `public.contacts`, `public.products`, `public.documents`, `public.action_drafts`, `public.transactions`, `public.stock_movements`, `public.notifications`, `public.audit_logs`), the private `receipts` Storage bucket, and Supabase Realtime publications for `public.notifications` and `public.action_drafts`.
- `2026-12-21_094901_grant_service_role_access.sql` grants table access to `service_role`.
- Keep RLS enabled and restrict `security definer` functions with `set search_path = ''` and explicit `revoke execute` where appropriate.

---

## 5. Frontend Architecture & Contracts

### Feature-Sliced Layout (`frontend/src/features/<name>/`)
Generate new features with `cd frontend && bun run make:module` (uses `plopfile.js` to scaffold files and register route + sidebar item).

```text
src/features/<name>/
├── api/            # Functions calling `apiRequest<T>()` with runtime validators
├── components/     # Feature-scoped UI components (`kebab-case.tsx`)
├── hooks/          # Stateful feature hooks (`use<Name>.ts`)
├── pages/          # Route-level composition (`<name>.page.tsx`)
├── types/          # Domain DTOs and runtime type guards (`schema.ts`)
└── index.ts        # Public barrel export for the feature
```

- `bun run features:sync` (and the Vite plugin in `vite.config.ts`) keeps `FEATURE_ROUTES` in `src/routes/index.tsx` and sidebar items aligned when feature folders are added or removed.
- Use `@/` path alias for imports inside `frontend/src/`.
- `frontend/tsconfig.app.json` enforces `strict: true`, `verbatimModuleSyntax: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `erasableSyntaxOnly: true`, `noFallthroughCasesInSwitch: true`.
- Export only React components from `.tsx` files where possible so `eslint-plugin-react-refresh` stays clean; place contexts, hooks, and type guards in adjacent `.ts` files.

### API Client Contract (`frontend/src/lib/api-client.ts`)
- Always go through `apiRequest<T>(path, isValidData, options)` instead of calling `fetch()` directly in components.
- `isValidData` performs runtime validation on `payload.data` before returning typed `T`.
- Handle `ApiError` (`status`, `code`, `message`) for UI error states.

### Design Tokens & Styling (`frontend/src/global.css`)
- Theme uses Tailwind CSS v4 CSS variables with `oklch(...)` tokens for both `:root` (light) and `.dark` (dark).
- Key tokens: `--background`, `--foreground`, `--card`, `--primary` (emerald), `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--ring`, `--radius`, `--font-sans` (`Google Sans`, `Geist Variable` fallback).
- Use semantic tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `border-border`) instead of hardcoded hex/rgb values.
- Prefer shadcn/ui primitives under `src/components/ui/` and app wrappers under `src/components/custom/`.
- Keep `cursor-pointer` on enabled interactive controls and `cursor-not-allowed` on disabled controls (Tailwind CSS v4 defaults buttons to `cursor: default`).

---

## 6. Naming Conventions

| Artifact | Convention | Example |
| :--- | :--- | :--- |
| Directories | `kebab-case` | `src/features/approvals/` |
| Backend module files | `<module>.<role>.ts` | `approvals.service.ts` |
| Backend route export | `<module>Route` | `approvalsRoute` |
| Frontend feature files | `kebab-case` + role suffix | `approvals.page.tsx`, `approval-card.tsx` |
| Frontend hooks & API files | `camelCase.ts` | `useApprovals.ts`, `getApprovals.ts` |
| shadcn/ui & custom components | `kebab-case.tsx` | `src/components/ui/button.tsx` |
| SQL tables & columns | `snake_case` (plural tables) | `action_drafts`, `idempotency_key` |
| TypeScript types / values / consts | `PascalCase` / `camelCase` / `UPPER_SNAKE_CASE` | `ApprovalResource`, `apiRequest`, `SIDEBAR_NAV_ITEMS` |

---

## 7. Environment Variables

Copy `.env.example` to `.env` inside each package (never commit `.env`).

- **`backend/.env`:** `PORT`, `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`
- **`frontend/.env`:** `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

---

## 8. Commands Reference

| Task | Directory | Command |
| :--- | :--- | :--- |
| Dev server (`:3000`) | `backend/` | `bun run dev` |
| Sync backend routes | `backend/` | `bun run routes:sync` |
| Generate backend module | `backend/` | `bun run make:modules <name> [--minimal] [--no-route]` |
| Generate SQL migration | `backend/` | `bun run make:migration <name> [--create=<table>]` |
| Apply / inspect migrations | `backend/` | `bun run migrate` / `bun run migrate:status` |
| Backend tests | `backend/` | `bun run test` |
| Backend typecheck / build | `backend/` | `bun run typecheck` / `bun run build` |
| Dev server (`:5173`) | `frontend/` | `bun run dev` |
| Generate frontend feature | `frontend/` | `bun run make:module` |
| Sync frontend features | `frontend/` | `bun run features:sync` |
| Frontend lint / build | `frontend/` | `bun run lint` / `bun run build` |
