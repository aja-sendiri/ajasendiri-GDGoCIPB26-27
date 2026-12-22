# Task Checklist: Frontend Migration to Vite+ (`vite-plus@1.11.1`)

Companion plan: [tasks/vite-plus-plan.md](vite-plus-plan.md). Does not replace [tasks/plan.md](plan.md) or [tasks/todo.md](todo.md).

## Phase 1: Foundation & Manifest

### [x] T-VP0: Record migration plan and task checklist
- **Description:** Write `tasks/vite-plus-plan.md` and `tasks/vite-plus-todo.md` with the 4 locked owner decisions, dependency graph, risks, rollback plan, and checkpoints.
- **Acceptance criteria:**
  1. Separate files created without touching `tasks/plan.md` or `tasks/todo.md`.
  2. All 4 locked decisions and baseline Vite `8.4.4` metrics are documented accurately.
- **Verification:** `git status -s` shows only the two new files in `tasks/`.
- **Dependencies:** None
- **Files likely touched:** `tasks/vite-plus-plan.md`, `tasks/vite-plus-todo.md`
- **Estimated scope:** `S`

### [x] T-VP1: Install `vite-plus@1.11.1` alongside ESLint
- **Description:** Add `"vite-plus": "1.11.1"` and mirror alias `"vite": "npm:@voidzero-dev/vite-plus-core@8.4.4001"` to `frontend/package.json` `devDependencies`, plus `"overrides"` for `vite` and `vitest` (concrete versions, no `catalog:`). Keep ESLint dependencies for side-by-side comparison.
- **Acceptance criteria:**
  1. `bun install` and `bun install --frozen-lockfile` succeed cleanly with zero fatal peer conflicts.
  2. `bunx vp --version` outputs `1.11.1`.
  3. Existing ESLint packages remain installed for `T-VP3`.
- **Verification:** `cd frontend && bun install --frozen-lockfile && bunx vp --version`
- **Dependencies:** `T-VP0`
- **Files likely touched:** `frontend/package.json`, `frontend/bun.lock`
- **Estimated scope:** `S`

### [x] T-VP2: Migrate `frontend/vite.config.ts` and verify bundler parity
- **Description:** Switch `defineConfig` and `type Plugin` imports to `'vite-plus'`, keep `react()`, `tailwindcss()`, `artha-sync-features`, and `@` alias, and add `lint` + `check: { fmt: false }` config matching `eslint.config.js` without enabling `tsrs` `typeAware`/`typeCheck`.
- **Acceptance criteria:**
  1. `tsc -b` and `vp build` succeed with zero errors.
  2. `dist/` asset list and sizes match Vite `8.4.4` baseline closely.
  3. Empirical check confirms whether `frontend/tsconfig.json` `baseUrl` affects `vp lint`/`vp check`.
- **Verification:** `cd frontend && bun run features:sync && bunx tsc -b && bunx vp build`
- **Dependencies:** `T-VP1`
- **Files likely touched:** `frontend/vite.config.ts`
- **Estimated scope:** `S`

### [x] Checkpoint 1: Bundler Parity
- [x] `bunx tsc -b && bunx vp build` passes.
- [x] Baseline vs Vite+ `dist/` sizes and build time recorded.
- [x] `frontend/tests/` passes with `bun test`.

## Phase 2: Lint Parity & Cleanup

### [x] T-VP3: Compare `eslint .` vs `vp lint` side-by-side
- **Description:** Run `bunx eslint .` and `bunx vp lint` (plus `bunx vp check`) side-by-side, document any differences, resolve valid lint findings minimally or align rule configuration in `vite.config.ts` without altering UI behavior.
- **Acceptance criteria:**
  1. `bunx vp lint` and `bunx vp check` exit with 0 errors and skip formatting (`fmt: false`).
  2. React hooks and `react/only-export-components` rules are active with `src/components/ui/**/*.{ts,tsx}` override preserved.
  3. Any rule adjustment or code fix is documented truthfully.
- **Verification:** `cd frontend && bunx eslint . && bunx vp lint && bunx vp check`
- **Dependencies:** `T-VP2`
- **Files likely touched:** `frontend/vite.config.ts` (and minimal `frontend/src/**` fixes only if valid issues found)
- **Estimated scope:** `S`

### [x] T-VP4: Update scripts, remove ESLint, and run runtime smoke checks
- **Description:** Switch `frontend/package.json` scripts to `vp dev`, `vp build`, `vp preview`, `vp check` (or `vp lint` if needed), and add `"test": "bun test"`. Delete `frontend/eslint.config.js` and unused ESLint devDependencies, update `bun.lock`, run full verification plus live `vp dev` and `vp preview` HTTP smoke checks and read-only `backend/scripts/check-file-size.ts`.
- **Acceptance criteria:**
  1. Zero ESLint packages remain in `frontend/package.json` or `frontend/bun.lock`.
  2. `bun install --frozen-lockfile && bun run lint && bun run build && bun test` passes cleanly.
  3. `vp dev` (`:5181`) and `vp preview` (`:5182`) serve HTTP 200 `/` and assets, then shut down cleanly without corrupting `navigation.ts` or `routes/index.tsx`.
  4. `bun backend/scripts/check-file-size.ts` passes with exit code 0.
- **Verification:** `cd frontend && bun install --frozen-lockfile && bun run lint && bun run build && bun test`
- **Dependencies:** `T-VP3`
- **Files likely touched:** `frontend/package.json`, `frontend/bun.lock`, `frontend/eslint.config.js` (deleted)
- **Estimated scope:** `M`

### [x] Checkpoint 2: Clean Toolchain Gate
- [x] `bun install --frozen-lockfile && bun run lint && bun run build && bun test` green.
- [x] `vp dev` and `vp preview` HTTP smoke checks green and ports closed.
- [x] Zero conflicts with `origin/feat/files` and zero edits to `backend/` or `tasks/plan.md`.

## Phase 3: Docs & License Attribution

### [x] T-VP5: Sync technical docs and competition attribution
- **Description:** Update `vite`/`eslint`/`lint`/`test` references in `AGENTS.md`, `CODEBASE.md`, `docs/frontend.md`, `docs/quality.md`, and `docs/competition.md` using verified licenses from `frontend/node_modules/*/package.json`.
- **Acceptance criteria:**
  1. All references match live `frontend/package.json` scripts and config (`vite.config.ts`).
  2. `docs/competition.md` records `vite-plus`, `@voidzero-dev/vite-plus-core`, `oxlint`, `oxfmt`, `vitest`, `tsrs` with verified licenses.
  3. Zero broken relative markdown links and zero em dashes added.
- **Verification:** Link audit and `rg` check across updated docs.
- **Dependencies:** `CP2`
- **Files likely touched:** `AGENTS.md`, `CODEBASE.md`, `docs/frontend.md`, `docs/quality.md`, `docs/competition.md`
- **Estimated scope:** `M`

### [x] T-VP6: Sync `README.md` and `frontend/README.md`
- **Description:** Update tech stack, scripts, and verification commands in root `README.md` (Bahasa Indonesia with foreign technical terms in italic) and `frontend/README.md` (English).
- **Acceptance criteria:**
  1. Commands match `frontend/package.json` (`bun run lint`, `bun run build`, `bun run test`, `bun run dev`, `bun run preview`).
  2. Language policy matches `AGENTS.md` and zero em dashes added.
- **Verification:** Manual review and `git diff`.
- **Dependencies:** `CP2`
- **Files likely touched:** `README.md`, `frontend/README.md`
- **Estimated scope:** `S`

### [x] Checkpoint 3: Pre-Push & Rollback Gate
- [x] All atomic Conventional Commits clean on local branch (not pushed).
- [x] Final `git status -s` clean and `origin/feat/files` overlap verified as zero.
- [x] Ready for QA, Security Checker, and PR Reviewer gates.
