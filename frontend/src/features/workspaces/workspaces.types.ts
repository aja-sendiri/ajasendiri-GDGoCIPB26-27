import { isPlainObject } from '@/lib/api-client';

export interface Workspace {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly is_default: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface WorkspacesListResponse {
  readonly items: readonly Workspace[];
}

export interface UpdateWorkspacePayload {
  readonly name?: string;
  readonly is_default?: boolean;
}

export interface WorkspaceDeleteRule {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WORKSPACE_NAME_MAX_LENGTH = 80;
export const WORKSPACE_STORAGE_PREFIX = 'artha:active-workspace:';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isWorkspace(value: unknown): value is Workspace {
  if (!isPlainObject(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.slug === null || typeof value.slug === 'string') &&
    typeof value.is_default === 'boolean' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string'
  );
}

export function isWorkspacesListResponse(value: unknown): value is WorkspacesListResponse {
  if (!isPlainObject(value) || !Array.isArray(value.items)) {
    return false;
  }

  return value.items.every(isWorkspace);
}

export function isNullData(value: unknown): value is null {
  return value === null;
}

export function getWorkspaceStorageKey(userId: string): string {
  return `${WORKSPACE_STORAGE_PREFIX}${userId.trim()}`;
}

function getSafeBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredWorkspaceId(
  userId: string | null,
  storage: StorageLike | null = getSafeBrowserStorage(),
): string | null {
  if (userId === null || userId.trim() === '' || storage === null) {
    return null;
  }

  try {
    const raw = storage.getItem(getWorkspaceStorageKey(userId));
    if (raw === null) {
      return null;
    }
    const trimmed = raw.trim();
    return UUID_PATTERN.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

export function writeStoredWorkspaceId(
  userId: string | null,
  workspaceId: string,
  storage: StorageLike | null = getSafeBrowserStorage(),
): void {
  if (userId === null || userId.trim() === '' || storage === null) {
    return;
  }

  const trimmed = workspaceId.trim();
  if (!UUID_PATTERN.test(trimmed)) {
    return;
  }

  try {
    storage.setItem(getWorkspaceStorageKey(userId), trimmed);
  } catch {
    void 0;
  }
}

export function clearStoredWorkspaceId(
  userId: string | null,
  storage: StorageLike | null = getSafeBrowserStorage(),
): void {
  if (userId === null || userId.trim() === '' || storage === null) {
    return;
  }

  try {
    storage.removeItem(getWorkspaceStorageKey(userId));
  } catch {
    void 0;
  }
}

export function resolveActiveWorkspaceId(
  workspaces: readonly Workspace[],
  storedWorkspaceId: string | null,
): string | null {
  if (workspaces.length === 0) {
    return null;
  }

  if (
    storedWorkspaceId !== null &&
    workspaces.some((workspace) => workspace.id === storedWorkspaceId)
  ) {
    return storedWorkspaceId;
  }

  const defaultWorkspace = workspaces.find((workspace) => workspace.is_default);
  if (defaultWorkspace !== undefined) {
    return defaultWorkspace.id;
  }

  return workspaces[0]?.id ?? null;
}

export function validateWorkspaceName(rawName: string): {
  readonly ok: true;
  readonly name: string;
} | {
  readonly ok: false;
  readonly error: string;
} {
  const trimmed = rawName.trim();
  if (trimmed === '') {
    return { ok: false, error: 'Nama workspace wajib diisi.' };
  }
  if (trimmed.length > WORKSPACE_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Nama workspace maksimal ${WORKSPACE_NAME_MAX_LENGTH} karakter.`,
    };
  }
  return { ok: true, name: trimmed };
}

export function canDeleteWorkspace(
  workspaces: readonly Workspace[],
  target: Workspace,
): WorkspaceDeleteRule {
  if (workspaces.length <= 1) {
    return {
      allowed: false,
      reason: 'Workspace terakhir tidak dapat dihapus.',
    };
  }

  if (target.is_default) {
    return {
      allowed: false,
      reason: 'Pindahkan status Utama ke workspace lain sebelum menghapus.',
    };
  }

  return { allowed: true, reason: null };
}
