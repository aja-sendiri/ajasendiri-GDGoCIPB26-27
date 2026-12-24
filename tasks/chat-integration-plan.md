# Plan: Chat UI Integration & Agentic Execution Modes (`feat/chat-integration`)

## Overview

Menghubungkan antarmuka Chat UI (`/chat`) ke backend Artha nyata dalam 1 PR terpadu pada branch `feat/chat-integration` (base `origin/main` @ `90719ec`), sekaligus menambahkan dukungan lampiran file konteks, 4 mode eksekusi agen (*plan*, *manual*, *auto*, *allow*), kebijakan izin *action* berbasis sesi/*workspace*, serta *tool* interaktif `ask_user`.

## Locked Owner Decisions (2026-12-24)

1. **Tabel percakapan aktual:** tetap gunakan `public.conversations` (bukan `chat_conversations`) dan `public.chat_messages`, `public.agent_runs`, `public.agent_run_events`, `public.tool_calls`.
2. **4 Mode Eksekusi Agen (`plan`, `manual`, `auto`, `allow`):**
   - `plan`: hanya baca (`read_products`, `read_contacts`, `read_approvals_history`, `read_file_context`) dan `ask_user`; menolak `create_action_draft`.
   - `manual` (default): setiap `create_action_draft` selalu dibuat berstatus `pending_review`.
   - `auto`: memeriksa `chat_session_policies` dan `workspace_action_policies`; bila `action_type` diizinkan dan `duplicate_warning` bernilai `null`, draf di-*auto-approve* (tetap menyimpan `action_drafts`, `audit_logs`, dan *outbox* eksekusi).
   - `allow`: meng-*auto-approve* draf selama `duplicate_warning` bernilai `null`; bila terindikasi duplikat, tetap `pending_review`.
3. **Kebijakan izin (`permission_scope`):** `PATCH /api/approvals/:id/decision` menerima opsional `once | session | always` (hanya saat `decision === 'approve'`). Tetap dilindungi `requireAuthStrict` + `requireWorkspace` dalam satu transaksi atomik. Endpoint manajemen kebijakan: `GET /api/chat/policies` dan `DELETE /api/chat/policies/:actionType`.
4. **Lampiran file konteks:** `POST /api/chat/messages` menerima opsional `context_file_ids: uuid[]` (maksimal 5 file), divalidasi milik `(user_id, workspace_id)`, disimpan ke `public.chat_message_files`, dan dibaca lewat *tool* `read_file_context` dengan pembungkus data *untrusted* Level 2.
5. **Alur `ask_user`:** *tool* `ask_user` memancarkan *event* SSE `ask_user_requested`, menyimpan ringkasan di `tool_calls`, dan menghentikan *loop* orchestrator dengan rapi (status `completed`, metadata `ask_user` tersimpan pada pesan asisten untuk *reload*).
6. **Perbaikan kontrak SSE & `create_action_draft`:**
   - `tool_call_failed`: kirim `error_message` sekaligus pertahankan `error`.
   - `tool_call_completed`: sertakan `result_summary` aman (maksimal 500 karakter) termasuk metadata `create_action_draft` dan `ask_user`.
   - `create_action_draft`: kembalikan `ok`, `idempotent_replay`, `draft_id`, `action_type`, `title`, `summary`, `status`, `duplicate_warning`, `auto_approved`, `message`.
7. **Tanpa dependensi backend baru:** `backend/package.json` dan `backend/bun.lock` tidak diubah. Migrasi SQL hanya ditulis sebagai file reversible (`-- @up` / `-- @down`), tidak dijalankan ke DB Supabase remote.

## Phases & Checkpoints

- **Phase 1 (Backend & Docs):**
  - Migrasi SQL `2026-12-24_213500_add_chat_files_policies_and_modes.sql`.
  - Perbaikan kontrak observer SSE dan `draft-tool.ts`.
  - Dukungan `context_file_ids` + `read_file_context` + `ask_user`.
  - Dukungan 4 mode agen, kebijakan sesi/*workspace*, `permission_scope` pada `approvals`, dan endpoint `/api/chat/policies`.
  - Unit tests lengkap untuk seluruh skenario baru.
  - **CP1:** `cd backend && bun run test && bun run typecheck && bun run build` lulus, semua file `<= 350` baris, *commit* atomik lokal di `feat/chat-integration`.

- **Phase 2 (Frontend Integration):**
  - Sambungkan `useChatConversations`, `useChat`, dan `useChatStream` ke API nyata dan hapus ketergantungan `chat-mock-data.ts`.
  - Integrasi pemilih mode agen, kartu interaktif `ask_user`, lampiran file `context_file_ids`, *permission scope* di `/approvals`, dan manajemen kebijakan.
  - Rapikan *workspace switching*, `history: 'push'`, *touch target* mobile `>= 44px`, dan semantic tokens.
  - **CP2:** `cd frontend && bun run test && bun run lint && bun run build` lulus serta verifikasi *end-to-end* dengan `bun run worker`.
