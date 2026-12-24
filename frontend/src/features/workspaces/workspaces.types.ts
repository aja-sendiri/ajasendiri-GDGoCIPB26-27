import { isPlainObject } from '@/lib/api-client';

export const WORKSPACE_ICONS = [
  'store',
  'coffee',
  'utensils',
  'shopping-bag',
  'warehouse',
  'building-2',
  'briefcase',
  'factory',
  'truck',
  'package',
  'sparkles',
  'layers',
] as const;

export type WorkspaceIcon = (typeof WORKSPACE_ICONS)[number];

export const DEFAULT_WORKSPACE_ICON: WorkspaceIcon = 'store';
export const DEFAULT_WORKSPACE_NAME = 'Workspace Utama';

export interface AccountBusinessProfile {
  readonly business_name: string | null;
}

export interface Workspace {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly icon: WorkspaceIcon;
  readonly is_default: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface WorkspacesListResponse {
  readonly items: readonly Workspace[];
}

export interface UpdateWorkspacePayload {
  readonly name?: string;
  readonly icon?: WorkspaceIcon;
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

const WORKSPACE_ICON_SET: ReadonlySet<string> = new Set(WORKSPACE_ICONS);

export function isWorkspaceIcon(value: unknown): value is WorkspaceIcon {
  return typeof value === 'string' && WORKSPACE_ICON_SET.has(value);
}

export function isWorkspace(value: unknown): value is Workspace {
  if (!isPlainObject(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.slug === null || typeof value.slug === 'string') &&
    isWorkspaceIcon(value.icon) &&
    typeof value.is_default === 'boolean' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string'
  );
}

interface RawWorkspacePayload {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly icon?: WorkspaceIcon;
  readonly is_default: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export function isRawWorkspacePayload(value: unknown): value is RawWorkspacePayload {
  if (!isPlainObject(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.slug === null || typeof value.slug === 'string') &&
    (value.icon === undefined || isWorkspaceIcon(value.icon)) &&
    typeof value.is_default === 'boolean' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string'
  );
}

export function isRawWorkspacesListPayload(
  value: unknown,
): value is { readonly items: readonly RawWorkspacePayload[] } {
  if (!isPlainObject(value) || !Array.isArray(value.items)) {
    return false;
  }

  return value.items.every(isRawWorkspacePayload);
}

export function normalizeWorkspacePayload(raw: RawWorkspacePayload): Workspace {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    icon: raw.icon ?? DEFAULT_WORKSPACE_ICON,
    is_default: raw.is_default,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
}

export function isWorkspacesListResponse(value: unknown): value is WorkspacesListResponse {
  if (!isPlainObject(value) || !Array.isArray(value.items)) {
    return false;
  }

  return value.items.every(isWorkspace);
}

export function hasWorkspaceEditChanges(
  workspace: Workspace,
  nextName: string,
  nextIcon: WorkspaceIcon,
): boolean {
  return nextName.trim() !== workspace.name || nextIcon !== workspace.icon;
}

export function isAccountBusinessProfile(value: unknown): value is AccountBusinessProfile {
  return (
    isPlainObject(value) &&
    (value.business_name === null || typeof value.business_name === 'string')
  );
}

export function resolveWorkspaceDisplayName(
  workspace: Pick<Workspace, 'name' | 'is_default'>,
  businessName: string | null | undefined,
): string {
  const trimmedBusiness = businessName?.trim() ?? '';
  if (
    workspace.is_default &&
    workspace.name.trim() === DEFAULT_WORKSPACE_NAME &&
    trimmedBusiness !== ''
  ) {
    return trimmedBusiness;
  }
  return workspace.name;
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
