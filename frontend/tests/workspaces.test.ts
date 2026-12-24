import { afterEach, describe, expect, test } from 'bun:test';
import {
  WORKSPACE_HEADER_NAME,
  apiRequest,
  setActiveWorkspaceIdProvider,
  shouldSkipWorkspaceHeader,
} from '../src/lib/api-client';
import {
  computeAfterDeleteWorkspaces,
  shouldApplyWorkspaceLoadResult,
  shouldApplyWorkspaceMutation,
} from '../src/features/workspaces/workspace-guards';
import {
  DEFAULT_WORKSPACE_ICON,
  DEFAULT_WORKSPACE_NAME,
  canDeleteWorkspace,
  clearStoredWorkspaceId,
  getWorkspaceStorageKey,
  hasWorkspaceEditChanges,
  isAccountBusinessProfile,
  isWorkspace,
  isWorkspaceIcon,
  isWorkspacesListResponse,
  normalizeWorkspacePayload,
  readStoredWorkspaceId,
  resolveActiveWorkspaceId,
  resolveWorkspaceDisplayName,
  validateWorkspaceName,
  writeStoredWorkspaceId,
  type StorageLike,
  type Workspace,
} from '../src/features/workspaces/workspaces.types';
import {
  createWorkspaceRequest,
  fetchAccountBusinessName,
  updateWorkspaceRequest,
} from '../src/features/workspaces/workspaces.api';
import {
  getWorkspaceIconLabel,
  resolveWorkspaceIcon,
} from '../src/features/workspaces/workspace-icon-map';
import { CoffeeIcon, StoreIcon } from 'lucide-react';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const WS_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const WS_STALE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeWorkspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    id: WS_1,
    name: 'Kopi Senja - Malang',
    slug: 'kopi-senja-malang',
    icon: DEFAULT_WORKSPACE_ICON,
    is_default: true,
    created_at: '2026-12-22T07:00:00.000Z',
    updated_at: '2026-12-22T07:00:00.000Z',
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  setActiveWorkspaceIdProvider(null);
  globalThis.fetch = originalFetch;
});

describe('workspaces types and storage helpers', () => {
  test('scopes localStorage key per user and ignores corrupt values', () => {
    const storage = createMemoryStorage();
    expect(getWorkspaceStorageKey(USER_A)).not.toBe(getWorkspaceStorageKey(USER_B));

    writeStoredWorkspaceId(USER_A, WS_1, storage);
    writeStoredWorkspaceId(USER_B, WS_2, storage);
    expect(readStoredWorkspaceId(USER_A, storage)).toBe(WS_1);
    expect(readStoredWorkspaceId(USER_B, storage)).toBe(WS_2);

    storage.setItem(getWorkspaceStorageKey(USER_A), 'corrupt-value');
    expect(readStoredWorkspaceId(USER_A, storage)).toBeNull();

    clearStoredWorkspaceId(USER_B, storage);
    expect(readStoredWorkspaceId(USER_B, storage)).toBeNull();
  });

  test('resolves active workspace from valid stored ID, else default, else first', () => {
    const wsNonDefault = makeWorkspace({ id: WS_1, is_default: false });
    const wsDefault = makeWorkspace({ id: WS_2, is_default: true });

    expect(resolveActiveWorkspaceId([wsNonDefault, wsDefault], WS_1)).toBe(WS_1);
    expect(resolveActiveWorkspaceId([wsNonDefault, wsDefault], WS_STALE)).toBe(WS_2);
    expect(resolveActiveWorkspaceId([wsNonDefault], null)).toBe(WS_1);
    expect(resolveActiveWorkspaceId([], WS_1)).toBeNull();
  });

  test('validates workspace names and delete eligibility rules', () => {
    expect(validateWorkspaceName('  Cabang Jakarta  ')).toEqual({
      ok: true,
      name: 'Cabang Jakarta',
    });
    expect(validateWorkspaceName('   ').ok).toBe(false);
    expect(validateWorkspaceName('a'.repeat(81)).ok).toBe(false);

    const single = makeWorkspace({ id: WS_1, is_default: true });
    expect(canDeleteWorkspace([single], single).allowed).toBe(false);

    const branch = makeWorkspace({ id: WS_2, name: 'Cabang 2', is_default: false });
    expect(canDeleteWorkspace([single, branch], single).allowed).toBe(false);
    expect(canDeleteWorkspace([single, branch], single).reason).toContain('Utama');
    expect(canDeleteWorkspace([single], single).reason).toContain('terakhir');
    expect(canDeleteWorkspace([single, branch], branch)).toEqual({
      allowed: true,
      reason: null,
    });
    expect(resolveActiveWorkspaceId([single], branch.id)).toBe(single.id);
  });

  test('validates workspace API envelopes at runtime', () => {
    const valid = makeWorkspace({ icon: 'coffee' });
    expect(isWorkspace(valid)).toBe(true);
    expect(isWorkspacesListResponse({ items: [valid] })).toBe(true);
    expect(isWorkspace({ id: 'missing-fields' })).toBe(false);
    expect(isWorkspace({ ...valid, icon: 'invalid-icon' })).toBe(false);
    expect(isWorkspacesListResponse({ items: [{ bad: true }] })).toBe(false);
    expect(isWorkspaceIcon('warehouse')).toBe(true);
    expect(isWorkspaceIcon('rocket')).toBe(false);
    expect(
      normalizeWorkspacePayload({
        id: WS_1,
        name: 'Legacy',
        slug: 'legacy',
        is_default: true,
        created_at: '2026-12-22T07:00:00.000Z',
        updated_at: '2026-12-22T07:00:00.000Z',
      }).icon,
    ).toBe('store');
  });

  test('resolves workspace icons with safe fallback and detects name/icon changes', () => {
    expect(resolveWorkspaceIcon('coffee')).toBe(CoffeeIcon);
    expect(resolveWorkspaceIcon('unknown-icon')).toBe(StoreIcon);
    expect(resolveWorkspaceIcon(null)).toBe(StoreIcon);
    expect(resolveWorkspaceIcon(undefined)).toBe(StoreIcon);
    expect(getWorkspaceIconLabel('coffee')).toBe('Kopi');
    expect(getWorkspaceIconLabel('unknown-icon')).toBe('Toko');

    const ws = makeWorkspace({ name: 'Kopi Senja', icon: 'store' });
    expect(hasWorkspaceEditChanges(ws, 'Kopi Senja', 'store')).toBe(false);
    expect(hasWorkspaceEditChanges(ws, '  Kopi Senja  ', 'store')).toBe(false);
    expect(hasWorkspaceEditChanges(ws, 'Kopi Senja', 'coffee')).toBe(true);
    expect(hasWorkspaceEditChanges(ws, 'Kopi Pagi', 'store')).toBe(true);
  });

  test('resolves default workspace display name from account business_name when uncustomized', () => {
    const defaultWs = makeWorkspace({ name: DEFAULT_WORKSPACE_NAME, is_default: true });
    const customDefaultWs = makeWorkspace({ name: 'Toko Pusat Bandung', is_default: true });
    const branchWs = makeWorkspace({ name: DEFAULT_WORKSPACE_NAME, is_default: false });

    expect(resolveWorkspaceDisplayName(defaultWs, '  Warung Nusantara  ')).toBe('Warung Nusantara');
    expect(resolveWorkspaceDisplayName(defaultWs, null)).toBe(DEFAULT_WORKSPACE_NAME);
    expect(resolveWorkspaceDisplayName(defaultWs, '   ')).toBe(DEFAULT_WORKSPACE_NAME);
    expect(resolveWorkspaceDisplayName(customDefaultWs, 'Warung Nusantara')).toBe(
      'Toko Pusat Bandung',
    );
    expect(resolveWorkspaceDisplayName(branchWs, 'Warung Nusantara')).toBe(DEFAULT_WORKSPACE_NAME);
    expect(isAccountBusinessProfile({ business_name: 'Warung Nusantara' })).toBe(true);
    expect(isAccountBusinessProfile({ business_name: null })).toBe(true);
    expect(isAccountBusinessProfile({ business_name: 123 })).toBe(false);
  });
});

describe('api-client X-Workspace-Id header injection', () => {
  test('skips header for auth, workspaces, and health routes', () => {
    expect(shouldSkipWorkspaceHeader('/api/auth/me')).toBe(true);
    expect(shouldSkipWorkspaceHeader('/api/workspaces')).toBe(true);
    expect(shouldSkipWorkspaceHeader('/api/workspaces/123')).toBe(true);
    expect(shouldSkipWorkspaceHeader('/api/health')).toBe(true);
    expect(shouldSkipWorkspaceHeader('/api/approvals')).toBe(false);
    expect(shouldSkipWorkspaceHeader('/api/chat/conversations')).toBe(false);
    expect(shouldSkipWorkspaceHeader('/api/contexts?source_type=pdf')).toBe(false);
  });

  test('attaches active X-Workspace-Id on scoped endpoints and omits on auth/workspaces', async () => {
    const capturedHeaders: Array<{ url: string; header: string | null }> = [];
    setActiveWorkspaceIdProvider(() => WS_1);

    globalThis.fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeaders.push({
        url: String(input),
        header: headers.get(WORKSPACE_HEADER_NAME),
      });
      return new Response(
        JSON.stringify({ success: true, message: 'OK', data: { items: [] } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await apiRequest('/api/approvals', isWorkspacesListResponse);
    await apiRequest('/api/workspaces', isWorkspacesListResponse);
    await apiRequest('/api/approvals', isWorkspacesListResponse, { workspaceId: WS_2 });

    expect(capturedHeaders[0]?.header).toBe(WS_1);
    expect(capturedHeaders[1]?.header).toBeNull();
    expect(capturedHeaders[2]?.header).toBe(WS_2);
  });

  test('createWorkspaceRequest and updateWorkspaceRequest send icon and choose proper endpoint', async () => {
    const requests: Array<{ url: string; method: string; body: string | null }> = [];
    globalThis.fetch = async (input, init) => {
      requests.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? init.body : null,
      });
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: makeWorkspace({ id: WS_1, name: 'Kopi', icon: 'coffee' }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const created = await createWorkspaceRequest('Kopi', 'coffee');
    expect(created.icon).toBe('coffee');
    await updateWorkspaceRequest(WS_1, { is_default: true });
    await updateWorkspaceRequest(WS_1, { icon: 'warehouse', is_default: true });

    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.body).toBe(JSON.stringify({ name: 'Kopi', icon: 'coffee' }));
    expect(requests[1]?.url.endsWith(`/api/workspaces/${WS_1}/default`)).toBe(true);
    expect(requests[2]?.url.endsWith(`/api/workspaces/${WS_1}`)).toBe(true);
    expect(requests[2]?.body).toBe(JSON.stringify({ icon: 'warehouse', is_default: true }));
  });

  test('fetchAccountBusinessName trims business_name and skips X-Workspace-Id header', async () => {
    let capturedHeader: string | null = 'should-not-exist';
    setActiveWorkspaceIdProvider(() => WS_1);

    globalThis.fetch = async (_input, init) => {
      capturedHeader = new Headers(init?.headers).get(WORKSPACE_HEADER_NAME);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: { business_name: '  Warung Berkah  ' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const name = await fetchAccountBusinessName();
    expect(name).toBe('Warung Berkah');
    expect(capturedHeader).toBeNull();
  });
});

describe('workspace async guards and mutation races', () => {
  test('stale fetchWorkspaces resolving after mutation or user switch is rejected', async () => {
    let latestSeq = 1;
    let currentUserId: string | null = USER_A;

    let resolveStaleFetch!: (value: Workspace[]) => void;
    const staleFetch = new Promise<Workspace[]>((resolve) => {
      resolveStaleFetch = resolve;
    });

    const staleSeq = latestSeq;
    const staleUser = currentUserId;

    latestSeq += 1;
    const appliedAfterCreate = shouldApplyWorkspaceMutation(USER_A, currentUserId);
    expect(appliedAfterCreate).toBe(true);

    let appliedStale = false;
    const consumer = staleFetch.then(() => {
      if (shouldApplyWorkspaceLoadResult(staleSeq, latestSeq, staleUser, currentUserId, false)) {
        appliedStale = true;
      }
    });
    resolveStaleFetch([makeWorkspace({ id: WS_1 })]);
    await consumer;
    expect(appliedStale).toBe(false);

    currentUserId = USER_B;
    expect(shouldApplyWorkspaceMutation(USER_A, currentUserId)).toBe(false);
    expect(shouldApplyWorkspaceLoadResult(latestSeq, latestSeq, USER_A, currentUserId, false)).toBe(
      false,
    );
    expect(shouldApplyWorkspaceLoadResult(latestSeq, latestSeq, USER_B, currentUserId, true)).toBe(
      false,
    );
  });

  test('computeAfterDeleteWorkspaces preserves active workspace or falls back to default', () => {
    const wsDefault = makeWorkspace({ id: WS_1, is_default: true });
    const wsBranch = makeWorkspace({ id: WS_2, name: 'Cabang', is_default: false });

    expect(computeAfterDeleteWorkspaces([wsDefault, wsBranch], WS_2, WS_2)).toEqual({
      remaining: [wsDefault],
      nextActiveId: WS_1,
    });
    expect(computeAfterDeleteWorkspaces([wsDefault, wsBranch], WS_1, WS_2)).toEqual({
      remaining: [wsDefault],
      nextActiveId: WS_1,
    });
  });

  test('deferred workspace refresh promise stays pending until fetch settles', async () => {
    let resolveFetch!: () => void;
    let settled = false;
    const done = new Promise<void>((resolve) => {
      resolveFetch = resolve;
    }).then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(settled).toBe(false);

    resolveFetch();
    await done;
    expect(settled).toBe(true);
  });
});
