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

## Phase 3: Polish Feedback Owner (`e770`)

### Slice B: Shell, Sidebar, Header & Cursor
- [x] Hapus teks `Ciutkan sidebar` di `SidebarFooter` (icon-only `PanelLeftIcon` + `aria-label`/`tooltip`).
- [x] Tambah dan sejajarkan *horizontal padding* sidebar (`px-2.5` + `mx-2.5 data-horizontal:w-auto` pada `SidebarSeparator`).
- [x] Samakan durasi/easing collapse sidebar (`200ms cubic-bezier(0.22,1,0.36,1)` + `motion-reduce:transition-none`), tambah `overflow-hidden` pada `sidebar-inner`, dan kunci poros X ikon `size-8` tanpa loncat/flicker.
- [x] Tambah `event.preventDefault()` pada item submenu `Tampilan` di `main.layout.tsx` agar popover profil tetap terbuka saat ganti tema.
- [x] Ubah *hover* tombol ikon header & chat (`UserIcon`, `NotificationBellPopover`, `SidebarTrigger` mobile, `chat-shell`, `chat-header-mobile`) ke `rounded-lg`.
- [x] Ubah `cursor-default` ke `cursor-text` pada `input.tsx`, `textarea.tsx`, dan `input-group.tsx`.

### Slice A: Ambient Wash, Smooth Transition & AI Title Generation
- [x] Batasi `.bg-artha-welcome-wash` hanya pada layar *welcome* dengan layer fade `opacity` (`chat-shell.tsx`, `chat-shell-mobile.tsx`).
- [x] Pertahankan satu pohon DOM stabil agar `ChatComposerPrimitive` (Bricka) tidak unmount saat *welcome* ke *ongoing*; tampilkan pesan optimistik sinkron dan cegah *flash spinner* di `useChatConversationDetail.ts`.
- [x] Tambah `chat-title.service.ts` dan `agent-title.helper.ts` untuk *AI title generation* non-blocking di turn pertama + event SSE `conversation_updated` tanpa migrasi DB baru.
- [x] Tangani event `conversation_updated` di `chat-state.ts`, `useChatStream.ts`, dan `useChat.ts` untuk update live sidebar dan breadcrumb, plus unit test backend dan frontend.

## Phase 4: Bricka Composer, Rename, Autocomplete & Cleanup (`e807`)

### Slice 1: Quick UI Cleanup
- [x] Hapus `ChatTurnNavigator` (`chat-turn-navigator.tsx`, `useChatTurnNavigation.ts`) dan rapikan `chat-thread.tsx`.
- [x] Netralkan warna tombol *Copy* dan footer pesan di `chat-message-item.tsx` ke `text-muted-foreground`.
- [x] Tambah `DropdownMenuSeparator` antara `Laporkan bug` dan `Keluar` serta dialog konfirmasi logout memakai `ConfirmActionDialog` (`variant="destructive"`) di `main.layout.tsx`.

### Slice 2: Backend Foundation
- [x] Pindahkan `generateAndPersistConversationTitle` ke *setelah* `saveAssistantMessage()` dengan timeout `15s` + `parentSignal` (menghapus `waitWithCap(1_500)` yang memicu `AbortError`) dan kirim konteks user + asisten.
- [x] Tambah endpoint `PATCH /api/chat/conversations/:id` dengan sanitasi ketat dan update Postgres atomik `title_source: 'manual'`.
- [x] Tambah endpoint `POST /api/chat/autocomplete` (`chat-autocomplete.service.ts`) dengan *rate limit* in-memory `20 req / 60s`, *framing* `<untrusted_draft>`, timeout `3.5s`, sanitasi, dan fallback `{ suggestions: [] }`.

### Slice 3: Frontend Experience
- [x] Tambah edit inline *double-click* judul sesi di breadcrumb (`header-breadcrumb.tsx`, `header-breadcrumb-context.ts`, `renameConversation.ts`, `useChatConversations.ts`, `chat.page.tsx`) dengan tombol Centang/X, `Enter`, dan `Escape`.
- [x] Rapikan gaya Bricka Composer (satu kartu bersih dengan *focus ring* emerald Artha, `PaperclipIcon`, separator tipis, submit emerald/muted).
- [x] Pasang trigger `@` file workspace (`GET /api/contexts`, otomatis masuk `context_file_ids`), preset `/` perintah cepat (`/stok`, `/pembelian`, `/penjualan`, `/invoice`, `/tagihan`), dan `Tab` inline ghost autocomplete (`POST /api/chat/autocomplete`).

### Future Roadmap
- [ ] Dukungan *user-defined custom skills* untuk `/` commands di composer `/chat`.

## Phase 5: UX & Visual Polish Pass
- [x] Autocomplete *idle delay* diubah ke `15_000` ms dan animasi loading `.bricka-ghost-loading` dimatikan.
- [x] Tombol kirim abu-abu saat input kosong dan transisi `ease-in-out` ke emerald aktif saat ada teks (memperbaiki bug `disabled={false}` yang menimpa `!canSubmit` Bricka).
- [x] Tombol mode (`ChatModeSelector`) dan izin (`ChatPoliciesPopover`) borderless default dengan fade border saat hover/open.
- [x] Ikon tambah lampiran kembali ke `PlusIcon`.
- [x] Placeholder input diubah ke `@ untuk file, / untuk skills` di desktop dan mobile.
- [x] Backend autocomplete mengembalikan hingga 3 alternatif, frontend meneruskan `string[]` untuk `Shift + Tab`, plus hint `Tab` / `Shift + Tab` / `Esc` halus saat ghost text aktif.
- [x] `AnimatedComposerMenu` (`useComposerMenu()`) memberikan transisi fade-in dan fade-out mulus untuk popover `@` dan `/`.
- [x] Sapaan *Welcome* dinamis teracak sekali per mount (`extractUserFirstName` + `pickWelcomeGreeting`) di desktop dan mobile.
- [x] Ambient green glow `.bg-artha-welcome-wash` diubah menjadi satu radial light terpusat di tengah (light & dark mode).
