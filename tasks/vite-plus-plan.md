# Implementation Plan: Frontend Migration to Vite+ (`vite-plus@1.11.1`)

## Overview

Migrate `frontend/` from **Vite `8.4.4` + ESLint `10.17.0`** to **Vite+ (`vite-plus@1.11.1`)** while keeping the existing **React 19 + Tailwind CSS v4 + TypeScript `~6.0.3` + Bun `1.4.x`** architecture intact and fully reversible. This plan lives in separate files (`tasks/vite-plus-plan.md` and `tasks/vite-plus-todo.md`) so the active `#13` Phase 7 checklist in [tasks/plan.md](plan.md) and [tasks/todo.md](todo.md) remains untouched.

## Locked Decisions (2026-12-22)

1. **Final target:** Merge/push directly to `main` (without PR) only after full local verification and QA + Security + Reviewer gates pass. Workers never push.
2. **Oxfmt:** **Lint-only** (`check: { fmt: false }`). Keep existing formatting untouched across both `src/components/ui/**` (shadcn double quotes, no semicolons) and the 57 app files (single quotes, semicolons).
3. **Typecheck:** **Keep `tsc -b` in `build`.** Do not enable `tsrs` `typeAware` or `typeCheck` (currently `7.1.0-rc.5`). Keep `frontend/tsconfig.json` `baseUrl` unchanged unless `vp lint` or `vp check` empirically rejects it.
4. **Tests:** **Keep `bun test`.** Do not rewrite `frontend/tests/*.test.ts` to Vitest; add `"test": "bun test"` to `frontend/package.json`.

## Technical Basis & Constraints

- **Verified versions:** `vite-plus@1.11.1` (`MIT`), `@voidzero-dev/vite-plus-core@8.4.4001` (`MIT`), `oxlint@1.98.0` (`MIT`), `oxfmt@0.83.0` (`MIT`), `vitest@5.1.2` (`MIT`), `tsrs@7.1.0-rc.5` (`Apache-2.0`).
- **Bun standalone rule:** `frontend/` has no `workspaces` field, so do **not** use `catalog:`. Declare concrete versions, mirror `"vite": "npm:@voidzero-dev/vite-plus-core@8.4.4001"` in `devDependencies`, and add matching `"overrides"` for `vite` and `vitest`.
- **Custom plugin:** Keep `artha-sync-features` (`buildStart`, `configureServer`, `closeBundle`) in `frontend/vite.config.ts` and change `import { defineConfig, type Plugin } from 'vite'` to `'vite-plus'`.
- **Ambient types:** Keep `"types": ["vite/client"]` in `frontend/tsconfig.app.json` (resolves via `@voidzero-dev/vite-plus-core`).
- **Non-touch boundaries:** Do not edit `tasks/plan.md`, `tasks/todo.md`, `backend/`, `frontend/src/components/ui/**`, or any file touched by `origin/feat/files` (PR #25).
- **No-comment rule:** Do not add new comments in code, config, or test files; preserve existing comments.

## Dependency Graph

```text
T-VP0 (tasks/vite-plus-plan.md + todo.md)
  |
  v
T-VP1 (install vite-plus@1.11.1 + vite alias + overrides, keep ESLint)
  |
  v
T-VP2 (migrate vite.config.ts + lint/check block + bundler parity)
  |
  v
[CP1: Bundler Parity]
  |
  v
T-VP3 (side-by-side eslint . vs vp lint + fix/align rules)
  |
  v
T-VP4 (update scripts, remove ESLint config & deps, dev/preview smoke check)
  |
  v
[CP2: Clean Toolchain Gate]
  |
  +--> T-VP5 (sync AGENTS.md, CODEBASE.md, docs/frontend.md, docs/quality.md, docs/competition.md)
  |
  +--> T-VP6 (sync README.md, frontend/README.md)
         |
         v
       [CP3: Pre-Push & Rollback Gate]
```

## Task List

Detailed acceptance criteria, verification commands, dependencies, file lists, and scopes live in [tasks/vite-plus-todo.md](vite-plus-todo.md).

- **Phase 1: Foundation & Manifest** (`T-VP0`, `T-VP1`, `T-VP2`) -> **CP1: Bundler Parity**
- **Phase 2: Lint Parity & Cleanup** (`T-VP3`, `T-VP4`) -> **CP2: Clean Toolchain Gate**
- **Phase 3: Docs & License Attribution** (`T-VP5`, `T-VP6`) -> **CP3: Pre-Push & Rollback Gate**

## Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Rule parity drift between `eslint-plugin-react-hooks@^7.1.1` and Oxlint `react` plugin | Med | Run `bunx eslint .` and `bunx vp lint` side-by-side in `T-VP3` before deleting ESLint |
| `tsrs@7.1.0-rc.5` RC stability / `baseUrl` incompatibility | Med | Keep `typeAware`/`typeCheck` disabled and run `tsc -b` (`typescript@6.0.3`) in `build` |
| Formatting churn on `src/components/ui/**` (shadcn style) | High | Set `check: { fmt: false }` (lint-only) |
| Hosting/CI install missing `vp` or platform optional binary | Med | `vp` lives locally in `frontend/node_modules/.bin/vp`; document `bun install --frozen-lockfile` |
| Tech League 2026 attribution completeness | High | Record `vite-plus`, `@voidzero-dev/vite-plus-core`, `oxlint`, `oxfmt`, `vitest`, `tsrs` licenses in `docs/competition.md` verified from `node_modules` |

## Rollback Plan

All commits stay isolated on branch `Marvellbrazil/feat-vite-plus` (base `fc02474`) with zero changes to `backend/`, database migrations, or `tasks/plan.md`. If any gate fails or an unexpected issue appears, `git revert` on the migration commits (or resetting the branch to `fc02474`) restores Vite `8.4.4` + ESLint `10.17.0` cleanly.
