# Frontend Architecture & Contracts

Guide for `frontend/` (React + Vite+ SPA, Tailwind CSS v4, shadcn/ui). Check [frontend/package.json](../frontend/package.json) for current dependency versions and scripts.

## Feature-Sliced Layout

Generate new features with `cd frontend && bun run make:module` (Plop generator in [frontend/plopfile.js](../frontend/plopfile.js)).

```text
frontend/src/features/<name>/
├── api/            # Calls apiRequest<T>() with runtime validation
├── components/     # Feature-scoped UI components (kebab-case.tsx)
├── hooks/          # Stateful feature hooks (use<Name>.ts)
├── pages/          # Route-level composition (<name>.page.tsx)
├── types/          # Domain DTOs and runtime type guards (schema.ts)
└── index.ts        # Public barrel export for cross-feature consumption
```

### Imports, Modularity & TypeScript

- **Use `@/` imports across the frontend**, including inside a feature folder, so refactors move cleanly. (Known drift on `main`: `frontend/src/features/approvals/` still uses relative `../` imports in several files; normalize them in a separate refactor task, not bundled with unrelated changes.)
- Keep components, hooks, and API helpers focused on one responsibility. Split growing views or hooks into cohesive sub-modules rather than large all-in-one files.
- `frontend/tsconfig.app.json` enforces `strict`, `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, and `noFallthroughCasesInSwitch`.
- Keep `.tsx` files focused on React components so Oxlint's `react/only-export-components` rule in [frontend/vite.config.ts](../frontend/vite.config.ts) stays clean; place hooks, contexts, and type guards in adjacent `.ts` files.
- Never assume TanStack Query is installed; `main` uses plain React hooks plus `apiRequest<T>()`.

## Feature Sync Gotchas

[frontend/plop-helpers/sync-features.js](../frontend/plop-helpers/sync-features.js) runs on `bun run features:sync`, `lint`, `build`, and via the Vite watcher:

- **Prune-only behavior:** `features:sync` only **removes** route imports, `FEATURE_ROUTES` entries, and sidebar items whose feature directory no longer exists under `src/features/`. It does **not** add new features automatically; adding a feature uses Plop actions or manual edits to [frontend/src/routes/index.tsx](../frontend/src/routes/index.tsx) and [frontend/src/config/navigation.ts](../frontend/src/config/navigation.ts).
- **Sidebar ID coupling:** `pruneDeletedSidebarItems()` matches each `SIDEBAR_NAV_ITEMS` entry's `id` against `src/features/<id>/`. A sidebar item whose `id` does not match an existing folder name under `src/features/` will be silently deleted on the next sync.

## API Client Contract

Route all backend calls through `apiRequest<T>(path, isValidData, options)` in [frontend/src/lib/api-client.ts](../frontend/src/lib/api-client.ts) instead of calling `fetch()` directly in components:

- Validates JSON responses against `{ success, message, data }` with prototype-pollution guards (`isPlainObject`, `isApiEnvelope`).
- Validates `payload.data` via the caller-supplied `isValidData` runtime guard before returning typed `T`.
- Injects `X-Workspace-Id` automatically via `setActiveWorkspaceIdProvider` (managed by [workspace-context.tsx](../frontend/src/features/workspaces/workspace-context.tsx)) for workspace-scoped routes, skipping `/api/auth`, `/api/workspaces`, and `/api/health`.
- Throws `ApiError` (`status`, `code`, `message`) for HTTP failures or malformed payloads.

## Multi-Workspace State & UI

- **Context & storage:** [workspace-context.tsx](../frontend/src/features/workspaces/workspace-context.tsx) fetches `/api/workspaces` (`refreshWorkspaces()` awaits the load completion), persists `activeWorkspaceId` in `localStorage` under `artha:active-workspace:<user.id>`, ignores corrupt or stale IDs (falling back to `is_default` then first workspace), and guards async updates with `AbortController` and request sequence numbers.
- **Icons:** [workspace-icons.tsx](../frontend/src/features/workspaces/workspace-icons.tsx) maps the 12 whitelisted backend icon keys to `lucide-react` icons (falling back safely to `StoreIcon`) and provides `WorkspaceIconBadge` and the accessible `WorkspaceIconPicker` grid (`44px` mobile touch targets).
- **Sidebar switcher:** [workspace-switcher.tsx](../frontend/src/features/workspaces/components/workspace-switcher.tsx) follows the shadcn/ui `version-switcher.tsx` pattern (`DropdownMenu` + `SidebarMenuButton` + `ChevronsUpDown` + `Check`), renders workspace icons in the trigger and dropdown items, labels the active subtitle `'Utama'` or `'Workspace'`, and includes quick creation via `CreateWorkspaceDialog` and a link to `/settings`.
- **Settings management:** [workspace-settings-section.tsx](../frontend/src/features/workspaces/components/workspace-settings-section.tsx) and [workspace-settings-row.tsx](../frontend/src/features/workspaces/components/workspace-settings-row.tsx) power `/settings` for listing, creating, editing name and icon inline (with `autoFocus` and placeholder `'Nama workspace'`), setting default, and deleting non-default workspaces.
- **Gmail connection:** [gmail-settings-section.tsx](../frontend/src/features/settings/components/gmail-settings-section.tsx) shows the connection status in `/settings`. Google redirects to `/settings/gmail` ([gmail-callback.page.tsx](../frontend/src/features/settings/pages/gmail-callback.page.tsx)), which posts the `code` and returns to `/settings`. [supabase.ts](../frontend/src/lib/supabase.ts) turns off `detectSessionInUrl` on that path so Supabase does not consume the Gmail `code`
- **Notification preferences:** [notification-settings-section.tsx](../frontend/src/features/settings/components/notification-settings-section.tsx) toggles `notify_email` through `/api/auth/me`. In-app is shown as always on because no notification producer reads `notify_in_app` and approval notifications must always appear
- **Audit log:** [audit-log-section.tsx](../frontend/src/features/settings/components/audit-log-section.tsx) shows the 20 latest `/api/audit-logs` entries of the active workspace in `/settings`, with a link to the related draft. Event labels live in `formatAuditEventLabel` ([approval-detail-helpers.ts](../frontend/src/features/approvals/utils/approval-detail-helpers.ts)); add a label there for every new audit event
- **Refetch on switch:** `useApprovals(activeWorkspaceId)` ([useApprovals.ts](../frontend/src/features/approvals/hooks/useApprovals.ts)) waits until `activeWorkspaceId` is ready, aborts in-flight requests on switch, clears stale items and `meta` immediately using derived workspace-keyed state, feeds sidebar `pendingApprovalCount` from backend `meta.counts.pending_review`, and subscribes to `public.action_drafts` via `useApprovalsRealtime` (`workspace_id=eq.<id>` with `removeChannel` cleanup and 5-second visibility-gated fallback polling while items are `approved` or `executing`).
- **Approval detail & deep-link contract:** `/approvals?draft=<uuid>` ([approvals.page.tsx](../frontend/src/features/approvals/pages/approvals.page.tsx)) opens the right-side `Sheet` detail drawer ([approval-detail-sheet.tsx](../frontend/src/features/approvals/components/approval-detail-sheet.tsx)) showing typed payload previews for all 6 `action_type` values, risk/confidence indicators, contact/context file signed URLs, and sanitized audit trail history while preserving backward-compatible `ActionDraftResource` keys for Chat AI integration.
- **Chat AI integration (`/chat`):** Uses the standard `AppSidebar` and `MainLayout` header with `fullHeight` enabled and a collapsible inner history rail (`Sheet` drawer on mobile). [useChat.ts](../frontend/src/features/chat/hooks/useChat.ts) coordinates [useChatConversations.ts](../frontend/src/features/chat/hooks/useChatConversations.ts), [useChatConversationDetail.ts](../frontend/src/features/chat/hooks/useChatConversationDetail.ts), [useChatStream.ts](../frontend/src/features/chat/hooks/useChatStream.ts), [useChatPolicies.ts](../frontend/src/features/chat/hooks/useChatPolicies.ts), and [useChatComposer.ts](../frontend/src/features/chat/hooks/useChatComposer.ts) over custom replayable SSE (`@ai-sdk/react` removed). Supports 4 agent modes (`plan`, `manual`, `auto`, `allow`) via shadcn `Select`, workspace policy popover (`GET`/`DELETE /api/chat/policies`), `context_file_ids` uploads (matching backend extensions without `.xls`), inline HITL `ChatDraftCard` decisions (`once`, `session`, `always`, `reject`), interactive `ChatAskUserCard`, browser-history `?c=<uuid>` navigation (`history: 'push'`), and safe `ChatMarkdown` tables/blockquotes/strikethrough. Mock-only actions (rename, delete, undo, feedback, pin) are hidden.
- **Notifications header bell, route & realtime:** `Notifikasi` is removed from `SIDEBAR_NAV_ITEMS` (5 sidebar items total) while `/notifications` remains mounted with explicit `pageTitle: 'Notifikasi'` in [App.tsx](../frontend/src/App.tsx). [NotificationBellPopover](../frontend/src/features/notifications/components/notification-bell-popover.tsx) renders immediately left of the dark/light theme toggle in [main.layout.tsx](../frontend/src/layouts/main.layout.tsx) using the `radix-ui` [popover.tsx](../frontend/src/components/ui/popover.tsx) primitive, caps the unread badge at `'9+'`, marks clicked items as read, and navigates to `/approvals?draft=<uuid>` when `action_draft_id` is valid. `useNotifications(activeWorkspaceId)` runs inside `AuthenticatedShell` without reading URL params, paired with `useNotificationsRealtime` subscribing to `public.notifications` (`workspace_id=eq.<id>`, `300ms` debounce, `removeChannel` cleanup, and `5_000ms` visibility-gated fallback polling when channel health is `unavailable`). Producers are currently limited to executed/failed approval jobs in the backend worker.
- **Notifications URL state:** [useNotificationsUrlState.ts](../frontend/src/features/notifications/hooks/useNotificationsUrlState.ts) runs strictly inside [notifications.page.tsx](../frontend/src/features/notifications/pages/notifications.page.tsx) with `filter` (`'all' | 'unread'`, default `'all'`), `page` (default `1`), and `limit` (`[20, 50, 100]`, default `20`), mapping `page`/`limit` to backend `offset`/`limit` (`offset <= 10_000`) and resetting `page` to `1` atomically on filter or limit changes.

## URL Query State (`nuqs`)

`frontend/` uses **`nuqs@2.10.3`** (`MIT`) wired in [frontend/src/main.tsx](../frontend/src/main.tsx) via `NuqsAdapter` from `nuqs/adapters/react-router/v8` inside `<BrowserRouter>`:

- **Global adapter defaults:** `defaultOptions={{ history: 'replace', shallow: true, clearOnDefault: true }}` so filter/search edits do not pollute browser Back/Forward history and default values stay omitted from URLs.
- **Reusable parsers & hooks:** Import from [frontend/src/lib/url-state/](../frontend/src/lib/url-state/index.ts):
  - `parsers.ts`: `pageParser` (strict positive integer `>= 1`), `createLimitParser`, `searchQueryParser` + `sanitizeSearchParam` (strips control chars, normalizes whitespace, caps length), `SEARCH_URL_OPTIONS` (`debounce(500)`), `sortOrderParser`, `createSortByParser`, `createEnumFilterParser`, `uuidParamParser` (strict UUID v1-v5) + `normalizeUuidParam`, `createListQueryParsers`, and `withPageReset` (atomic `page: 1` reset).
  - Always pass dynamic UUID values through `normalizeUuidParam(value)` before passing them to a `nuqs` setter so invalid inputs pass `null` (clearing the query param) instead of serializing an empty `?param=`.
  - `useListQueryState.ts`: thin wrapper over `useQueryStates` with debounced search and automatic `page: 1` reset on filter/sort/limit/search changes (no `useEffect` state mirroring).
  - `pending-otp-storage.ts`: versioned `sessionStorage` helper (`artha:pending-otp:v1`, 10-minute TTL, sanitized `nextPath` via `getSafeRedirectPath`) backing `/auth?step=otp`.
- **Reading shallow-updated params:** Stock `useSearchParams()` from `react-router` does not reflect `nuqs` shallow history updates; use `useOptimisticSearchParams()` from `nuqs/adapters/react-router/v8` instead.
- **Route-scoped rule (`AuthenticatedShell` collision avoidance):** Never call `useQueryState`, `useQueryStates`, or `useListQueryState` inside `AuthenticatedShell`, context providers, or global hooks mounted across routes (such as `useApprovals`). Mount URL state hooks exclusively inside route-level page components.
- **Approvals route contract (`T-U5`):** [useApprovalsUrlState.ts](../frontend/src/features/approvals/hooks/useApprovalsUrlState.ts) and [approvals-url-state.ts](../frontend/src/features/approvals/hooks/approvals-url-state.ts) manage `/approvals` URL state exclusively inside `ApprovalsPage`:
  - Filters & pagination (`history: 'replace'`): `status` (6 approval statuses, default `'pending_review'`), `type` (6 `action_type` values + `'all'`, default `'all'`), `q` (sanitized, max 100 chars, debounced 500ms), `page` (default `1`), `limit` (`[20, 50, 100]`, default `50`), mapped to backend `offset`/`limit` with `offset` clamped at `10_000`. Changing `status`, `type`, `q`, or `limit` resets `page` to `1` atomically; `resetFilters()` resets `{ type: 'all', q: '', page: 1 }` without clearing `status` or `draft`. (`sort`/`order` are deferred until the backend supports them.)
  - Detail drawer (`?draft=<uuid>`): separated via `useQueryState('draft', approvalsDraftParser)` with `history: 'push'` on open (so browser Back closes the sheet), `history: 'replace'` on close, `normalizeUuidParam` sanitization, and raw invalid detection via `useOptimisticSearchParams().get('draft')` to preserve the invalid-link alert.
  - `AuthenticatedShell` isolation: `App.tsx` passes `deferListFetch: isApprovalsRoute` into `useApprovals`, keeping sidebar `pendingApprovalCount` independent of URL params on all other routes and preventing premature `pending_review` fetches when reloading `/approvals` with query params.
- **Allowed vs forbidden URL parameters (CWE-598):**
  - **Allowed:** UI step flags (`step=otp`), `q`, `page`, `limit`, `sort`, `order`, whitelisted enum filters (`tab`, `status`), validated UUIDs, and sanitized relative `next` paths.
  - **Forbidden:** `email`, `otp`, `token`, `session_key`, passwords, secrets, or raw PII.

```ts
const LIST_PARSERS = createListQueryParsers({
  limits: ALLOWED_PAGE_LIMITS,
  defaultLimit: DEFAULT_LIMIT,
  sortFields: ['created_at', 'title'] as const,
  defaultSort: 'created_at',
  filters: {
    status: createEnumFilterParser(['all', 'pending', 'approved'] as const, 'all'),
  },
});

const { state, setSearch, setPage, setSort, setFilters, resetFilters } =
  useListQueryState(LIST_PARSERS);
```

## Environment Variables

| Key | Read By | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | `src/config/env.ts` | Backend base URL (falls back to `http://localhost:3000` if empty or invalid non-HTTP(S) URL) |
| `VITE_SUPABASE_URL` | `src/config/env.ts` | Supabase project URL for Auth and Realtime subscriptions |
| `VITE_SUPABASE_ANON_KEY` | `src/config/env.ts` | Public Supabase anon key for Auth and Realtime subscriptions |

## Theme, Accessibility & UI Copy

- Use semantic Tailwind CSS v4 tokens from [frontend/src/global.css](../frontend/src/global.css) (`oklch` variables for `:root` light and `.dark` dark modes, cobalt blue primary adapted from `tweakcn.com` OKLCH structure while preserving pitch-dark `.dark` surfaces) instead of hardcoded hex/rgb values.
- Prefer shadcn/ui primitives under `src/components/ui/` and shared wrappers under `src/components/custom/`.
- Keep `cursor-pointer` on enabled interactive elements (`button`, `a[href]`, `select`, checkboxes/radios, `[role="button"]`) and `cursor-not-allowed` on disabled controls (Tailwind CSS v4 defaults buttons to `cursor: default`).
- Preserve visible `focus-visible` outlines, keyboard navigation, WCAG AA contrast, 44px minimum mobile touch targets, and explicit ARIA/label wiring (`<label htmlFor>`, `aria-label`, `aria-pressed`, `role="status"`, `role="alert"`).
- **Panel collapse/expand motion standard:** Keep collapsible panels smooth and aligned with the sidebar curve (`duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none`). Animate vertical collapse with CSS `grid-template-rows` (`grid-rows-[0fr] opacity-0` to `grid-rows-[1fr] opacity-100`) on the outer grid wrapper and `min-h-0 overflow-hidden` on the inner container instead of abrupt conditional unmounting, rotate the chevron icon smoothly with `transition-transform`, always honor `motion-reduce:transition-none`, and set `aria-hidden` plus `inert` on the inner container while collapsed so hidden controls cannot receive focus or pointer events.
- Write user-facing UI copy and user-facing error messages in **Bahasa Indonesia** with foreign technical terms in *italic* (per Tech League 2026 guidebook p. 13 and [AGENTS.md](../AGENTS.md)), without em dashes (`—`). (Known drift on `main` / incoming branches: [navigation.ts](../frontend/src/config/navigation.ts) uses `'Approval'`, `plopfile.js` prompts are Indonesian, auth email templates under [backend/src/templates/email/](../backend/src/templates/email/README.md) are now in Bahasa Indonesia, while `AuthPage` UI copy remains in English as a separate follow-up.)

## React 19 + Vite Performance Rules

Apply these SPA-relevant rules when writing or reviewing React code (ordered by impact):

1. **Eliminate request waterfalls:** Check cheap synchronous guards before `await`. Run independent fetches concurrently with `Promise.all()`. Defer `await` into the branch that needs it.
2. **Control bundle size:** Avoid importing large icon/utility barrels blindly and lazy-load heavy routes or rare panels with `React.lazy()` + `Suspense`. Keep dynamic import paths statically analyzable. Defer non-critical analytics or heavy third-party widgets.
3. **Client data & storage discipline:** Deduplicate global event listeners, use `{ passive: true }` on scroll/touch listeners, cancel in-flight fetches with `AbortSignal`, and version/minimize any `localStorage` payload with runtime validation on read.
4. **Minimize unnecessary re-renders:**
   - Derive computed values during render rather than synchronizing them in `useEffect`.
   - Put user-driven logic in event handlers, not effects.
   - Use primitive effect dependencies, functional `setState` updates for stable callbacks, and lazy `useState(() => ...)` initializers for expensive defaults.
   - Hoist default non-primitive props and static JSX outside components. Never define components inside components.
   - Subscribe only to the slice/boolean a component needs; use `startTransition` or `useDeferredValue` for non-urgent updates and refs for transient high-frequency values.
   - Avoid wrapping trivial primitives in `useMemo`/`memo`; split hooks when their dependencies change independently.
5. **Rendering hygiene:** Use explicit ternary expressions (`cond ? <A /> : null`) instead of `&&` when the left side can be `0`/`NaN`. Animate wrapper `div`s rather than raw SVGs, consider `content-visibility` for long lists, and trim unnecessary SVG coordinate precision.
6. **Hot-path JS hygiene:** Prefer `Map`/`Set` for repeated lookups, exit early, hoist `RegExp` literals out of loops, combine chained `filter`/`map` passes, check array length before heavy comparisons, and use immutable sorting (`toSorted()`).

## Verification & Testing

`frontend/` uses **Vite+** (`vite-plus`) for bundling and lint-only Oxlint checks (`bun run lint` runs `features:sync && vp check` with `check.fmt: false` and `tsrs` disabled; `bun run build` runs `features:sync && tsc -b && vp build`), plus **Bun Test** (`bun run test`) for unit tests under `frontend/tests/`. Verify frontend changes with `cd frontend && bun run test && bun run lint && bun run build`, plus targeted browser checks when changing UI flows, light/dark modes, or responsive layouts.
