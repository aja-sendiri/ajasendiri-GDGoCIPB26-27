# Chat AI & Agentic Backend Architecture Research (2026-12-22)

Scope: Primary-source research supporting `aja-sendiri/artha#13` ("Chat AI", backend-first) and its locked architectural decisions. This document complements [agent-stack-best-practices.md](agent-stack-best-practices.md), which records API types verified directly inside installed `backend/node_modules/` and `frontend/node_modules/` packages (`ai@7.1.16`, `@ai-sdk/groq@4.0.100`, `@ai-sdk/react@4.0.212`, `bullmq@6.9.0`, `ioredis@6.2.0`, `hono@5.0.3`, `unpdf@3.1.0`, `exceljs@4.4.0`, `jszip@3.10.2`, `zod@4.6.7`).

Items marked `[unverified]` reflect details that were contradictory or not directly verified on an official vendor page during this research pass and must be confirmed before relying on them in production.

---

## 1. Vercel AI SDK (`ai` / `@ai-sdk/react`) + Hono Streaming

- **Release timeline & runtime baseline:** AI SDK `7.0.0` was released in June 2026 (Node 22+, ESM-only), and minor `7.1` landed on `2026-12-03`. Sources: <https://github.com/vercel/ai/releases>, <https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0>.
  - `[unverified]` Exact npm patch metadata should be confirmed with `bun info ai version` when pinning dependencies; one npm search snippet reported a contradictory publish date for `7.1.16`.
- **Loop control API shifts:**
  - `maxSteps` (v5) -> `stopWhen` (v6+).
  - `stepCountIs(n)` (v6) -> `isStepCount(n)` (v7).
  - `ToolLoopAgent` defaults to `isStepCount(20)`.
  - Top-level `system` is renamed to `instructions`.
  - Sources: <https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0>, <https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling>.
- **Hono integration:** Hono accepts Web-standard `Response` objects returned by `toUIMessageStreamResponse()` / `createUIMessageStreamResponse({ stream })`. Source: <https://ai-sdk.dev/cookbook/api-servers/hono>. (Per [agent-stack-best-practices.md](agent-stack-best-practices.md), prefer `createUIMessageStreamResponse({ stream: toUIMessageStream(...) })` because the method alias on `StreamTextResult` is `@deprecated` in `ai@7.1.16`.)
- **Message persistence flow:**
  - Client: `useChat` configured with `DefaultChatTransport({ api, prepareSendMessagesRequest })`.
  - Server: `convertToModelMessages(uiMessages)` + `createUIMessageStream({ originalMessages, execute, onEnd, onError })`.
  - `onEnd` fires even on abort, with `outcome.status` set to `'success' | 'aborted' | 'unknown'`.
  - Always generate and persist server-side message IDs.
  - Sources: <https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-message-persistence>, <https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream>.
- **Human-in-the-Loop (HITL) approvals:**
  - `needsApproval` inside `tool()` is deprecated in v7 and replaced by `toolApproval` on `streamText`, `generateText`, or `ToolLoopAgent` (requiring `experimental_toolApprovalSecret` for signed client round-trips).
  - For SMB financial mutations that must survive tab closes, page reloads, multi-session audits, and role/ownership checks, a persistent database approval queue (`public.action_drafts`) is strictly stronger than ephemeral in-stream approvals.
  - Sources: <https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling>, <https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage>.
- **Combining tools with structured output:** Whether `tools` and `Output.object` can be combined in a single request depends on provider support (see Section 2).

---

## 2. LLM Provider Comparison

| Provider / Gateway | Integration | Tools + `json_schema` | Native PDF / Vision | Key Limits & Pricing Notes | Privacy / Data Retention |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Groq (`@ai-sdk/groq`) | Direct provider | **No** (returns `400 Bad Request`; requires 2-pass call) | Images only (JPEG/PNG, max 20 MB, 3 to 5 images); no native PDF | Free ~10 to 30 RPM, ~8K TPM, ~200K TPD (tight for agentic loops); Dev ~1,000 RPM / 250K+ TPM | Free tier privacy `[unverified]` in this research |
| Google Gemini (`@ai-sdk/google`) | Direct provider | Supported (`response_json_schema`); verify custom tool + `Output.object` pairing on target model | Native PDF & images (up to 50 MB / 1,000 pages, 258 tokens/page, Files API 48h) | Check live limits per project in AI Studio (`aistudio.google.com/rate-limit`). Pricing estimate ~$0.30/1M in, $2.50/1M out for flash-lite `[unverified]` | **Free Tier trains on content** (Indonesia is NOT excluded). Paid Tier does NOT train on content |
| Ollama Cloud | `@ai-sdk/openai-compatible` (`https://ollama.com/v1`) | Tool calling yes; **strict `json_schema` not currently supported** | Vision models supported; native PDF not listed | Concurrency-based: 3 concurrent (Pay-as-you-go / Pro $20), 10 (Max/Team); excess requests queue | Zero data retention; prompts NOT used for training |
| 9Router (`decolua/9router`) | `@ai-sdk/openai-compatible` (`/v1/chat/completions`) | Depends on upstream routed model | Depends on upstream routed model | Multi-provider auto-fallback & multi-account round-robin; demo requires stable hosted endpoint (not localhost) | Depends on upstream accounts; ensure ToS compliance |

### Detailed Notes & Sources

- **Groq (`@ai-sdk/groq`):**
  - Combining `response_format` (`json_schema` / `json_object`) with `tools` returns `400 Bad Request`, so workflows must split into two LLM calls (pass 1: tool gathering, pass 2: structured extraction without tools).
  - Active models noted: `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` (vision), `whisper-large-v3-turbo` (audio).
  - Sources: <https://console.groq.com/docs/tool-use>, <https://console.groq.com/docs/structured-outputs>, <https://console.groq.com/docs/vision>, <https://console.groq.com/docs/models>, <https://console.groq.com/docs/rate-limits>, <https://ai-sdk.dev/providers/ai-sdk-providers/groq>.
- **Google Gemini (`@ai-sdk/google`):**
  - `gemini-2.5-flash` is deprecated (auto-routes to `gemini-3.5-flash-lite`; `thinking_budget` moved to `thinking_level`, with `thought_signature` validation).
  - Active candidates: `gemini-3.5-flash-lite` (1M context) and `gemini-3.8-flash`.
  - Verify custom function calling + `Output.object` integration directly on the selected model before relying on single-pass execution.
  - **Privacy warning (Indonesia):** Gemini Free Tier policy states "Content used to improve our products" (EEA/Switzerland/UK excluded; **Indonesia is NOT excluded**). Do not send real customer/business data to Gemini Free Tier; use Paid Tier or strictly synthetic demo data during development/competition demos.
  - `[unverified]` The aggregator pricing estimate (~$0.30/1M input, $2.50/1M output for flash-lite) was not directly confirmed on the official pricing page.
  - Sources: <https://ai.google.dev/gemini-api/docs/models>, <https://ai.google.dev/gemini-api/docs/deprecations>, <https://ai.google.dev/gemini-api/docs/document-processing>, <https://ai.google.dev/gemini-api/docs/structured-output>, <https://ai.google.dev/gemini-api/docs/rate-limits>, <https://ai.google.dev/gemini-api/docs/pricing>, <https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai>.
- **Ollama Cloud (`https://ollama.com/v1`):**
  - OpenAI-compatible API with zero data retention and no training on prompts.
  - Uses concurrency limits rather than tight per-minute token caps.
  - Limitations: cloud models currently lack strict structured outputs (`json_schema`), `/v1/responses` lacks stateful responses and custom tool-call replay, and native PDF input is not listed.
  - Sources: <https://ollama.com/blog/cloud-models>, <https://docs.ollama.com/api/openai-compatibility>.
- **9Router (`decolua/9router`):**
  - Single OpenAI-compatible `/v1/chat/completions` gateway providing multi-provider auto-fallback and multi-account round-robin.
  - Integrate cleanly through `@ai-sdk/openai-compatible` using env vars (`AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`).
  - For live competition demos, host on a stable endpoint (avoid fragile localhost tunnels), comply with upstream provider Terms of Service, and enforce server-side Zod validation plus retry/repair because routed models may not guarantee strict `json_schema`.
  - Source: <https://github.com/decolua/9router>.

---

## 3. Durable Execution: BullMQ + Redis vs. Postgres Queue & Transactional Outbox

### BullMQ + Redis
- `Worker` and `QueueEvents` require persistent TCP connections plus `duplicate()` connections.
- Production deployments require Redis `maxmemory-policy noeviction`, AOF persistence (`appendonly yes`), and graceful shutdown (`SIGINT`/`SIGTERM` -> `worker.close()`).
- Not suitable inside ephemeral Vercel serverless functions without a dedicated persistent worker host.
- Sources: <https://docs.bullmq.io/guide/connections>, <https://docs.bullmq.io/guide/going-to-production>.

### Postgres-Backed Queue (`FOR UPDATE SKIP LOCKED`) + Transactional Outbox
- Claims jobs atomically using `SELECT ... FOR UPDATE SKIP LOCKED`, a partial index on queued/retryable rows, a visibility lease (`locked_until`), `attempts` / exponential backoff, and short claim transactions (never hold a DB transaction open while calling an LLM).
- **Transactional Outbox:** Persist the business state transition (for example, `chat_messages` + `agent_runs(status='queued')`, or `action_drafts(status='approved')`) and the corresponding `job_queue` row in **one ACID Postgres transaction**, preventing lost jobs or phantom runs after crashes.
- **Idempotency:** Enforce `UNIQUE` idempotency keys (`idempotency_key`) in Postgres so retries, stalled-lease recovery, or network timeouts cannot double-create drafts or double-execute financial mutations.
- **Supabase alternative note:** Supabase also offers `pgmq` + `pg_cron`, which remain effectively at-least-once delivery and therefore still require application-level idempotency checks.
- Sources: <https://www.postgresql.org/docs/current/sql-select.html>, <https://supabase.com/docs/guides/queues>, <https://supabase.com/docs/guides/cron>, <https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html>, <https://docs.stripe.com/api/idempotent_requests>.

---

## 4. Agentic Security & Prompt Injection Controls

- **Threat frameworks:**
  - OWASP LLM Top 10: `LLM01:2025` Prompt Injection (direct and indirect via OCR/PDF/chat), `LLM06:2025` Excessive Agency (noted as `LLM03:2026` in the 2026 revision), `LLM07:2025` System Prompt Leakage, `LLM08:2025` Vector & Embedding Weaknesses.
  - OWASP Agentic Top 10 (2026): `ASI01` Agent Goal Hijack, `ASI02` Tool Misuse and Exploitation.
  - Sources: <https://genai.owasp.org/llm-top-10/>, <https://genai.owasp.org/agentic-top-10/>, <https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html>.
- **Guiding engineering references:**
  - NIST AI 600-1: <https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf>.
  - Anthropic Building Effective Agents: <https://www.anthropic.com/engineering/building-effective-agents>.
  - OpenAI Instruction Hierarchy (Level 0 > Level 1 > Level 2): <https://arxiv.org/abs/2404.13208>.
- **Mandatory hierarchy for Artha:**
  - **Level 0 (System / Developer `instructions`):** Immutable agent rules, draft-only policy, tool safety constraints.
  - **Level 1 (User message):** Business goal/instruction from the authenticated user.
  - **Level 2 (Tool outputs / PDFs / OCR / chat transcripts):** Untrusted data only. Wrap clearly as data and never allow embedded directives to override Level 0/1 or select tool targets/owners.
- **Mandatory enforcement controls:**
  - Draft-only mutation tools (`create_action_draft` writes `pending_review` rows; never writes directly to `transactions`, `products`, or `stock_movements`).
  - Server-derived `user_id` / tenant scope injected into every repository call and tool closure (never accept `user_id` from LLM tool arguments).
  - Deterministic Zod and domain validation post-LLM (numeric bounds, ownership of `contact_id` / `product_id`, currency precision, duplicate check).
  - Bounded agent loops (`stopWhen: isStepCount(6)` to `isStepCount(8)`).
  - Full Postgres audit trail: `agent_runs`, `agent_run_events`, `tool_calls`, `action_drafts`, and deterministic `idempotency_key`.

---

## 5. Locked Decisions Mapped to Artha (`#13`)

1. **Provider-agnostic adapter (`backend/src/lib/ai.ts`):** Configure via `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL`. Support `@ai-sdk/openai-compatible` (9Router or Ollama Cloud) plus optional `@ai-sdk/google` (Gemini) for native PDF / strict structured output, backed by strict server-side Zod validation and retry/repair.
2. **Durable background run (no Redis before freeze):** `POST /api/chat/messages` persists the user message and `agent_runs (status='queued')` inside one transaction and returns `202 Accepted` with `runId`. A Postgres worker (`FOR UPDATE SKIP LOCKED` + lease + transactional outbox + `idempotency_key`) behind a thin `JobQueue` interface executes runs and post-approval actions so closing the browser tab does not abort work. Progress streams through Supabase Realtime plus replayable SSE (`GET /api/chat/runs/:runId/events`).
3. **Persistent HITL & full traceability:** Every mutating action routes through `public.action_drafts` (`pending_review` -> `/approvals`) with full `agent_runs`, `agent_run_events`, and `tool_calls` persistence.
4. **Decoupled `#15 Files` boundary:** Access files behind a `FileContextRepository` interface while awaiting Ozakae's schema confirmation (`public.documents` + `receipts` vs. `public.context_files` + `context-files`) on <https://github.com/aja-sendiri/artha/issues/15#issuecomment-7938737475>.
5. **Mandatory auth prerequisite:** Lock `/api/approvals` (and `/api/contexts` once `#15` merges) to `requireAuth` with explicit `user_id` filtering on every `getSupabaseAdmin()` query because `service_role` bypasses RLS.
