# Agent Stack Best Practices (Primary-Source Research)

Scope: Exact installed agent, streaming, queue, and document-parsing dependencies on `main` of **Artha** (`backend/package.json` and `frontend/package.json`).

Verified installed versions:

| Layer | Package | Version (`package.json` / installed) |
| --- | --- | --- |
| Backend LLM Core | `ai` | `^7.1.16` / `7.1.16` |
| Backend Provider | `@ai-sdk/groq` | `^4.0.100` / `4.0.100` |
| Frontend AI UI | `@ai-sdk/react` | `^4.0.212` / `4.0.212` (pulls `ai@7.1.16`) |
| Queue & Redis | `bullmq`, `ioredis` | `^6.9.0` / `6.9.0`, `^6.2.0` / `6.2.0` |
| HTTP & Streaming | `hono` | `^5.0.3` / `5.0.3` |
| Document Parsing | `unpdf`, `exceljs`, `jszip` | `^3.1.0` / `3.1.0`, `^4.4.0` / `4.4.0`, `^3.10.2` / `3.10.2` |
| Validation | `zod` | `^4.6.7` / `4.6.7` |

Primary sources checked:
- Installed package source and TypeScript declarations under `backend/node_modules/` and `frontend/node_modules/` (exact API truth for installed versions).
- Official vendor documentation: `ai-sdk.dev`, `docs.bullmq.io`, `hono.dev`, `github.com/unjs/unpdf`, `github.com/taskforcesh/bullmq`, `github.com/redis/ioredis`, `github.com/Stuk/jszip`, `github.com/vercel/ai`.
- Note on Context7 MCP: not permitted in this research subagent context, so installed source/declarations and official web documentation were used directly. Anything not directly read or tested on Bun `1.4.0` (`frontend/package.json` `packageManager`; local CLI verified on `1.4.5`) is flagged `[unverified]`.

---

## 1. `ai@7.1.16` + `@ai-sdk/groq@4.0.100`

### Key AI SDK v7 API Shifts (vs. v5/v6)
- **`instructions` replaces `system`**: On `ToolLoopAgentSettings`, `generateText`, and `streamText`, system prompts are passed via `instructions`. `allowSystemInMessages` defaults to `false` (rejects inline system messages inside `messages` unless explicitly enabled). Sources: `backend/node_modules/ai/dist/index-D-e56FLz.d.ts:859-868`, `ai-sdk.dev` v7 migration guide.
- **`isStepCount` replaces `stepCountIs`**: Stop conditions use `stopWhen: isStepCount(n)` (default on `ToolLoopAgent` is `isStepCount(20)`). `ai@7.1.16` still exports `isStepCount as stepCountIs` as an alias, and runtime implements `({ steps }) => steps.length === stepCount`. Sources: `backend/node_modules/ai/dist/index.d.ts:4`, `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:3846`, `backend/node_modules/ai/dist/core-CVyPd2y8.js`, `backend/node_modules/ai/dist/index-D-e56FLz.d.ts:881`.
- **Tool definition**: Use `tool({ description, inputSchema, execute })` (Zod v4 supported via `zod@^4.6.7`). `generateText` and `streamText` accept `toolsContext` / `runtimeContext`, `toolCallConcurrency`, `activeTools`, `prepareStep`, `repairToolCall`, `onStepEnd`, `onEnd` (`onStepFinish` and `onFinish` are `@deprecated`). Sources: `backend/node_modules/ai/dist/index-D-e56FLz.d.ts:670-820`, `ai-sdk.dev` tools docs.
- **Standalone UI streaming helpers (preferred over method alias)**: `result.toUIMessageStreamResponse()` on `StreamTextResult` is `@deprecated` in `ai@7.1.16` and slated for removal in the next major release. Use `createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream, ... }), status, headers, keepAliveMs })`. Use `createUIMessageStream({ execute({ writer }) { ... } })` when injecting custom data chunks before merging `toUIMessageStream({ stream: result.stream, sendStart: false })`. Sources: `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts` (`StreamTextResult.toUIMessageStreamResponse`, `createUIMessageStreamResponse`, `toUIMessageStream`, `UIMessageStreamResponseInit`), `ai-sdk.dev`.
- **Default UI stream headers (`UI_MESSAGE_STREAM_HEADERS`)**:
  ```json
  {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    "connection": "keep-alive",
    "x-vercel-ai-ui-message-stream": "v1",
    "x-accel-buffering": "no"
  }
  ```
  Source: `backend/node_modules/ai/dist/helpers-BEJBLoQw.js` (`UI_MESSAGE_STREAM_HEADERS`).

### Human-in-the-Loop (HITL) Approval Patterns
- **`toolApproval` replaces inline `needsApproval`**: In `ai@7.1.16`, `needsApproval` is absent from the TypeScript `Tool` / `generateText` / `streamText` declarations (only a legacy runtime fallback remains in `core-CVyPd2y8.js`). Configure approvals centrally on `generateText`, `streamText`, or `ToolLoopAgent` via `toolApproval`:
  - Allowed statuses (`ToolApprovalStatus`): `undefined`, `'not-applicable'`, `'approved'`, `'denied'`, `'user-approval'`, or `{ type, reason? }`.
  - Accepts either a per-tool map (`{ [toolName]: status | SingleToolApprovalFunction }`) or a `GenericToolApprovalFunction`.
  - Sources: `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:3877-3946`, `backend/node_modules/ai/dist/index-D-e56FLz.d.ts:681,928`, `ai-sdk.dev` migration guide.
- **HMAC-signing approval requests**: `experimental_toolApprovalSecret` (string or `Uint8Array`, at least 32 random bytes shared across all API instances) signs issued approval requests and verifies signatures on replay, rejecting tampered tool names, IDs, or inputs with `InvalidToolApprovalSignatureError`. Automatic denials are not signed. Sources: `backend/node_modules/ai/dist/index-D-e56FLz.d.ts:687-692,934-939`, `ai-sdk.dev` tool approval docs.
- **Architectural choice for Artha (inline vs. draft-action persistence)**:
  - Use **native `toolApproval` + `experimental_toolApprovalSecret`** only for synchronous, session-scoped chat actions where the user approves/denies directly inside the active `useChat` thread and the tool executes inside the resumed HTTP stream.
  - Use **draft-action tools (no side effects in `execute`) + DB `approvals` record + BullMQ execution job** for durable financial/mutating workflows that survive page reloads, require audit trails, enforce multi-user/role approval, or execute asynchronously across retries.

### Structured Extraction (`Output.object`)
- `Output` namespace exports `object`, `array`, `choice`, `json`, and `text`. Pass `output: Output.object({ schema })` to `generateText` (or `streamText`) instead of deprecated `generateObject` patterns. Sources: `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:4723`, `output_d_exports`, `ai-sdk.dev`.
- Note: Structured output generation adds a step in multi-step tool loops, so budget `stopWhen: isStepCount(n)` accordingly (`ai-sdk.dev`).

### `@ai-sdk/groq@4.0.100` Model Catalog & Constraints
Directly verified in `backend/node_modules/@ai-sdk/groq/dist/index.d.ts`:
- **No JSON Schema structured output combined with function tools**: `LanguageCapabilities.structuredOutput` declares `withFunctionTools: false` (line `28-31`). Do **not** combine `output: Output.object(...)` with function `tools` in a single Groq request. Split into two separate LLM calls: (1) tool-calling/context gathering, then (2) structured extraction without tools.
- **Model-level `jsonSchema` support**:
  - `llama-3.1-8b-instant`: `jsonSchema: false` (lines `82-89`; TypeScript narrows out `structuredOutputs` and `strictJsonSchema` for this model at lines `275-279`).
  - `moonshotai/kimi-k2-instruct-0905`: `jsonSchema: true` (lines `146-153`).
  - Other cataloged models (`llama-3.3-70b-versatile`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.6-27b`, etc.): `jsonSchema: "unknown"`. Test strict schema mode per chosen model before relying on `strictJsonSchema: true`.
- **Sampling & reasoning**: `topK: false` across Groq language models (line `26`). `reasoning` control is `'always'` on `openai/gpt-oss-20b` and `openai/gpt-oss-120b` (cannot disable, only `'low' | 'medium' | 'high'`), `'optional'` on `qwen/qwen3.6-27b` (`'none' | 'default'`), and `'unknown'` on other cataloged models (lines `44,218-233,154-161,280-286`).
- **Provider-executed `browserSearch`**: `groq.tools.browserSearch` is supported only on `openai/gpt-oss-20b` and `openai/gpt-oss-120b` (lines `358-370`, `https://console.groq.com/docs/browser-search`).
- **Provider options** (Zod schema in lines `248-271`): `reasoningFormat`, `reasoningEffort`, `parallelToolCalls`, `user`, `structuredOutputs`, `strictJsonSchema`, `serviceTier` (`'on_demand' | 'performance' | 'flex' | 'auto'`).

---

## 2. `@ai-sdk/react@4.0.212`

- **External Hono backend + Bearer auth via `DefaultChatTransport`**: Hook-level `headers`/`body`/`credentials` on `useChat` are replaced by transport configuration. Pass `transport: new DefaultChatTransport({ api, headers })` where `headers` is `Resolvable<Record<string, string> | Headers>` (supports an async function to fetch the latest Supabase access token on every request). You can also pass per-call headers via `sendMessage(..., { headers })`. Sources: `frontend/node_modules/@ai-sdk/react/dist/index.d.ts:100-130`, `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:6131-6204`, `ai-sdk.dev`.
- **Example**:
  ```ts
  import { useChat } from '@ai-sdk/react';
  import {
    DefaultChatTransport,
    lastAssistantMessageIsCompleteWithApprovalResponses,
  } from 'ai';

  const {
    messages,
    sendMessage,
    addToolApprovalResponse,
    status,
    stop,
    error,
    clearError,
  } = useChat({
    transport: new DefaultChatTransport({
      api: `${env.apiUrl}/api/agent/chat`,
      headers: async () => ({
        Authorization: `Bearer ${await getAccessToken()}`,
      }),
    }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    throttle: 50,
  });
  ```
  Note: `experimental_throttle` is `@deprecated`; use `throttle`. `sendAutomaticallyWhen` is from `ChatInit` (`ai-sdk.dev`; exact property name on `ChatInit` was not printed in our grep, verify via `tsc` when wiring).
- **Tool-call part states (`UIToolInvocation`)**: Verified states in `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:2330-2430`:
  - `'input-streaming'` (`input?: DeepPartial<...>`, `rawInput?: string`)
  - `'input-available'` (`input`)
  - `'approval-requested'` (`input`, `approval: { id, requestReason?, isAutomatic?, signature?, inputSchemaInput? }`)
  - `'approval-responded'` (`input`, `approval: { id, approved, reason?, ... }`)
  - `'output-available'` (`input`, `output`, `preliminary?`, `approval?`)
  - `'output-error'` (`input`, `errorText`, `approval?`)
- **Approval callback**: Call `addToolApprovalResponse({ id: part.approval.id, approved: true | false, reason?: string })`. Sources: `frontend/node_modules/@ai-sdk/react/dist/index.d.ts:112`, `backend/node_modules/ai/dist/parse-partial-json-Dg_Gq8xp.d.ts:5823-5833`.
- **No custom header dependency in `DefaultChatTransport`**: `processResponseStream` passes `response.body` straight to `parseJsonEventStream` without reading `x-vercel-ai-ui-message-stream`. Source: `backend/node_modules/ai/dist/default-chat-transport-DOOBpAHo.js:83,128,138-139`.
- **Structured object streaming**: Use `useObject` (`experimental_useObject` is `@deprecated`). Source: `frontend/node_modules/@ai-sdk/react/dist/index.d.ts:87,315-318`.

---

## 3. `bullmq@6.9.0` + `ioredis@6.2.0`

- **Runtime & peer dependencies**: `bullmq@6.9.0` `peerDependencies` accept `ioredis: >=5.0.0`, `redis: >=5.0.0`, `pg: >=8.0.0`, `bullmq-otel: >=2.0.0`. BullMQ also includes a native Bun Redis adapter (`backend/node_modules/bullmq/dist/esm/classes/bun-redis-client.js`), though Artha currently installs `ioredis@6.2.0`. Sources: `backend/node_modules/bullmq/package.json`, `github.com/taskforcesh/bullmq`, `docs.bullmq.io`.
- **`ioredis@6.2.0` breaking defaults to know**:
  - `protocol` defaults to `3` (RESP3, with automatic fallback to RESP2 on `HELLO 3` error; set `protocol: 2` explicitly if talking to an older proxy/server with RESP3 quirks). Source: `backend/node_modules/ioredis/built/redis/RedisOptions.d.ts:133-135`, `github.com/redis/ioredis`.
  - `maxRetriesPerRequest` defaults to `20`. BullMQ blocking workers **require `maxRetriesPerRequest: null`**; BullMQ's `RedisConnection` overrides plain option objects to `null` and logs a warning if an existing `ioredis` instance omits it. Sources: `backend/node_modules/ioredis/built/redis/RedisOptions.d.ts:207-209`, `backend/node_modules/bullmq/dist/esm/classes/redis-connection.js:10-14,116-118`.
  - Note: `ioredis` v6 requires Node.js `>=20` (`github.com/redis/ioredis`). Bun compatibility for `ioredis@6.2.0` + BullMQ v6 blocking commands should be smoke-tested against the target Redis deployment `[unverified on Bun 1.4.0]`.
- **Idempotency & two-job HITL lifecycle**:
  - Job 1 (extraction / draft generation) creates a persisted draft record in DB with status `pending_approval` and returns without mutating ledgers or external systems.
  - Approval endpoint verifies authorization + state transition atomically in DB (e.g. conditional `UPDATE ... WHERE status = 'pending_approval'`), then enqueues Job 2 (execution) with a deterministic `jobId` (e.g., `execute-approval-<approvalId>`) or `deduplication: { id, ttl?, keepLastIfActive? }`.
  - BullMQ guarantees **at-least-once** delivery, not exactly-once. Even with `jobId` or `deduplication`, Job 2 handlers must check/claim an idempotency key in DB. Sources: `backend/node_modules/bullmq/dist/esm/interfaces/base-job-options.d.ts:86-92`, `backend/node_modules/bullmq/dist/esm/types/deduplication-options.d.ts`, `docs.bullmq.io` (Going to Production, Deduplication).
  - Call `job.removeDeduplicationKey()` once active if subsequent distinct jobs with the same ID should be accepted immediately (`docs.bullmq.io`).
- **Retries, backoff, and stall settings**:
  - Configure `attempts` and `backoff: { type: 'exponential' | 'fixed', delay, jitter }` (verified in `backend/node_modules/bullmq/dist/esm/interfaces/backoff-options.d.ts`).
  - Worker lock/stall defaults (`backend/node_modules/bullmq/dist/esm/interfaces/worker-options.d.ts:53-126`): `lockDuration: 30000`, `lockRenewTime` (half of `lockDuration`), `stalledInterval: 30000`, `maxStalledCount: 1`. Tune `lockDuration` upward for slow LLM/file-parsing jobs or avoid blocking the event loop so lock renewal fires reliably.
- **Memory & Redis retention guardrails**:
  - Set Redis `maxmemory-policy noeviction` (any LRU/LFU eviction silently drops queue metadata/locks). Source: `docs.bullmq.io`.
  - Always set `removeOnComplete` and `removeOnFail` (`number` or `{ age, count }`) on queues/default job options. Note: BullMQ evicts aged jobs **best-effort only when another job finishes/fails**; there is no background eviction timer (`backend/node_modules/bullmq/dist/esm/interfaces/base-job-options.d.ts:48-65`).
  - Attach `error` listeners to every `Worker` and `Queue` to prevent unhandled error crashes (`docs.bullmq.io`).
- **Graceful shutdown & cancellation**:
  - In `bullmq@6.9.0`, `Processor` signature is `(job, token?, signal?: AbortSignal) => Promise<R>` (`backend/node_modules/bullmq/dist/esm/types/processor.d.ts`).
  - On `SIGTERM`/`SIGINT`, call `await worker.close()` (stops fetching new jobs and waits for in-flight jobs to finish), then `await queue.close()` and `await connection.quit()` (`backend/node_modules/bullmq/dist/esm/classes/worker.d.ts:284`, `docs.bullmq.io`).
  - Caveat on `useWorkerThreads`: only supported with a file-path processor (`worker-options.d.ts:138-144`).
- **Serverless incompatibility**:
  - Do **not** run BullMQ `Worker` instances inside ephemeral FaaS/Lambda/Vercel/Cloudflare Worker invocations: workers hold long-lived blocking Redis connections and rely on periodic lock renewal.
  - Producers (`Queue.add`) work over serverless/HTTP (provided Redis is reachable), while `Worker` processes must run on persistent compute (VPS, ECS, Kubernetes, or Cloud Run with `min-instances >= 1` and CPU always allocated).

---

## 4. `hono@5.0.3` Streaming & CORS

- **`streamSSE` helper (`hono/streaming`)**:
  - Automatically sets `Transfer-Encoding: chunked`, `Content-Type: text/event-stream`, `Cache-Control: no-cache`, and `Connection: keep-alive`.
  - `stream.writeSSE({ data, event?, id?, retry? })` validates against CR/LF injection in `event`/`id`/`retry`, converts caught errors to `event: error` (when `onError` is supplied), and calls `stream.close()` in `finally`.
  - Source: `backend/node_modules/hono/dist/helper/streaming/sse.js`.
- **Returning `createUIMessageStreamResponse(...)` with Hono CORS**:
  - `backend/src/app.ts` registers `app.use('/api/*', corsMiddleware)` before `app.route('/api', apiRoutes)`.
  - In `hono@5.0.3`, `corsMiddleware` sets `Access-Control-Allow-Origin` on `c.res.headers` before `await next()`, and `Context`'s `set res(_res)` setter copies every header from `this.#res.headers` onto a newly returned Web `Response` (skipping `content-type` and appending `set-cookie`). Sources: `backend/node_modules/hono/dist/middleware/cors/index.js`, `backend/node_modules/hono/dist/context.js`.
  - Artha's `backend/src/middleware/cors.ts` already sets `origin: env.frontendUrl`, `allowMethods` (including `POST`, `OPTIONS`), and `allowHeaders: ['Content-Type', 'Authorization']`.
  - `exposeHeaders` is not currently set. It is **not** needed for `DefaultChatTransport` (see Section 2), only if custom browser code inspects `x-vercel-ai-ui-message-stream` directly. `credentials: true` is also unnecessary while using `Authorization: Bearer <token>` headers rather than cookies.
- **Keep-alives & proxy buffering**: `createUIMessageStreamResponse` sets `x-accel-buffering: no` automatically and supports `keepAliveMs` to send SSE comments on idle intervals (`backend/node_modules/ai/dist/ui-runtime-D6hCUvui.js`, `parse-partial-json-Dg_Gq8xp.d.ts`).

---

## 5. `unpdf@3.1.0` + `exceljs@4.4.0` + `jszip@3.10.2` (Safe Server-Side Parsing)

### `unpdf@3.1.0`
Directly verified in `backend/node_modules/unpdf/README.md` and `dist/index.d.mts`:
- Bundles a serverless build of PDF.js `v6.5.438` (zero native dependencies; requires global `Iterator` constructor; supports Bun, Node 24+, browsers, Cloudflare Workers).
- **Buffer ownership & cleanup**: PDF.js takes ownership of binary data (`Uint8Array`/`ArrayBuffer`), so it works for one call only. To call multiple helpers on one document, create a proxy with `getDocumentProxy(bytes, options)` and always call `await pdf.loadingTask.destroy()` in a `finally` block.
- **Never pass user-supplied `new URL(...)`**: `unpdf` fetches `URL`s following redirects with no size or timeout cap. Fetch bytes yourself with SSRF/size/timeout guards, then pass bytes.
- **Untrusted PDF guardrails (explicitly required by `unpdf` README)**:
  - Set `maxImageSize` (default is unlimited, e.g., `{ maxImageSize: 16_777_216 }`). Note this caps each image, not the sum.
  - Cap `pages` on `extractText`, `extractTextItems`, `extractLinks`, `extractLinkItems`, and `inspectPages` (default processes all pages).
  - Avoid or strictly guard `extractAttachments`: decompresses all embedded files into memory (a 500 KB PDF can expand to 500 MB).
  - **Hard timeouts**: `Promise.race` does **not** stop PDF.js parsing. Run untrusted parsing in an isolated worker thread and call `.terminate()` after a deadline, and enforce process/container memory limits (`resourceLimits` caps JS heap only, not decoded image buffers or native canvases). Worker `.terminate()` behavior under heavy PDF.js sync work should be verified on Artha's Bun `1.4.0` runtime `[unverified on Bun 1.4.0]`.
- **Scanned PDF detection**: Use `inspectPages(pdf, { pages })` and compare `textLength - invisibleTextLength` against `imageCoverage` before routing to OCR.

### `exceljs@4.4.0` + `jszip@3.10.2`
Directly verified in `backend/node_modules/exceljs/package.json`, `lib/xlsx/xlsx.js:279`, `lib/stream/xlsx/workbook-reader.js`, `backend/node_modules/jszip/index.d.ts`, and `lib/zipEntry.js`:
- **No built-in ZIP-bomb guard in `exceljs`**: `Workbook.xlsx.load(buffer)` passes the buffer straight into `JSZip.loadAsync(buffer)` without checking entry count, compression ratios, or total decompressed size (`exceljs/lib/xlsx/xlsx.js:279`).
- **Central directory metadata caveats in `jszip@3.10.2`**:
  - `uncompressedSize` is parsed from central directory headers into private `entry._data` (not part of the public `jszip/index.d.ts` interface, where `CompressedObject` is commented out).
  - Header sizes can be spoofed or corrupted in malicious ZIPs. While JSZip checks mismatches during inflation, it enforces no max uncompressed byte ceiling and has historical 32-bit/2GB overflow caveats (`github.com/Stuk/jszip`).
  - `JSZipObject.unsafeOriginalName` may contain `..` segments (zip-slip risk if ever writing entries to disk; keep parsing in-memory and never extract to filesystem paths).
- **Recommended layered guardrail for `.xlsx` uploads**:
  1. Reject oversized uploads before parsing (strict HTTP body/file byte ceiling).
  2. Pre-scan with `JSZip.loadAsync(buffer)` without inflating: enforce max entry count, reject suspicious paths (`..`, absolute paths), check declared `_data.uncompressedSize` per entry and cumulative total, and reject extreme compression ratios (e.g., `> 100:1` above a minimum byte threshold).
  3. Treat declared header sizes as advisory only: when inflating, track **actual decompressed bytes emitted** (e.g., via `entry.nodeStream()` byte counter) and abort immediately once a hard byte cap is crossed.
  4. Enforce hard row, column, and cell count caps during workbook parsing, and run untrusted parses inside an isolated worker/process with timeout and memory limits.
  5. Note on `exceljs` streaming `WorkbookReader`: uses `unzipper@^0.10.11` and `tmp@^0.2.0` (calls `tmp.setGracefulCleanup()` at module load) rather than `JSZip`, and defaults `sharedStrings: 'cache'` (large string tables still consume memory). Zip-bomb limits inside `unzipper@0.10.11` were not audited `[unverified]`.

---

## 6. Top 5 Architectural Takeaways for Artha

1. **Standardize on AI SDK v7 APIs from day one**: Use `instructions` (not `system`), `isStepCount` (not `stepCountIs`), `toUIMessageStream` + `createUIMessageStreamResponse` (not deprecated `result.toUIMessageStreamResponse()`), `Output.object` (not `generateObject`), and `toolApproval` (not inline `needsApproval`).
2. **Never mix `Output.object` and function `tools` in a single `@ai-sdk/groq` call**: `@ai-sdk/groq@4.0.100` declares `structuredOutput.withFunctionTools: false`, and `llama-3.1-8b-instant` has `jsonSchema: false`. Split agent reasoning/tool gathering and structured extraction into separate calls, and verify JSON Schema support per configured Groq model.
3. **Separate inline chat approvals from durable HITL approvals**: Use `toolApproval` + `experimental_toolApprovalSecret` + `addToolApprovalResponse` only for ephemeral chat turns. For financial mutations and auditable workflows, have tools return draft payloads without side effects, persist a `pending_approval` row in the `approvals` module, and execute only via an idempotent BullMQ Job 2 after atomic DB approval.
4. **Run BullMQ workers as a separate persistent process with strict Redis hygiene**: Keep `Queue.add` inside the Hono API, run `Worker` outside serverless/FaaS with `maxRetriesPerRequest: null`, Redis `maxmemory-policy noeviction`, `removeOnComplete`/`removeOnFail` caps, `jobId`/`deduplication` plus DB idempotency checks, `error` listeners, and `SIGTERM`/`SIGINT` -> `worker.close()` graceful shutdown. Verify `ioredis@6.2.0` RESP3 default (or pin `protocol: 2`) on the target Redis service.
5. **Treat every uploaded PDF and XLSX as hostile before passing to an LLM**: Never pass user URLs to `unpdf`, set `maxImageSize`, cap `pages`, avoid unguarded `extractAttachments`, destroy `getDocumentProxy` handles, pre-scan `.xlsx` archives with `JSZip` AND count actual inflated bytes (never trusting header sizes alone), and isolate parsing with hard timeouts and OS-level memory limits.
