# Artha Frontend

React + Vite+ (`vite-plus`) SPA styled with Tailwind CSS v4 and shadcn/ui. Check [frontend/package.json](package.json) for current dependency versions and scripts, and [../docs/frontend.md](../docs/frontend.md) for architecture contracts, performance rules, and gotchas.

## Setup

```bash
cp .env.example .env
bun install
bun run dev
```

Default URL: `http://localhost:5173`.

## Environment Variables

Copy values into `frontend/.env` (never commit `.env`):

| Key | Read By | Notes |
| :--- | :--- | :--- |
| `VITE_API_URL` | `src/config/env.ts` | Backend base URL, falls back to `http://localhost:3000` |
| `VITE_SUPABASE_URL` | Reserved in `.env.example` | Not read by `src/config/env.ts` on `main` yet |
| `VITE_SUPABASE_ANON_KEY` | Reserved in `.env.example` | Not read by `src/config/env.ts` on `main` yet |

## Common Scripts

- Dev server: `bun run dev` (`vp dev`)
- Scaffold feature + route + sidebar entry: `bun run make:module`
- Prune deleted features from routes/sidebar: `bun run features:sync` *(prune-only: does not register new folders automatically)*
- Unit tests: `bun run test` (`bun test`)
- Verification: `bun run test && bun run lint && bun run build` (`lint` runs lint-only `vp check` with `check.fmt: false`; `build` runs `tsc -b && vp build`)
- Preview production bundle: `bun run preview` (`vp preview`)

## Key Notes

- Use `@/` imports across `frontend/src/` and semantic tokens from `src/global.css`.
- Route backend calls through `apiRequest<T>()` in `src/lib/api-client.ts` with runtime validation.
- Write user-facing UI copy in Bahasa Indonesia with foreign technical terms in *italic* (see [../AGENTS.md](../AGENTS.md)).
- Use `bun install --frozen-lockfile` in CI/hosting so `vite-plus`, its platform binary, and `overrides` resolve strictly from `bun.lock` (`vp` runs locally from `node_modules/.bin/vp`).

## References

- [../CODEBASE.md](../CODEBASE.md) - Repository overview and doc index
- [../docs/frontend.md](../docs/frontend.md) - Feature layout, `sync-features.js` gotchas, React perf rules
- [../docs/quality.md](../docs/quality.md) - Accessibility, UX, and pre-launch checklist
