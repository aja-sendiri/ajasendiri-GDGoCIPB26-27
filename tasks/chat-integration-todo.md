# Todo: Chat UI Integration (`feat/chat-integration`)

Companion plan: [tasks/chat-integration-plan.md](chat-integration-plan.md).

## Phase 1: Docs & Backend Foundation

- [x] Ganti nama branch ke `feat/chat-integration` (base `90719ec`).
- [x] Tulis `tasks/chat-integration-plan.md` dan `tasks/chat-integration-todo.md`.
- [x] Buat migrasi SQL reversible `backend/src/db/migrations/2026-12-24_213500_add_chat_files_policies_and_modes.sql` (`chat_message_files`, `chat_session_policies`, `workspace_action_policies`, kolom `mode` pada `agent_runs` dan `conversations`).
- [x] Tambah DTO & repository kebijakan (`chat-policies.dto.ts`, `chat-policies.repository.ts`).
- [x] Perluas `PATCH /api/approvals/:id/decision` dengan `permission_scope?: 'once' | 'session' | 'always'` dalam transaksi atomik.
- [x] Perbaiki kontrak SSE `tool_call_failed` (`error_message` + `error`) dan `tool_call_completed` (`result_summary` aman) di `run-tool-observer.ts`.
- [x] Perbarui `draft-tool.ts` untuk 4 mode (`plan`, `manual`, `auto`, `allow`), *auto-approve* aman bila `duplicate_warning === null`, dan kembalikan kontrak lengkap.
- [x] Tambah `file-context.dto.ts` + `file-context.tool.ts` (`read_file_context` dengan framing Level 2 *untrusted*).
- [x] Tambah `ask-user.tool.ts` (`ask_user` + *event* SSE `ask_user_requested` + stop loop rapi).
- [x] Perbarui `chat.dto.ts`, `chat.schemas.ts`, `chat.request.ts`, `chat.resource.ts`, `chat.repository.ts`, `chat.transactions.ts`, `chat.service.ts`, `chat.controller.ts`, dan `chat.route.ts` untuk `context_file_ids`, `context_files` per pesan, `mode`, dan endpoint `/api/chat/policies`.
- [x] Perbarui `agent.dto.ts`, `prompts.ts`, `run-orchestrator.helpers.ts`, `run-orchestrator.ts` untuk mode, kebijakan, `read_file_context`, dan `ask_user`.
- [x] Tambah & perbarui unit test (`migration-cli.test.ts`, `approvals.test.ts`, `chat-modes-and-tools.test.ts`).

## CP1: Backend Verification

- [x] `cd backend && bun run test && bun run typecheck && bun run build` lulus.
- [x] Semua file sumber tulisan tangan `<= 350` baris, nol komentar baru, nol `any` / `as unknown as` / `@ts-ignore`.
- [x] Commit atomik lokal di `feat/chat-integration` dan laporkan SHA + kontrak baru ke coordinator.

## Phase 2: Frontend Integration

- [x] Hapus `@ai-sdk/react` yang tidak terpakai dan catat di `docs/competition.md`.
- [x] Konsistenkan `AppSidebar` dan `MainLayout` header di `/chat` (tetap `fullHeight`, riwayat jadi panel inner collapsible / drawer mobile).
- [x] Sinkronkan schema, API (`getChatPolicies`, `deleteChatPolicy`, `enqueueMessage`, `decideApproval` dengan `permission_scope`), dan ekstensi upload di `chat-commands.ts`.
- [x] Sambungkan `useChatConversations.ts`, `useChatConversationDetail.ts`, `useChatStream.ts`, `useChatPolicies.ts`, `useChatComposer.ts`, dan `useChat.ts` ke API nyata (nol mock runtime, reset penuh saat switch workspace, `history: 'push'`).
- [x] Implementasi `ChatModeSelector` (shadcn `Select`), `ChatPoliciesPopover`, `ChatDraftCard` (aksi inline `once`/`session`/`always`/`reject` + link `/approvals?draft=`), `ChatAskUserCard`, dan chip `Attachment` pada pesan user.
- [x] Sembunyikan aksi mock tanpa backend, ganti `text-black dark:text-white` ke `text-foreground`, naikkan *touch target* mobile ke `>= 44px`, dan tambah tabel/blockquote/strikethrough + `useMemo` di `ChatMarkdown`.

## CP2: End-to-End Verification

- [x] `cd frontend && bun run lint && bun run build && bun run test` lulus.
- [x] `cd backend && bun run check:file-size` lulus untuk semua file baru/terubah (`<= 350` baris).
- [ ] Penerapan migrasi SQL ke DB Supabase remote & smoke test *live* bersama `bun run worker`.
