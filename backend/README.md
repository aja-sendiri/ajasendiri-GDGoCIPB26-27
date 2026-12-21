# Artha Backend

Hono API server on Bun using the modular 6-file pattern and Supabase Postgres. Check [backend/package.json](package.json) for current dependency versions and scripts, and [../docs/backend.md](../docs/backend.md) for architecture contracts, gotchas, and testing conventions.

## Setup

```bash
cp .env.example .env
bun install
bun run migrate:status
bun run dev
```

Default URL: `http://localhost:3000` (configurable via `PORT`).

## Environment Variables

Copy values into `backend/.env` (never commit `.env`):

| Key | Read By | Notes |
| :--- | :--- | :--- |
| `PORT` | `src/config/env.ts` | Optional, default `3000` |
| `FRONTEND_URL` | `src/config/env.ts` | Allowed CORS origin, default `http://localhost:5173` |
| `SUPABASE_URL` | `src/config/env.ts` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/config/env.ts` | Server-only admin key (bypasses RLS) |
| `DATABASE_URL` | `src/cli/lib/db.ts` | Session pooler URI (port `5432`), migration CLI only |
| `SUPABASE_ANON_KEY` | Reserved in `.env.example` | Not read by `src/config/env.ts` on `main` yet |

## Common Scripts

- Dev server with route watcher: `bun run dev`
- Scaffold module(s): `bun run make:modules <name...> [--minimal] [--no-route] [--force]`
- Sync routes: `bun run routes:sync`
- Migrations: `bun run make:migration <name> [--create=<table>]`, `bun run migrate`, `bun run migrate:status`, `bun run migrate:rollback [--step=<n>]`, `bun run migrate:fresh [--force]`
- Verification: `bun run test && bun run typecheck && bun run build`

## References

- [../CODEBASE.md](../CODEBASE.md) - Repository overview and doc index
- [../docs/backend.md](../docs/backend.md) - 6-file module contract, auth/RLS gotchas, testing pattern
- [../docs/database.md](../docs/database.md) - Migrations, grants (`service_role`), RLS, Storage, Realtime
- [../docs/research/agent-stack-best-practices.md](../docs/research/agent-stack-best-practices.md) - AI/queue/document-parsing guidance
