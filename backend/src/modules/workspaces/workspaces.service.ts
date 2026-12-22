import { AppException } from '../../exceptions/app-exception.js';
import { isDeletableContextStoragePath } from '../contexts/contexts.service.js';
import type {
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  WorkspaceRowDto,
  WorkspacesRepository,
} from './workspaces.dto.js';
import { supabaseWorkspacesRepository } from './workspaces.repository.js';

export const DEFAULT_WORKSPACE_NAME = 'Workspace Utama';

export { supabaseWorkspacesRepository } from './workspaces.repository.js';

export async function assertWorkspaceAccess(
  userId: string,
  workspaceId: string,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto> {
  const workspace = await repo.findByIdForOwner(workspaceId, userId);
  if (workspace === null) {
    throw new AppException(404, 'Workspace tidak ditemukan.');
  }
  return workspace;
}

export async function ensureDefaultWorkspace(
  userId: string,
  defaultName = DEFAULT_WORKSPACE_NAME,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto> {
  return repo.ensureDefaultForOwner(userId, defaultName);
}

export async function listWorkspaces(
  userId: string,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto[]> {
  const existing = await repo.listByOwner(userId);
  if (existing.length > 0) {
    return existing;
  }
  const created = await repo.ensureDefaultForOwner(userId, DEFAULT_WORKSPACE_NAME);
  return [created];
}

export async function getWorkspaceById(
  userId: string,
  workspaceId: string,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto> {
  return assertWorkspaceAccess(userId, workspaceId, repo);
}

export async function createWorkspace(
  userId: string,
  input: CreateWorkspaceDto,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto> {
  await ensureDefaultWorkspace(userId, DEFAULT_WORKSPACE_NAME, repo);
  return repo.create(userId, input);
}

export async function updateWorkspace(
  userId: string,
  workspaceId: string,
  input: UpdateWorkspaceDto,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<WorkspaceRowDto> {
  if (
    input.name === undefined &&
    input.slug === undefined &&
    input.icon === undefined &&
    input.is_default === undefined
  ) {
    throw new AppException(400, 'Minimal satu field harus diubah.');
  }

  if (input.is_default === false) {
    throw new AppException(
      409,
      'Workspace default tidak dapat dinonaktifkan. Pilih workspace lain sebagai default terlebih dahulu.',
    );
  }

  const updated = await repo.updateAtomic(workspaceId, userId, input);
  if (updated === null) {
    throw new AppException(404, 'Workspace tidak ditemukan.');
  }
  return updated;
}

export async function deleteWorkspace(
  userId: string,
  workspaceId: string,
  repo: WorkspacesRepository = supabaseWorkspacesRepository,
): Promise<void> {
  const { outcome, storagePaths } = await repo.deleteAtomic(workspaceId, userId);
  if (outcome === 'not_found') {
    throw new AppException(404, 'Workspace tidak ditemukan.');
  }
  if (outcome === 'last_workspace') {
    throw new AppException(409, 'Workspace terakhir tidak dapat dihapus.');
  }
  if (outcome === 'is_default') {
    throw new AppException(
      409,
      'Workspace default tidak dapat dihapus. Pindahkan default terlebih dahulu.',
    );
  }

  const safePaths = Array.from(
    new Set(
      storagePaths.filter((path) =>
        isDeletableContextStoragePath(path, userId, workspaceId, true),
      ),
    ),
  );
  if (safePaths.length === 0) {
    return;
  }

  try {
    await repo.removeContextFilesFromStorage(safePaths);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      JSON.stringify({
        event: 'workspace_storage_cleanup_failed',
        workspace_id: workspaceId,
        count: safePaths.length,
        message,
      }),
    );
  }
}
