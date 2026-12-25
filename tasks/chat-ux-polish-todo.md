# Chat UX Polish Checklist

- [x] Task 1: Align `chat-composer.tsx` and `chat-thread.tsx` error state to `max-w-3xl`
- [x] Task 2: Increase padding/spacing on `.bricka-attachment` and `chat-message-item.tsx` attachment card; use dot decimal in `formatFileSize` and update tests
- [x] Task 3: Dock `ChatAskUserCard` above composer on desktop & mobile, add dynamic bottom padding on `MessageScrollerContent`, polish light/dark docked styling
- [x] Task 4: Add Bahasa Indonesia reasoning rule to `AGENT_SYSTEM_INSTRUCTIONS`, add unit test, run safe redacted live probe
- [x] Task 5: Create migration `2026-12-25_041000_create_user_preferences_tables.sql` (unapplied), build `backend/src/modules/preferences/`, sync routes, add frontend API client & theme/last-conversation sync with localStorage cache + fallback
- [x] Task 6: Update `formatLatencyMs` for `detik` and `jam menit detik` formatting and add boundary unit tests
- [x] Verification: Backend (`routes:sync`, `test`, `typecheck`, `check:file-size`, `build`)
- [x] Verification: Frontend (`lint`, `test`, `build`)
- [x] Verification: Static diff audit (no comments, no em dash, no forbidden patterns, all source files <= 350 lines)
