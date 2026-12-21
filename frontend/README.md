# Artha Frontend

React 19 + Vite 8 + `react-router` v8 + Tailwind CSS v4 + shadcn/ui SPA.

See [../CODEBASE.md](../CODEBASE.md) for the full architecture, naming, and styling contract.

## Setup

```bash
cp .env.example .env
bun install
bun run dev
```

App runs on `http://localhost:5173`.

## Environment Variables

| Key | Purpose |
| :--- | :--- |
| `VITE_API_URL` | Backend base URL (default `http://localhost:3000`) |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase public anon key |

## Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start Vite dev server with automatic feature route sync |
| `bun run make:module` | Interactive Plop generator for a new `src/features/<name>/` module, route, and sidebar item |
| `bun run features:sync` | Sync `src/features/*` routes into `src/routes/index.tsx` |
| `bun run lint` | Sync features and run ESLint |
| `bun run build` | Sync features, run `tsc -b`, and build `dist/` |
| `bun run preview` | Preview the production build locally |

## Conventions

- Put domain modules under `src/features/<name>/` (`api/`, `components/`, `hooks/`, `pages/`, `types/`, `index.ts`).
- Always call the backend through `apiRequest<T>()` in `src/lib/api-client.ts` with runtime validation.
- Use `@/` imports and semantic CSS tokens from `src/global.css` (emerald primary, light and dark modes).
- Keep `cursor-pointer` on enabled interactive controls and `cursor-not-allowed` on disabled controls.
