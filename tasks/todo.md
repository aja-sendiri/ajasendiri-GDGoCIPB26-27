# Task Checklist: Chat AI & Durable Agentic Backend (`#13`)

Companion plan: [tasks/plan.md](plan.md). Research: [docs/research/chat-ai-agentic-architecture.md](../docs/research/chat-ai-agentic-architecture.md), [docs/research/agent-stack-best-practices.md](../docs/research/agent-stack-best-practices.md).

Rules: Backend-first (`frontend/src/` untouched), max ~5 files per task, scopes strictly `XS`/`S`/`M`, atomic Conventional Commits, zero em dashes, zero explanatory comments in source code.

---

## Phase 1: Security Prerequisites, Health & AI Provider Adapter

### T1: Enforce `requireAuth` and explicit `user_id` scoping on `/api/approvals`
- **Description:** Replace `resolveOptionalUserId(c)` with `requireAuth` on `/api/approvals`, remove the `findDefaultUserId()` fallback from `createApproval`, and require non-null `userId: string` across `ApprovalsRepository` queries so `getSupabaseAdmin()` cannot read or mutate rows across tenants.
- **Acceptance criteria:**
  1. All 5 `/api/approvals` routes reject missing/malformed Bearer tokens with `401` JSON envelope.
  2. `ApprovalsRepository` methods accept `userId: string` (not `string | null`) and always apply `.eq('user_id', userId)`.
  3. `approvals.test.ts` covers `401` rejection, ownership isolation, and existing approve/reject/delete invariants.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** None
- **Files likely touched:** `backend/src/modules/approvals/approvals.route.ts`, `backend/src/modules/approvals/approvals.controller.ts`, `backend/src/modules/approvals/approvals.dto.ts`, `backend/src/modules/approvals/approvals.service.ts`, `backend/tests/modules/approvals.test.ts`
- **Estimated scope:** `S`

### T2: Add `GET /api/health` readiness endpoint
- **Description:** Add a minimal `health` module exposing `GET /api/health` returning server liveness, uptime, and boolean readiness flags (`supabaseConfigured`, `aiConfigured`) without exposing secret values or internal URLs, enabling VPS/Docker healthchecks.
- **Acceptance criteria:**
  1. `GET /api/health` returns `200` with `{ success: true, message, data }` envelope via `helpers/response.ts`.
  2. Response contains no secret strings, API keys, or stack traces.
  3. Unit test asserts envelope structure and secret-free output.
- **Verification:** `cd backend && bun run routes:sync && bun run test && bun run typecheck && bun run build`
- **Dependencies:** None
- **Files likely touched:** `backend/src/modules/health/health.route.ts`, `backend/src/modules/health/health.controller.ts`, `backend/src/routes/index.ts`, `backend/tests/modules/health.test.ts`
- **Estimated scope:** `XS`

### T3: Add AI/worker env config and provider-agnostic `backend/src/lib/ai.ts`
- **Description:** Extend `env.ts` and `.env.example` with `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_MAX_STEPS`, and worker poll/lease settings. Install `@ai-sdk/openai-compatible` (and `@ai-sdk/google` for optional Gemini native PDF / strict schema), build `backend/src/lib/ai.ts` factory plus Zod validation with bounded retry/repair helper, and log new dependencies in `docs/competition.md`.
- **Acceptance criteria:**
  1. `getLanguageModel()` supports `'openai-compatible'`, `'google'`, and `'groq'` from env without hardcoding provider keys.
  2. `extractWithRepair()` validates LLM output with Zod and performs at most 1 repair attempt before throwing `AppException`.
  3. Unit tests verify env parsing, provider selection errors, and repair fallback using mock/fake model responses (no live API calls required).
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** None
- **Files likely touched:** `backend/package.json`, `backend/.env.example`, `backend/src/config/env.ts`, `backend/src/lib/ai.ts`, `backend/tests/lib/ai.test.ts` (plus attribution update in `docs/competition.md`)
- **Estimated scope:** `M`

### Checkpoint 1: Foundation
- Confirm `T1`, `T2`, `T3` pass `bun run test && bun run typecheck && bun run build`.
- Confirm `/api/approvals` refuses unauthenticated requests (`401`) and `docs/competition.md` reflects any added AI SDK packages.

---

## Phase 2: Database Schema & Durable Postgres Queue

### T4: Add migration for `conversations`, `chat_messages`, `agent_runs`, `agent_run_events`, `tool_calls`
- **Description:** Create a timestamped migration (`-- @up` / `-- @down`) defining the 5 core Chat AI / agent observability tables with `user_id` ownership, sequence numbers on `agent_run_events` (for `Last-Event-ID` replay), JSONB `parts`/`metadata`, RLS `(select auth.uid()) = user_id`, `grant ... to service_role`, Realtime publication on `agent_runs` and `agent_run_events`, and lookup indexes.
- **Acceptance criteria:**
  1. Migration includes reversible `-- @down` block and explicit `grant`/`revoke` for both `authenticated` and `service_role`.
  2. `agent_run_events` includes monotonic `seq` per run and `(run_id, seq)` unique index for deterministic SSE replay.
  3. `loadMigrationFiles` test passes and `bun run migrate:status` shows clean syntax (or dry validation when DB unreachable).
- **Verification:** `cd backend && bun run test && bun run migrate:status` (plus SQL inspection for `-- @up`/`-- @down` and `service_role` grants)
- **Dependencies:** CP1
- **Files likely touched:** `backend/src/db/migrations/<timestamp>_create_chat_agent_tables.sql`, `backend/tests/cli/migration-cli.test.ts`
- **Estimated scope:** `M`

### T5: Add migration for `job_queue` outbox and `action_drafts` traceability FKs
- **Description:** Create a timestamped migration adding `public.job_queue` (`id`, `job_type`, `payload`, `idempotency_key` unique, `status`, `attempts`, `max_attempts`, `run_after`, `locked_at`, `locked_until`, `worker_id`, `last_error`, timestamps), partial index for `FOR UPDATE SKIP LOCKED` polling, `service_role`-only access (no `authenticated` table grant), plus nullable traceability FKs on `public.action_drafts` (`session_id` or `conversation_id` referencing `public.conversations(id)`, `message_id`, `agent_run_id`) with `on delete set null`. Keep `document_id` -> `context_file_id`, `risk_level`, `workspace_id`, and `'executing'` alignment in `T19a` after `feat/files` merges; never edit `0001_initial_schema.sql`.
- **Acceptance criteria:**
  1. `job_queue` enforces `UNIQUE (idempotency_key)` and has partial index on `(run_after, created_at) WHERE status IN ('queued', 'retrying')`.
  2. `job_queue` enables RLS with `service_role` grants and revokes direct `authenticated` write access.
  3. `action_drafts` keeps full backward compatibility (new FK columns are nullable, avoiding duplicate session ID columns once `session_id` <-> `conversations.id` is confirmed) and reversible `-- @down`.
- **Verification:** `cd backend && bun run test && bun run migrate:status` (plus SQL inspection)
- **Dependencies:** `T4`
- **Files likely touched:** `backend/src/db/migrations/<timestamp>_create_job_queue_and_draft_links.sql`, `backend/tests/cli/migration-cli.test.ts`
- **Estimated scope:** `M`

### T6: Implement `JobQueue` interface and Postgres `FOR UPDATE SKIP LOCKED` adapter
- **Description:** Define a thin `JobQueue` interface (`enqueueAgentRun`, `enqueueApprovedAction`, `claimNextJob`, `completeJob`, `failJob`, `reclaimExpiredLeases`) and implement a Postgres adapter using short atomic transactions via Bun `SQL` (`DATABASE_URL`, `prepare: false`) so `FOR UPDATE SKIP LOCKED` claiming and transactional outbox inserts execute safely without Redis.
- **Acceptance criteria:**
  1. `enqueue*` methods accept an optional transaction handle so business rows and job rows commit atomically.
  2. Claiming never holds a DB transaction across job execution; expired `locked_until` leases are reclaimed safely.
  3. Duplicate `idempotency_key` inserts resolve idempotently without throwing unhandled errors, and exponential backoff caps retries at `max_attempts`.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T5`
- **Files likely touched:** `backend/src/jobs/job-queue.dto.ts`, `backend/src/jobs/postgres-job-queue.ts`, `backend/src/jobs/job-queue.ts`, `backend/tests/jobs/postgres-job-queue.test.ts`
- **Estimated scope:** `M`

### T7: Implement persistent worker entrypoint and `bun run worker` script
- **Description:** Create `backend/src/jobs/worker.ts` polling `JobQueue` with configurable concurrency, heartbeat lease renewal, stale-lease recovery timer, handler registry (`agent_run`, `execute_approved_action`), structured error logging without secret leakage, and graceful `SIGTERM`/`SIGINT` drain. Add `"worker": "bun src/jobs/worker.ts"` to `backend/package.json`.
- **Acceptance criteria:**
  1. Worker stops claiming new jobs on `SIGTERM`/`SIGINT`, waits for in-flight handler completion, and closes DB pool cleanly.
  2. Failing handlers transition jobs to `retrying` (with backoff) or `dead` when `attempts >= max_attempts`.
  3. Unit test with fake `JobQueue` verifies dispatch, retry transition, dead-letter transition, and graceful shutdown.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T6`
- **Files likely touched:** `backend/src/jobs/worker.ts`, `backend/src/jobs/worker-runner.ts`, `backend/package.json`, `backend/tests/jobs/worker-runner.test.ts`
- **Estimated scope:** `S`

### Checkpoint 2: Durable Queue Core
- Confirm `T4` to `T7` pass `bun run test && bun run typecheck && bun run build`.
- Verify migrations apply and roll back cleanly on a test Postgres instance (when reachable) and concurrent worker claim tests never execute the same job twice.

---

## Phase 3: Agentic Tools, Guardrails & Orchestrator

### T8: Define `FileContextRepository` interface and read-only domain tools
- **Description:** Create the decoupled `FileContextRepository` interface (no dependency on `#15` schema yet) plus validated read-only AI tools (`read_products`, `read_contacts`, `read_approvals_history`) implemented as factories taking server-derived `userId` via closure so the LLM can never supply or override tenant identity.
- **Acceptance criteria:**
  1. Tool input schemas use strict Zod v4 definitions with bounded `limit` (max 25) and contain zero `user_id` parameters.
  2. Every repository query filters `.eq('user_id', userId)` explicitly and truncates oversized text output.
  3. Unit tests verify cross-tenant isolation and empty-result behavior against fake repositories.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T3`, CP2
- **Files likely touched:** `backend/src/modules/chat/tools/file-context.dto.ts`, `backend/src/modules/chat/tools/read-tools.ts`, `backend/src/modules/chat/tools/read-tools.test.ts` (placed under `backend/tests/modules/chat/`)
- **Estimated scope:** `S`

### T9: Implement draft-only `create_action_draft` tool with idempotency
- **Description:** Create the `create_action_draft` AI tool that validates proposed actions with Zod + domain checks (positive amounts, valid `action_type`, ownership check on optional `contact_id`), checks for potential duplicates, computes deterministic `idempotency_key = "${runId}:${toolCallId}"`, and inserts only `pending_review` rows into `public.action_drafts` with traceability FKs.
- **Acceptance criteria:**
  1. Tool has zero side effects on `transactions`, `products`, or `stock_movements`.
  2. Re-running the same `(runId, toolCallId)` returns the existing draft idempotently without creating duplicates.
  3. Invalid entity IDs or negative totals fail deterministically with clear Bahasa Indonesia validation feedback returned to the agent.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T5`, `T8`
- **Files likely touched:** `backend/src/modules/chat/tools/draft-tool.ts`, `backend/src/modules/approvals/approvals.dto.ts`, `backend/src/modules/approvals/approvals.service.ts`, `backend/tests/modules/chat/draft-tool.test.ts`
- **Estimated scope:** `M`

### T10: Implement durable agent run orchestrator and Level 0/1/2 guardrails
- **Description:** Build the `agent_run` job handler executing multi-step reasoning (`instructions` Level 0 system rules, Level 1 user prompt, Level 2 delimited untrusted tool data), `stopWhen: isStepCount(env.aiMaxSteps)` (default `6` to `8`), cancellation polling via `AbortSignal`, Groq 2-pass compatibility (no `tools` + `Output.object` combined), persistence of `agent_runs` / `agent_run_events` / `tool_calls`, and final assistant message persistence in `chat_messages`.
- **Acceptance criteria:**
  1. Every lifecycle transition (`queued` -> `running` -> `completed` / `failed` / `cancelled`) writes monotonic `agent_run_events` rows and records `tool_calls` args, result summary, and latency.
  2. Loop stops deterministically at `isStepCount` cap and honors cancel signal without leaving `agent_runs` stuck in `running`.
  3. Unit tests simulate a multi-step tool loop plus a Level 2 prompt-injection string embedded in tool data and confirm draft-only enforcement and Zod post-validation.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T3`, `T7`, `T8`, `T9`
- **Files likely touched:** `backend/src/modules/chat/agent/prompts.ts`, `backend/src/modules/chat/agent/run-orchestrator.ts`, `backend/src/modules/chat/agent/agent.dto.ts`, `backend/src/jobs/worker.ts`, `backend/tests/modules/chat/run-orchestrator.test.ts`
- **Estimated scope:** `M`

### Checkpoint 3: Durable Agent Core
- Verify `T8` to `T10` pass `bun run test && bun run typecheck && bun run build`.
- Confirm worker can run an end-to-end simulated multi-step agent loop, persist full traces (`agent_runs`, `agent_run_events`, `tool_calls`), and emit `pending_review` drafts idempotently.

---

## Phase 4: Chat API & Replayable Progress Stream

### T11: Build `chat` 6-file module for conversations and `202 Accepted` message enqueue
- **Description:** Scaffold `backend/src/modules/chat/` following the 6-file pattern (`route`, `controller`, `service`, `request`, `dto`, `resource`) with `requireAuth` on all endpoints: `POST /api/chat/conversations`, `GET /api/chat/conversations`, `GET /api/chat/conversations/:id`, and `POST /api/chat/messages` (persists user message + `agent_runs(status='queued')` + `job_queue` row in one DB transaction, returns `202 Accepted` with `{ conversation_id, message_id, run_id, status }`).
- **Acceptance criteria:**
  1. All routes require `requireAuth` and filter ownership strictly by `user.id`.
  2. `POST /api/chat/messages` supports client `idempotency_key` so retries never spawn duplicate runs and returns `202` immediately without waiting for the LLM.
  3. Resource mappers strip internal fields (`user_id`, raw provider secrets/stack traces).
- **Verification:** `cd backend && bun run routes:sync && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T4`, `T5`, `T6`, `T10`
- **Files likely touched:** `backend/src/modules/chat/chat.route.ts`, `backend/src/modules/chat/chat.controller.ts`, `backend/src/modules/chat/chat.service.ts`, `backend/src/modules/chat/chat.request.ts`, `backend/src/modules/chat/chat.resource.ts` (plus `chat.dto.ts` and synced `src/routes/index.ts`)
- **Estimated scope:** `M`

### T12: Add run status, cancellation, and replayable SSE events endpoint
- **Description:** Add `GET /api/chat/runs/:runId`, `POST /api/chat/runs/:runId/cancel`, and `GET /api/chat/runs/:runId/events` using Hono `streamSSE` with `Last-Event-ID` (and optional `?afterSeq=` query param) replay from `agent_run_events`, periodic `keepAliveMs` comments, `x-accel-buffering: no`, and graceful stream termination on terminal run status.
- **Acceptance criteria:**
  1. Reconnecting with `Last-Event-ID` replays only missed events with `seq > lastSeq` in order and closes cleanly on terminal status.
  2. `POST /api/chat/runs/:runId/cancel` performs an atomic conditional update on `queued | running` runs (`409` if already terminal, `404` if missing or owned by another user).
  3. SSE headers match Hono + proxy best practices (`text/event-stream`, `no-cache`, `x-accel-buffering: no`).
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T11`
- **Files likely touched:** `backend/src/modules/chat/chat.route.ts`, `backend/src/modules/chat/chat.controller.ts`, `backend/src/modules/chat/chat.service.ts`, `backend/src/modules/chat/chat.sse.ts`
- **Estimated scope:** `M`

### T13: Add comprehensive `chat` module tests (auth, tenant isolation, 202, SSE replay, cancel)
- **Description:** Add unit and route-level tests covering `401` unauthenticated access, cross-tenant `404` isolation, `202 Accepted` idempotent enqueue, `Last-Event-ID` replay ordering, cancel state guard (`409`), and validation errors (malformed UUID/body).
- **Acceptance criteria:**
  1. Tests execute purely against in-memory fake repositories and fake `JobQueue` (no live Supabase/LLM required).
  2. Cross-tenant reads/cancels/event streams return `404` without leaking existence.
  3. All assertions pass cleanly under `bun test`.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T12`
- **Files likely touched:** `backend/tests/modules/chat/chat.test.ts`
- **Estimated scope:** `S`

### Checkpoint 4: End-to-End Chat Backend
- Smoke-test tab-close durability locally: `POST /api/chat/messages` -> disconnect client -> worker completes run -> reconnect `GET /api/chat/runs/:runId/events` with `Last-Event-ID` -> confirm persisted messages, events, tool calls, and `pending_review` drafts appear in `/api/approvals`.

---

## Phase 5: Post-Approval Executor Worker (HITL Completion)

### T14: Enqueue post-approval execution atomically in `decideApproval`
- **Description:** Update `decideApproval` so approving a `pending_review` draft transitions status to `approved`, writes `audit_logs`, and inserts an `execute_approved_action` job (`idempotency_key = "exec:" + draft.id`) through the transactional outbox when `decision === 'approve'`. The worker transitions `approved` -> `executing` -> `executed` / `failed` in `T15`. Rejections do not enqueue execution jobs.
- **Acceptance criteria:**
  1. Approving twice or concurrently returns `409` on the second call and produces exactly one job row.
  2. Rejecting transitions to `rejected` and enqueues zero jobs.
  3. Existing `approvals.test.ts` contracts remain intact with updated fake queue injection.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T1`, `T6`, `T7`
- **Files likely touched:** `backend/src/modules/approvals/approvals.service.ts`, `backend/src/modules/approvals/approvals.dto.ts`, `backend/tests/modules/approvals.test.ts`
- **Estimated scope:** `M`

### T15: Implement idempotent executor for `record_purchase`, `record_sale`, and `stock_adjustment`
- **Description:** Build the DB-transactional executor handler for financial and inventory mutation drafts. Claim `approved` drafts conditionally with `'approved' -> 'executing'` (note: requires the `'executing'` check-constraint update from `T19a`, or coordinating the status migration before running against live Postgres), upsert `transactions` (`action_draft_id` unique), apply `products.stock_qty` deltas, insert `stock_movements`, transition `action_drafts.status` from `'executing'` to `'executed'` (with `executed_at`) or `'failed'`, and emit `audit_logs` + in-app `notifications`.
- **Acceptance criteria:**
  1. Atomic claim `'approved' -> 'executing'` prevents concurrent double-execution, and re-running after `'executed'` is a safe no-op (no duplicate `transactions` or `stock_movements`).
  2. Invalid or missing product references transition `'executing' -> 'failed'` with clear Bahasa Indonesia error metadata and write a failure notification.
  3. All queries filter explicitly by `draft.user_id`.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T14`
- **Files likely touched:** `backend/src/jobs/handlers/execute-approval.ts`, `backend/src/jobs/handlers/execute-approval.dto.ts`, `backend/src/jobs/worker.ts`, `backend/tests/jobs/execute-approval.test.ts`
- **Estimated scope:** `M`

### T16: Implement handlers for `purchase_order_draft`, `invoice_draft`, and `followup_message`
- **Description:** Complete executor coverage for the remaining 3 `action_type` values by persisting corresponding draft `transactions` (`status='draft'`) or notification/outbox payload records, transitioning `'executing' -> 'executed'` / `'failed'`, writing `audit_logs` and `notifications`, plus comprehensive retry/dead-letter tests.
- **Acceptance criteria:**
  1. All 6 `action_type` enum values execute deterministically without unhandled switch branches.
  2. Follow-up message drafts never send external messages silently without an explicitly configured channel.
  3. Unit tests cover each action type, retry exhaustion, and notification creation.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T15`
- **Files likely touched:** `backend/src/jobs/handlers/execute-approval.ts`, `backend/src/jobs/handlers/execute-draft-actions.ts`, `backend/tests/jobs/execute-approval.test.ts`
- **Estimated scope:** `S`

### Checkpoint 5: End-to-End HITL Execution
- Run full loop: `POST /api/chat/messages` -> worker creates `action_drafts (pending_review)` -> `PATCH /api/approvals/:id/decision` (`approve`) -> worker transitions `'approved' -> 'executing' -> 'executed'`, inserts `transactions`/`stock_movements` (once under forced retry), `audit_logs`, and `notifications`.

---

## Phase 6: Pre-Freeze Hardening, Docs & Live Demo Evals

### T17: Add rate limits, token/output guards, and reconcile repo documentation drift
- **Description:** Enforce configurable per-user daily run quota and short burst rate limit on `POST /api/chat/messages` (using Postgres `agent_runs` counts so no Redis is needed), ensure Bahasa Indonesia copy for user-facing errors/notifications, and update `CODEBASE.md` and `docs/backend.md` to match live routes (`auth`, `health`, `approvals`, `chat`, worker).
- **Acceptance criteria:**
  1. Exceeding per-user limit returns `429` JSON envelope with Bahasa Indonesia message.
  2. `CODEBASE.md` and `docs/backend.md` accurately list active routes, env vars, and worker command with zero broken links.
  3. Backend and frontend lint/build checks pass cleanly.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build && cd ../frontend && bun run lint && bun run build`
- **Dependencies:** CP4, CP5
- **Files likely touched:** `backend/src/modules/chat/chat.service.ts`, `backend/src/config/env.ts`, `CODEBASE.md`, `docs/backend.md`, `backend/tests/modules/chat/chat.test.ts`
- **Estimated scope:** `S`

### T18: Run synthetic SMB eval scenarios and update `docs/competition.md`
- **Description:** Add synthetic Indonesian SMB evaluation fixtures covering all 4 Tech League 2026 agentic criteria (multi-step reasoning, tool calling, draft-only HITL, indirect prompt-injection resistance) and run provider sanity checks (9Router / Ollama Cloud / Gemini Paid or synthetic-only Free Tier). Update AI usage and library attribution logs in `docs/competition.md`.
- **Acceptance criteria:**
  1. Automated eval/test fixture suite asserts zero real PII and zero unauthorized mutation tool execution under injection prompts.
  2. `docs/competition.md` attribution table lists all installed AI SDK packages and declared AI assistance.
  3. Documented smoke results clearly distinguish unit/mock passes from live provider checks.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T17`
- **Files likely touched:** `backend/tests/modules/chat/agent-evals.test.ts`, `docs/competition.md`
- **Estimated scope:** `S`

### Checkpoint 6: Pre-Freeze Gate (`2027-01-06 23:59 WIB`)
- Full backend and frontend verification green, zero committed secrets, synthetic-only demo data confirmed, live API + worker deployment verified active through `2027-01-19 23:59 WIB`.

---

## Phase 7: `#15 Files` Integration [WAITING ON PR `feat/files`]

Agreement with Ozakae/Dico (2026-12-22): canonical file table and private bucket are **`public.context_files` + `context-files`** (`origin/feat/files` @ `ff8f973`, awaiting PR merge into `main`, no force push). Ozakae will delete the unused `receipts` bucket in the Supabase dashboard. Never edit `0001_initial_schema.sql`; apply all schema changes through new timestamped migrations after the `feat/files` PR merges.

### T19a: `[WAITING ON PR feat/files]` Add migration aligning `action_drafts` and `chat_message_files` to `public.context_files`
- **Description:** After `feat/files` merges to `main`, create a new timestamped migration (`-- @up` / `-- @down`) that replaces `action_drafts.document_id` with `context_file_id` (`uuid references public.context_files(id) on delete set null`), adds nullable/safe-default `risk_level`, `workspace_id`, and `session_id` (mapped/reused directly as FK to `public.conversations(id)` so there are no duplicate session columns), extends status check to include `'executing'` (`pending_review | approved | executing | rejected | executed | failed`), adds `chat_message_files` join table referencing `public.context_files(id)` with RLS + `service_role` grants, and applies the atomic `confidence_score` vs. `ai_confidence` decision once confirmed.
- **Acceptance criteria:**
  1. `action_drafts` references `public.context_files(id)` via `context_file_id`, allows `'executing'` status, and keeps existing `POST /api/approvals` payloads valid via nullable/safe defaults.
  2. `session_id` maps directly to `public.conversations(id)` without creating a duplicate session concept.
  3. Reversible `-- @down` block, RLS, and `service_role` grants pass `migrate:status` and migration CLI tests.
- **Verification:** `cd backend && bun run test && bun run migrate:status`
- **Dependencies:** PR `feat/files` merged to `main`, `T4`, owner confirmation on `confidence_score` vs. `ai_confidence` and `session_id` <-> `conversations.id`
- **Files likely touched:** `backend/src/db/migrations/<timestamp>_align_action_drafts_and_context_files.sql`, `backend/tests/cli/migration-cli.test.ts`, `docs/database.md`
- **Estimated scope:** `M`

### T19b: `[WAITING ON PR feat/files]` Update backend `approvals` enum for `'executing'` (and optional `ai_confidence` rename)
- **Description:** Update backend `approvals` DTO, Zod request/row schemas, resource mapper, and unit tests to support `'executing'` status (`pending_review | approved | executing | rejected | executed | failed`), plus atomic rename of `confidence_score` -> `ai_confidence` ONLY if confirmed in Open Question #2.
- **Acceptance criteria:**
  1. `GET /api/approvals?status=executing` and row validation accept `'executing'` cleanly without `500` errors.
  2. `approvals.test.ts` covers `'executing'` transition serialization and preserves `409` guards on non-pending decisions.
  3. If `confidence_score` is renamed, zero leftover `confidence_score` references remain in backend `approvals`.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T19a`
- **Files likely touched:** `backend/src/modules/approvals/approvals.dto.ts`, `backend/src/modules/approvals/approvals.request.ts`, `backend/src/modules/approvals/approvals.resource.ts`, `backend/tests/modules/approvals.test.ts`
- **Estimated scope:** `S`

### T19c: `[WAITING ON PR feat/files]` Update frontend `approvals` enum, badge, and counts for `'executing'` (and optional `ai_confidence` rename)
- **Description:** Update frontend `approvals` Zod schema, card status badge map, list tab labels/badges (Bahasa Indonesia copy, e.g. *Sedang dijalankan*), and `useApprovals` status counters/filter logic to handle `'executing'` explicitly (and rename `confidence_score` -> `ai_confidence` atomically with `T19b` ONLY if confirmed).
- **Acceptance criteria:**
  1. `approvalStatusSchema` accepts `'executing'` and `approval-card.tsx` renders an accessible Bahasa Indonesia status badge.
  2. `useApprovals.ts` and `approval-list.tsx` count/filter `'executing'` drafts cleanly without dropping items from tabs.
  3. `cd frontend && bun run lint && bun run build` passes with zero TypeScript or ESLint errors.
- **Verification:** `cd frontend && bun run lint && bun run build`
- **Dependencies:** `T19a` (coordinate atomic merge with `T19b` if renaming `confidence_score`)
- **Files likely touched:** `frontend/src/features/approvals/types/schema.ts`, `frontend/src/features/approvals/components/approval-card.tsx`, `frontend/src/features/approvals/components/approval-list.tsx`, `frontend/src/features/approvals/hooks/useApprovals.ts`
- **Estimated scope:** `S`

### T20: `[WAITING ON PR feat/files]` Harden `contexts.parser.ts` and lock `/api/contexts` to `requireAuth`
- **Description:** Harden `contexts.parser.ts` per [agent-stack-best-practices.md](../docs/research/agent-stack-best-practices.md): ZIP entry/ratio pre-scan + actual inflated byte cap, `unpdf` `pages`/`maxImageSize`/worker timeout with `loadingTask.destroy()`, quoted CSV parsing, and lock `contexts.controller.ts`/`contexts.route.ts` to `requireAuth` without `findDefaultUserId()`.
- **Acceptance criteria:**
  1. `/api/contexts` rejects unauthenticated requests with `401` and scopes every query by `user.id`.
  2. Oversized ZIP bombs, excessive PDF pages, and malformed CSV quotes fail safely without crashing or hanging the server.
  3. Unit tests cover hostile ZIP/CSV/auth cases.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** PR `feat/files` merged to `main`, `T19a`
- **Files likely touched:** `backend/src/modules/contexts/contexts.controller.ts`, `backend/src/modules/contexts/contexts.route.ts`, `backend/src/modules/contexts/contexts.parser.ts`, `backend/src/modules/contexts/contexts.service.ts`, `backend/tests/modules/contexts.test.ts`
- **Estimated scope:** `M`

### T21: `[WAITING ON PR feat/files]` Implement Supabase `FileContextRepository` and `read_file_context` tool
- **Description:** Provide the concrete Supabase adapter for `FileContextRepository` (created in `T8`) querying `public.context_files`, register `read_file_context` in the agent orchestrator with strict Level 2 untrusted-data framing and text truncation, and test cross-tenant rejection.
- **Acceptance criteria:**
  1. `read_file_context` queries `public.context_files` with explicit `user_id` ownership filtering and truncates extracted content within configured token/char budget.
  2. Output is clearly delimited as untrusted Level 2 data in tool responses.
  3. Unit tests confirm injection text inside extracted files cannot bypass `pending_review` draft-only controls.
- **Verification:** `cd backend && bun run test && bun run typecheck && bun run build`
- **Dependencies:** `T8`, `T10`, `T19a`, `T20`
- **Files likely touched:** `backend/src/modules/chat/tools/file-context.supabase.ts`, `backend/src/modules/chat/tools/read-tools.ts`, `backend/src/modules/chat/agent/run-orchestrator.ts`, `backend/tests/modules/chat/file-context.test.ts`
- **Estimated scope:** `S`
