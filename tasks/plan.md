# Plan: Chat AI & Durable Agentic Backend (`#13`)

## Overview

Build the backend-first **Chat AI** module for **Artha** (`aja-sendiri/artha#13`), elevating Artha from a HITL approval foundation (`action_drafts` + `/api/approvals`) into a durable, auditable **agentic workflow copilot** that satisfies all four **Tech League 2026** agentic criteria ([docs/competition.md](../docs/competition.md)):

1. **Beyond text generation:** End-to-end operational runs that inspect inventory/contacts/approvals and emit actionable proposals.
2. **Tool calling / action execution:** Validated read tools, draft-only proposal tools, and post-approval DB execution jobs.
3. **Reasoning & task decomposition:** Multi-step `ToolLoopAgent` / `streamText` planning bounded by `stopWhen: isStepCount(6..8)`.
4. **Human-in-the-loop (HITL):** Zero silent financial side effects; every mutating action pauses at `pending_review` in `public.action_drafts` and executes only after explicit human approval.

**Constraints & Timeline:**
- **Backend-first scope:** Do not modify `frontend/src/` until Chat AI UI mockups are finalized.
- **Competition weights:** *Preliminary* assigns 25% to AI agent implementation & human collaboration; *Final* assigns 30% to live demo & AI execution.
- **Code freeze:** `2027-01-06 23:59 WIB` (feature changes stop; maintenance only). Live deployment must stay reachable through `2027-01-19 23:59 WIB`.
- **Research basis:** [docs/research/chat-ai-agentic-architecture.md](../docs/research/chat-ai-agentic-architecture.md) and [docs/research/agent-stack-best-practices.md](../docs/research/agent-stack-best-practices.md).

---

## Architecture Decisions (Locked)

1. **Provider-Agnostic LLM Adapter (`backend/src/lib/ai.ts`)**
   - Configured through env vars: `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`.
   - Supports `@ai-sdk/openai-compatible` (for **9Router** or **Ollama Cloud**) and optional **`@ai-sdk/google` (Gemini)** for native PDF input and strict structured output.
   - Applies strict server-side Zod validation plus a bounded retry/repair step because Ollama Cloud and some 9Router upstream models do not guarantee strict `json_schema`.
   - Keeps Groq 2-pass compatibility (never combine function `tools` and `Output.object` in one Groq call).

2. **Durable Background Execution (No Redis Before Freeze)**
   - `POST /api/chat/messages` persists the user message, `agent_runs (status='queued')`, and a `job_queue` row in one Postgres transaction, then immediately returns `202 Accepted` with `runId`. Closing the browser tab never kills an in-flight run.
   - A persistent **Postgres Worker** (`FOR UPDATE SKIP LOCKED`, partial index, visibility lease `locked_until`, attempts/backoff, stale-lease recovery, graceful `SIGTERM`/`SIGINT` shutdown) runs behind a thin `JobQueue` interface (`enqueueAgentRun`, `enqueueApprovedAction`) so swapping to BullMQ + Redis later requires minimal changes.
   - Real-time progress uses **Supabase Realtime** plus a replayable SSE endpoint (`GET /api/chat/runs/:runId/events`) honoring `Last-Event-ID`.

3. **Persistent HITL & Full Audit Traceability**
   - Every mutating AI action creates a `pending_review` row in `public.action_drafts` with deterministic `idempotency_key` (`<runId>:<toolCallId>`) and links back to the originating `conversation_id`, `message_id`, and `agent_run_id`.
   - Target `action_drafts` lifecycle (aligned with `#15` agreement, activated via new migration in `T19a`): `pending_review` -> `approved` -> `executing` -> `executed` / `failed` (or `pending_review` -> `rejected`).
   - Full persistence of `agent_runs`, `agent_run_events`, and `tool_calls` in Postgres provides replayability, cost/latency visibility, and transparent jury demo traceability.
   - Post-approval execution (`approved` -> `executing` -> `executed` / `failed`) runs through the same transactional outbox + Postgres worker with DB-level idempotency checks.

4. **Canonical File Integration (`#13` <-> `#15`, Agreed 2026-12-22)**
   - **Canonical table & bucket:** `public.context_files` + private Storage bucket `context-files` (`origin/feat/files` @ `ff8f973`). Ozakae will merge `origin/feat/files` via PR (no force push) and delete the unused `receipts` bucket in the Supabase dashboard.
   - **Post-merge `action_drafts` alignment (new timestamped migration, never edit `0001_initial_schema.sql`):**
     - Replace `document_id` with `context_file_id` (`uuid references public.context_files(id) on delete set null`; safe because BE/FE `approvals` do not read `document_id`).
     - Add nullable / safe-default columns `risk_level`, `workspace_id`, and `session_id` so existing `POST /api/approvals` payloads remain compatible. Design note: ensure `session_id` maps directly to `public.conversations(id)` so Artha does not maintain two duplicate session concepts.
     - Extend status check constraint to include `'executing'` (`pending_review | approved | executing | rejected | executed | failed`) and update BE/FE `approvals` enums, badges, and tab counts atomically (`T19b` and `T19c`).
     - Pending confirmation: keep `confidence_score` (currently live on `action_drafts` and BE/FE `approvals`) or atomically rename to `ai_confidence` across DB + BE + FE `approvals`.
   - Agent tools stay decoupled behind `FileContextRepository` until the `feat/files` PR merges and `T19a` to `T21` land.

5. **Mandatory Security Prerequisite**
   - Lock `/api/approvals` (and `/api/contexts` once `#15` merges) to `requireAuth` and remove `findDefaultUserId()` fallbacks.
   - Filter every `getSupabaseAdmin()` query and AI tool call explicitly by server-derived `user_id` because `service_role` bypasses RLS.

---

## Dependency Graph

```text
[Phase 1: Security, Health & AI Adapter]
  T1 (lock /api/approvals to requireAuth)
  T2 (GET /api/health)
  T3 (LLM/worker env + lib/ai.ts + Zod repair)
        |
        v
  [CP1: Foundation]
        |
        +-------------------------------+
        |                               |
        v                               v
[Phase 2: DB & Durable Queue]    [Phase 3 prep: Tool Contracts]
  T4 (chat/agent_runs/events/       (interface design only;
      tool_calls migration)          wiring follows CP2)
        |
        v
  T5 (job_queue outbox +
      action_drafts FKs)
        |
        v
  T6 (JobQueue iface + Postgres
      SKIP LOCKED adapter)
        |
        v
  T7 (worker entrypoint +
      graceful shutdown)
        |
        v
  [CP2: Durable Queue Core]
        |
        +-----------------------------------------+
        |                                         |
        v                                         v
[Phase 3: Agentic Tools & Orchestrator]   [Phase 5: Post-Approval Executor]
  T8 (FileContextRepository iface +         T14 (transactional outbox enqueue
      read-only domain tools)                    inside decideApproval)
        |                                         |
        v                                         v
  T9 (draft-only create_action_draft        T15 (approved -> executing ->
      tool + idempotency)                        executed | failed executor)
        |                                         |
        v                                         v
  T10 (durable agent orchestrator +         T16 (draft/followup handlers +
       Level 0/1/2 + isStepCount)                retry/DLQ + tests)
        |                                         |
        v                                         |
  [CP3: Durable Agent Core]                       |
        |                                         |
        v                                         |
[Phase 4: Chat API & Replayable SSE]              |
  T11 (chat 6-file module + 202 enqueue)          |
        |                                         |
        v                                         |
  T12 (run status, cancel, SSE replay)            |
        |                                         |
        v                                         |
  T13 (chat route/tenant/SSE tests)               |
        |                                         |
        +--------------------+--------------------+
                             |
                             v
              [CP4: End-to-End Chat Backend]
              [CP5: End-to-End HITL Execution]
                             |
                             v
              [Phase 6: Pre-Freeze Hardening & Evals]
                T17 (rate limits, token caps, docs sync)
                T18 (synthetic evals + competition.md log)
                             |
                             v
              [CP6: Pre-Freeze Gate (2027-01-06)]

--- SEPARATE TRACK: WAITING ON PR feat/files (ff8f973 -> main) ---
  PR feat/files merged (public.context_files + context-files)
        |
        v
  T19a (new migration: action_drafts alignment +
        chat_message_files FK to context_files)
        |
        +-------------------------------+
        |                               |
        v                               v
  T19b (BE approvals enum           T19c (FE approvals enum,
        'executing' + optional            badge & tab counts for
        confidence rename)                'executing' + optional rename)
        |                               |
        +---------------+---------------+
                        |
                        v
  T20 (harden contexts.parser.ts + lock /api/contexts to requireAuth)
        |
        v
  T21 (Supabase FileContextRepository + read_file_context tool)
```

---

## Task List

Detailed acceptance criteria, verification commands, dependencies, file lists (`<= 5` files), and scopes (`XS`/`S`/`M`) live in [tasks/todo.md](todo.md).

- **Phase 1: Security Prerequisites, Health & AI Provider Adapter** (`T1`, `T2`, `T3`) -> **CP1: Foundation**
- **Phase 2: Database Schema & Durable Postgres Queue** (`T4`, `T5`, `T6`, `T7`) -> **CP2: Durable Queue Core**
- **Phase 3: Agentic Tools, Guardrails & Orchestrator** (`T8`, `T9`, `T10`) -> **CP3: Durable Agent Core**
- **Phase 4: Chat API & Replayable Progress Stream** (`T11`, `T12`, `T13`) -> **CP4: End-to-End Chat Backend**
- **Phase 5: Post-Approval Executor Worker** (`T14`, `T15`, `T16`) -> **CP5: End-to-End HITL Execution**
- **Phase 6: Pre-Freeze Hardening, Docs & Live Demo Evals** (`T17`, `T18`) -> **CP6: Pre-Freeze Gate**
- **Phase 7: `#15 Files` Integration [WAITING ON PR `feat/files`]** (`T19a`, `T19b`, `T19c`, `T20`, `T21`)

---

## Parallelization Opportunities

**Safe to run in parallel:**
- `T1` (`approvals` auth lock), `T2` (`GET /api/health`), and `T3` (`lib/ai.ts` + env config) touch disjoint files after verifying `backend/src/routes/index.ts` sync.
- Once **CP2** passes, **Phase 3** (`T8` to `T10`, agentic tools & orchestrator) and **Phase 5** (`T14` to `T16`, post-approval executor) can execute in parallel by separate contributors as long as both share the finalized `JobQueue` interface and `job_queue` schema.
- `T17` (rate limits/docs) and `T18` (synthetic evals/competition log) can run mostly in parallel after **CP4/CP5**.
- After `T19a` lands, `T19b` (BE `approvals` enum/mapper) and `T19c` (FE `approvals` enum/badge/tab counts) can run in parallel.

**Must remain strictly sequential:**
- `T4 -> T5` (timestamped SQL migrations with explicit FK ordering).
- `T5 -> T6 -> T7` (`job_queue` table -> adapter -> worker runner).
- `T8 -> T9 -> T10` (read tools & `FileContextRepository` -> draft tool -> orchestrator loop).
- `T10 -> T11 -> T12 -> T13` (orchestrator contract -> HTTP 202 enqueue -> run/SSE endpoints -> integration tests).
- `feat/files PR merge -> T19a -> (T19b || T19c) -> T20 -> T21` (new `action_drafts` migration must follow `context_files` table creation; never edit `0001_initial_schema.sql`).

---

## Risks and Mitigations

| Risk | Severity | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Gemini Free Tier privacy policy (Indonesia NOT excluded) | P0 | User/business content may be used to improve Google products | Never send real PII to Gemini Free Tier; use Paid Tier for real data or strictly synthetic SMB data during dev/demo; support Ollama Cloud (zero retention) or approved 9Router routes |
| Indirect prompt injection (Level 2) via PDF/receipt/OCR/chat text | P0 | Forged drafts, wrong amounts, tool misuse (`LLM01:2025`, `ASI01`, `ASI02`) | Enforce Level 0 > Level 1 > Level 2 separation; keep all mutating tools draft-only (`pending_review`); validate entity ownership and numeric bounds post-LLM in Zod + domain layer |
| `service_role` bypasses RLS when `userId === null` | P0 | Cross-tenant read/write leak on `/api/approvals`, `/api/chat`, or `/api/contexts` | Complete `T1` first; require `requireAuth` on all protected routes; remove `findDefaultUserId()`; pass server-derived `user_id` into every repository and tool call |
| Non-strict JSON / malformed tool outputs from Ollama Cloud or 9Router models | P1 | Failed structured drafts or crashed worker runs | Enforce Zod validation + bounded server-side retry/repair in `backend/src/lib/ai.ts`; route critical strict-schema extraction to Gemini when configured; never rely on raw LLM JSON |
| Groq `tools` + `response_format` `400` conflict & tight free-tier TPM (~8K TPM) | P1 | Agent loop fails or hits rate limits during live demo | Never mix `tools` and `Output.object` in one Groq call (use 2-pass split); avoid Groq free tier as sole live-demo backend |
| Orphaned worker lease, timeouts, or duplicate execution | P1 | Stuck `queued`/`running` runs or double ledger entries | Use short claim transactions with `locked_until` leases, stale-lease sweeper, `attempts`/backoff, deterministic `idempotency_key` (`UNIQUE`), and DB transaction checks on execution |
| Migration ordering before `feat/files` PR merges (`origin/feat/files` @ `ff8f973`) | P1 | Foreign key `context_file_id` fails if applied before `public.context_files` exists; deleting `receipts` early breaks references | Wait for `feat/files` PR merge to `main`, then add new timestamped migration (`T19a`); never edit `0001_initial_schema.sql`; delete `receipts` bucket in Supabase dashboard only after merge & code cleanup |
| `confidence_score` vs. `ai_confidence` schema drift on `action_drafts` | P1 | Renaming `confidence_score` without updating BE/FE `approvals` breaks live API parsing and UI rendering | Keep `confidence_score` until owner confirms; if renaming to `ai_confidence`, ship DB migration (`T19a`), BE (`T19b`), and FE (`T19c`) together atomically |
| Duplicate session concept (`session_id` vs. `conversations.id`) | P2 | Two unlinked session IDs fragment traceability between chat runs and approval drafts | Map/reuse `session_id` directly as FK to `public.conversations(id)` (or standardize on a single canonical column name) before applying `T19a` |
| Unhardened `contexts.parser.ts` on `origin/feat/files` (ZIP-bomb, PDF hang, naive CSV split) | P1 | Server OOM, event-loop freeze, malformed extracted rows | Pre-scan ZIP entries + count actual inflated bytes; cap PDF `pages` & `maxImageSize` in isolated worker with hard timeout; replace naive CSV split before wiring `#15` |
| 9Router upstream stability or ToS compliance during live demo | P1 | Demo outage or unexpected model switching | Require a stable hosted gateway endpoint (never fragile localhost tunnel), verify upstream ToS, and keep an env-switchable backup provider (`@ai-sdk/google` paid or Ollama Cloud) |
| Unlocalized English copy/email templates from `feat/auth` (`#23`) | P2 | Violates Tech League 2026 Bahasa Indonesia UI policy | Keep all new Chat AI user-facing error messages and notification copy in Bahasa Indonesia with foreign technical terms in *italic*; track `#23` cleanup separately |
| Repo doc drift & missing CI / `/api/health` | P2 | Contributors assume `/api/auth` is unmerged or miss regressions | Add `GET /api/health` in `T2`, update `CODEBASE.md` and `docs/backend.md` in `T17`, run local verification checklists at every checkpoint |

---

## Open Questions

1. **PR `feat/files` merge & `receipts` cleanup timing:** `origin/feat/files` is at `ff8f973` with no PR opened yet. When will Ozakae open/merge the PR and remove the unused `receipts` bucket in Supabase dashboard so `T19a` to `T21` can start?
2. **`confidence_score` vs. `ai_confidence` on `action_drafts`:** Keep the live `confidence_score` column (used across BE/FE `approvals`) or atomically rename it to `ai_confidence` in DB + BE (`T19b`) + FE (`T19c`)?
3. **`session_id` <-> `conversations.id` mapping:** Standardize on `session_id` referencing `public.conversations(id)` (avoiding a separate `conversation_id` column on `action_drafts`), or keep `conversation_id` and drop the extra `session_id` alias?
4. **Hosting topology for API + persistent worker:** Which target platform (VPS, Railway, Fly.io, or Docker Compose host) will run the Hono API server and the persistent `bun run worker` process continuously through `2027-01-19 23:59 WIB`?
5. **Production/demo LLM provider tier & env keys:** Which primary and fallback credentials will be provisioned for the live demo (Paid Gemini Tier vs. hosted 9Router endpoint vs. Ollama Cloud Pro/Pay-as-you-go)?
6. **Loop & budget thresholds:** What exact default caps should apply to `stopWhen: isStepCount(n)` (proposed `6` to `8`), per-run token budget, max tool output characters, and daily agent-run rate limit per user?
