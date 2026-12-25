# Chat UX Polish Plan

Implementation plan for 6 approved uncommitted tasks on branch `feat/files-skills-gmail`.

## Scope & Guardrails

- Keep all pre-existing uncommitted changes intact.
- Do not commit, push, open PRs, run live Supabase migrations, or stop running servers.
- Do not add code comments, `any`, `as unknown as`, `@ts-ignore`, `dangerouslySetInnerHTML`, native `<select>`, `font-mono`, or em dashes.
- Keep all hand-written source files at or below 350 lines.

## Tasks

1. **Align composer and error width to `max-w-3xl`**
   - Update `frontend/src/features/chat/components/chat-composer.tsx` and `frontend/src/features/chat/components/chat-thread.tsx`.

2. **Attachment card padding and decimal dot formatting**
   - Increase padding and icon-to-text spacing for `.bricka-attachment` in `frontend/src/global.css` and fix `has-data-[slot=attachment-media]` padding override on `<Attachment>` in `frontend/src/features/chat/components/chat-message-item.tsx`.
   - Remove `.replace('.', ',')` in `formatFileSize` (`frontend/src/features/chat/utils/chat-commands.ts`) and update tests.

3. **Dock `ask_user` card above chat input (desktop and mobile)**
   - Remove `<ChatAskUserCard>` from `<MessageScrollerContent>` in `chat-thread.tsx` and `chat-thread-mobile.tsx`.
   - Dock inside `chat-shell.tsx` above `composerNode` and in `chat-shell-mobile.tsx` above `ChatComposerMobile` when `!showWelcome && chat.activeAskUser !== null`.
   - Apply `max-h-[45dvh] overflow-y-auto`, subtle shadow, reduced-motion-safe transitions, mobile `min-h-11` targets, dynamic scroll bottom padding (`hasAskUser`), and polished light/dark docked styles in `chat-ask-user-card.tsx`.

4. **Bahasa Indonesia internal reasoning instruction**
   - Add one explicit rule in `AGENT_SYSTEM_INSTRUCTIONS` (`backend/src/modules/chat/agent/prompts.ts`).
   - Add unit assertion in `backend/tests/modules/chat/agent-evals.test.ts`.
   - Optionally run one safe lightweight check against `deepseek-v4.1-flash` without printing secrets and report redacted output.

5. **Database-backed user and workspace preferences with localStorage write-through cache**
   - Create reversible SQL migration `backend/src/db/migrations/2026-12-25_041000_create_user_preferences_tables.sql` (not executed against live DB).
   - Add `backend/src/modules/preferences/` (dto, request, repository, resource, service, controller, route) and sync routes.
   - Add frontend `preferences-api.ts`, `useThemePreferenceSync.ts` (wired in `App.tsx` and `useTheme.ts`), `chat-preferences-storage.ts`, and `useChatLastConversationSync.ts` (wired in `useChat.ts` and `chat.page.tsx`), keeping full silent fallback to `localStorage` if migration is not yet applied.

6. **Improve `formatLatencyMs` duration formatting**
   - Format `< 1000 ms` as `<n> ms`, `1000..59999 ms` as `<x,y> detik` (promoting `>= 60,0` to `1 menit`), and `>= 60000 ms` as `jam menit detik` parts omitting zeros.
   - Add comprehensive unit tests covering all ranges and rounding boundaries.
