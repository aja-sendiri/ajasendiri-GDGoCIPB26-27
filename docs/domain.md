# Product & Domain Rules

Domain invariants for **Artha**, a Human-in-the-Loop (HITL) AI operations copilot for Indonesian SMBs (UMKM). Grounded rules reflect live code and schema on `main`; target invariants guide upcoming features without misstating what `main` already enforces.

## Grounded Rules (Live on `main`)

### Draft-First Approval Lifecycle (`action_drafts`)

Schema: [0001_initial_schema.sql](../backend/src/db/migrations/0001_initial_schema.sql). Logic: [approvals.service.ts](../backend/src/modules/approvals/approvals.service.ts).

- Supported `action_type` values: `record_purchase`, `record_sale`, `stock_adjustment`, `purchase_order_draft`, `invoice_draft`, `followup_message`.
- Supported `status` values: `pending_review`, `approved`, `rejected`, `executed`, `failed`.
- Default status on creation is `pending_review`.
- Decisions (`approve` / `reject`) perform a **conditional transition** strictly from `pending_review` -> `approved` or `rejected`. Non-pending drafts return `409 Conflict`; missing drafts return `404 Not Found`.
- Every `action_drafts` row requires an `idempotency_key` unique per user (`uq_action_drafts_user_idempotency`). Duplicate keys map Postgres error `23505` to a conflict error.

### Audit Trail (`audit_logs`)

- Approval decisions record an append-only row in `public.audit_logs` (`entity_type: 'action_draft'`, `event: 'approval_approved' | 'approval_rejected'`, decision metadata).
- Public API resources omit internal fields (`user_id`, `idempotency_key`) via `approvals.resource.ts`.

### Confidence & Numeric Display

- `confidence_score` is constrained to `0..100` (or `null`) in Postgres and clamped to `0..100` in [approvals.resource.ts](../backend/src/modules/approvals/approvals.resource.ts).
- Postgres `numeric` columns (`confidence_score`, `total_amount`) are parsed defensively from `number | string | null` before serialization.

### No Fabricated Business Data & Synthetic-Only Rule

- Keep empty, loading, and error states honest in the UI. Do not seed fake metrics, testimonials, or realistic-looking mock business records into production UI components.
- All personal data used in seeds, demo accounts, screenshots, posters, videos, and pitch decks must be synthetic/fictional (or open data under a valid license) per [docs/competition.md](competition.md).

## Competition Agentic AI Alignment (Tech League 2026)

Required criteria from the competition guidebook ([docs/competition.md](competition.md), p. 7 & 15):

| Criterion | Status on `main` | Required Direction Before Freeze (`2027-01-06`) |
| :--- | :--- | :--- |
| Beyond text generation | Planned | Deliver end-to-end operational workflows beyond prompt-response chat |
| Tool calling / action execution | Planned | Execute real API, DB, or file tools with validated schemas |
| Reasoning & task decomposition | Planned | Break high-level user instructions into sequential or adaptive sub-tasks |
| Human-in-the-loop (HITL) | Foundation live (`action_drafts` + `approvals`) | Connect agent-generated drafts to post-approval execution jobs |

## Target Invariants (Upcoming Features)

These rules govern new work (auth integration, AI agents, queue workers, document ingestion) and are **not** yet fully enforced across `main`:

- **Mandatory authentication & tenant isolation:** Once auth merges into `main`, every protected read/write/stream endpoint must require a verified user ID and filter every query by that user's ownership (`user_id`). Remove optional-user fallbacks like `findDefaultUserId()` on protected routes.
- **No silent autonomous side effects:** AI tools for financial mutations, stock changes, PO/invoice creation, or external messages return draft payloads with no ledger or messaging side effects, persist a `pending_review` draft in `action_drafts`, and execute only after explicit human approval.
- **Idempotent asynchronous execution:** Execute approved drafts through a persistent background worker using deterministic job IDs/deduplication **plus** DB idempotency checks (queues provide at-least-once delivery, not exactly-once).
- **Hostile document parsing:** Treat all uploaded PDFs, spreadsheets, and images as untrusted inputs (size caps, zip-bomb byte counting, page/image caps, isolated worker timeouts, no user-supplied URL fetching).
- **AI stack compliance:** Follow [docs/research/agent-stack-best-practices.md](research/agent-stack-best-practices.md) when wiring `ai`, `@ai-sdk/groq`, `@ai-sdk/react`, `bullmq`, `ioredis`, `unpdf`, `exceljs`, or `jszip` (for example: do not combine `Output.object` with function tools in a single Groq request).
- **Exact monetary handling:** Define consistent rounding and currency precision rules (`numeric(15, 2)` in Postgres, Rupiah display formatting via `id-ID` locale) before implementing transaction execution and ledger writes.
