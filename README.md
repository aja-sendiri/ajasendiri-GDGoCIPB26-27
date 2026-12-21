# Artha

Human-in-the-Loop (HITL) AI operations copilot for Indonesian SMBs (UMKM).

## Documentation

- [CODEBASE.md](CODEBASE.md) - Architecture, folder layout, naming, API envelope, migrations, and commands
- [AGENTS.md](AGENTS.md) - Instructions and quality gates for AI coding agents
- [backend/README.md](backend/README.md) - Backend API setup, CLI generators, migrations, and tests
- [frontend/README.md](frontend/README.md) - Frontend setup, feature generator, theme tokens, and checks

## Quickstart

Requirements: **Bun** and a configured Supabase project (URL, anon key, service role key, Postgres `DATABASE_URL`).

### 1. Backend (`:3000`)

```bash
cd backend
cp .env.example .env
bun install
bun run migrate:status
bun run dev
```

### 2. Frontend (`:5173`)

```bash
cd frontend
cp .env.example .env
bun install
bun run dev
```

## Verification

```bash
cd backend && bun run test && bun run typecheck && bun run build
cd frontend && bun run lint && bun run build
```
