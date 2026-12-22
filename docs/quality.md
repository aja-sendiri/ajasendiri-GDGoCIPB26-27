# Quality, Standardization & Release Readiness

Portable engineering standards for all contributors and AI coding agents working on **Artha**.

## 1. Resolving Inconsistencies (Source of Truth Precedence)

When two files solve the same concern differently, resolve the canonical pattern using this order (highest wins):

1. **Repository docs:** `AGENTS.md`, `CODEBASE.md`, and `docs/*.md`.
2. **Enforced tooling configs:** `tsconfig*.json`, `vite.config.ts` (`lint` / `check` blocks), `package.json` scripts.
3. **Dominant code pattern:** Only when ranks 1 and 2 are silent.
4. **Explicit user decision:** Confirms the winner when rank 3 is ambiguous or mid-migration.
5. **General language/framework best practices:** Fallback when nothing above applies.

Report violations of ranks 1 and 2 and fix them in a scoped change rather than normalizing docs down to legacy code. Never blindly overwrite an in-progress migration or feature branch pattern without checking first.

## 2. Verifying Library & Framework APIs

Before writing code against installed libraries or external SDKs:

- Read installed TypeScript declarations/source under `node_modules/` and check current official documentation for the exact version in `package.json`.
- For AI, streaming, queue, and document-parsing dependencies, consult [docs/research/agent-stack-best-practices.md](research/agent-stack-best-practices.md) first and flag anything untested on the current Bun runtime.
- Avoid relying on memory for rapidly changing APIs (`ai` v7, `@ai-sdk/groq`, `@ai-sdk/react`, `hono` v5, `react-router` v8, `tailwindcss` v4, `zod` v4, `bullmq` v6).

## 3. Verification Matrix & CI Status

There is currently **no `.github/workflows/` CI pipeline** on `main`; all checks run locally and must pass before concluding code changes:

| Scope | Required Checks |
| :--- | :--- |
| Backend code or CLI | `cd backend && bun run test && bun run typecheck && bun run build` (`typecheck` and `build` include `check:file-size`) |
| Frontend code | `cd frontend && bun run test && bun run lint && bun run build` (plus `cd backend && bun run check:file-size` for source-size limits) |
| Database migrations | Check SQL `-- @up` / `-- @down`, `grant ... to service_role`, RLS, and `bun run migrate:status` when DB is reachable |
| Docs-only changes | Verify all relative links resolve, claims match live files, and no secrets or fabricated facts appear |

Note: `frontend/` runs lint-only `vp check` (`check.fmt: false` in `frontend/vite.config.ts`), `tsc -b` in `build`, and `bun test` via `bun run test`; inspect UI changes manually across light/dark modes and mobile/desktop viewports when modifying screens.

## 4. Pre-Launch Readiness Checklist

Use this compact checklist before shipping a feature or declaring a release ready. Record **concrete evidence** (`file:line`, test output, URL/environment/date) for every claim; mark missing checks as `UNKNOWN` rather than assuming `PASS`.

### Security & Authorization
- Zero committed secrets (`.env`, private keys, `service_role` keys, `DATABASE_URL`). Never print secret values in logs or reports.
- Every backend query through `getSupabaseAdmin()` filters ownership (`user_id`) explicitly; do not mark auth safe solely because RLS is enabled.
- Every external input (body, query, params, headers, redirect paths, uploaded files) is validated against schemas or allowlists.
- Response mappers (`*.resource.ts`) omit internal and sensitive fields.
- Session handling, token validation, and rate limits match the risk of the endpoint (strict auth required before exposing real user data).
- Untrusted file parsing enforces size, decompression, page, timeout, and memory limits.
- AI tool execution separates draft creation from privileged side effects and validates tool inputs server-side.

### Reliability & Data Integrity
- State transitions use conditional updates (atomic `WHERE status = ...`) and idempotency keys where retries or double-clicks can occur.
- Migrations include reversible `-- @down` blocks and `service_role` grants.
- Expected domain errors throw `AppException` with accurate HTTP status codes; no silent empty catch blocks that hide failures.

### Accessibility, UX & Copy
- WCAG AA contrast verified in both light and dark modes using semantic tokens in `frontend/src/global.css`.
- Keyboard navigation works end to end with visible `focus-visible` outlines.
- Interactive controls have `cursor-pointer` (enabled) or `cursor-not-allowed` (disabled), and at least 44px touch targets on mobile.
- Forms and controls expose semantic labels and ARIA states (`<label htmlFor>`, `aria-label`, `aria-pressed`, `role="status"`, `role="alert"`).
- UI copy uses clear **Bahasa Indonesia** with foreign technical terms in *italic* (per [AGENTS.md](../AGENTS.md) and [docs/competition.md](competition.md)), without em dashes (`—`), filler claims, or fabricated metrics.

### Competition Readiness ([docs/competition.md](competition.md))
- AI assistance, open-source libraries, UI templates, and external assets are recorded in [docs/competition.md](competition.md) and copied to the Originality Statement, Proposal, and Pitch Deck (**P0** disqualification risk if omitted).
- All personal data in seeds, demo accounts, screenshots, video demos, and pitch decks is synthetic/fictional (**P0** if real PII appears without written consent).
- Root `README.md` covers all 9 required sections, and live deployment stays reachable (without auth blockers or with documented synthetic demo credentials) through `2027-01-19 23:59 WIB`.
- No feature/architecture/code changes occur after the code freeze (`2027-01-06 23:59 WIB`); only allowed maintenance is performed.

### Performance & Operations
- No unnecessary client request waterfalls; heavy components/routes load lazily when bundle size matters.
- List views and forms avoid avoidable re-renders and clean up listeners/in-flight requests.
- Distinguish local config/unit-test passes from live deployed verification; report unverified runtime surfaces explicitly.

### Priority Triage
- **P0 (Block release immediately):** Exposed secret, unauthorized cross-user access, privilege escalation, or destructive data corruption.
- **P1 (Block affected scope):** Material security, privacy, accessibility, or core-flow defect.
- **P2:** Measured performance, SEO, or non-blocking UX/consistency debt.
- **Advisory:** Optional tooling, style preferences, or future polish.
