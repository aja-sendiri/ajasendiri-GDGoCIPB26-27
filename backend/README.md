# Artha Backend

Hono v5 API server running on Bun with modular 6-file architecture and Supabase Postgres.

See [../CODEBASE.md](../CODEBASE.md) for the full architecture and response envelope contract.

## Setup

```bash
cp .env.example .env
bun install
bun run dev
```

Server listens on `http://localhost:3000` (configurable via `PORT`).

## Environment Variables

| Key | Purpose |
| :--- | :--- |
| `PORT` | HTTP port (default `3000`) |
| `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:5173`) |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (server-only) |
| `DATABASE_URL` | Postgres connection URL for the migration CLI |

## Scripts & CLI Generators

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start dev server with route watcher |
| `bun run routes:sync` | Sync `src/modules/*` routes into `src/routes/index.ts` |
| `bun run make:modules <name...> [--minimal] [--no-route] [--force]` | Scaffold 6-file module(s) from `stubs/` |
| `bun run make:migration <name> [--create=<table>]` | Create timestamped SQL migration with `-- @up` / `-- @down` |
| `bun run migrate` | Apply pending migrations |
| `bun run migrate:status` | Show applied/pending/missing migrations |
| `bun run migrate:rollback [--step=<n>]` | Roll back the latest batch(es) |
| `bun run migrate:fresh [--force]` | Drop and re-run all migrations in `public` (destructive) |
| `bun run test` | Run `bun test` suite |
| `bun run typecheck` | Sync routes and run `tsc --noEmit` |
| `bun run build` | Sync routes, typecheck, and bundle `dist/index.js` |

## Module Convention

Every module under `src/modules/<name>/` uses 6 files:
`<name>.route.ts`, `<name>.controller.ts`, `<name>.service.ts`, `<name>.request.ts`, `<name>.dto.ts`, `<name>.resource.ts`.

Use `.js` extensions on all relative imports (`moduleResolution: "nodenext"`).
