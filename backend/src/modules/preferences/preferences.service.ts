import { AppException } from '../../exceptions/app-exception.js';
import type {
  PreferencesRepository,
  UpdateUserPreferenceDto,
  UpdateWorkspacePreferenceDto,
  UserPreferenceRecord,
  UserWorkspacePreferenceRecord,
} from './preferences.dto.js';
import { defaultPreferencesRepository } from './preferences.repository.js';

export { defaultPreferencesRepository } from './preferences.repository.js';

async function assertWorkspaceOwnership(
  workspaceId: string,
  userId: string,
  repo: PreferencesRepository,
): Promise<void> {
  const ownsWorkspace = await repo.workspaceExistsForOwner(workspaceId, userId);
  if (!ownsWorkspace) {
    throw new AppException(404, 'Workspace tidak ditemukan.');
  }
}

export async function getUserPreference(
  userId: string,
  repo: PreferencesRepository = defaultPreferencesRepository,
): Promise<UserPreferenceRecord | null> {
  return repo.findUserPreference(userId);
}

export async function updateUserPreference(
  userId: string,
  input: UpdateUserPreferenceDto,
  repo: PreferencesRepository = defaultPreferencesRepository,
): Promise<UserPreferenceRecord> {
  return repo.upsertUserPreference(userId, input.theme_preference);
}

export async function getWorkspacePreference(
  userId: string,
  workspaceId: string,
  repo: PreferencesRepository = defaultPreferencesRepository,
): Promise<UserWorkspacePreferenceRecord | null> {
  await assertWorkspaceOwnership(workspaceId, userId, repo);
  return repo.findWorkspacePreference(userId, workspaceId);
}

export async function updateWorkspacePreference(
  userId: string,
  input: UpdateWorkspacePreferenceDto,
  repo: PreferencesRepository = defaultPreferencesRepository,
): Promise<UserWorkspacePreferenceRecord> {
  await assertWorkspaceOwnership(input.workspace_id, userId, repo);

  if (input.last_conversation_id !== null) {
    const exists = await repo.conversationExistsForUserWorkspace(
      input.last_conversation_id,
      userId,
      input.workspace_id,
    );
    if (!exists) {
      throw new AppException(404, 'Percakapan tidak ditemukan.');
    }
  }

  return repo.upsertWorkspacePreference(
    userId,
    input.workspace_id,
    input.last_conversation_id,
  );
}
