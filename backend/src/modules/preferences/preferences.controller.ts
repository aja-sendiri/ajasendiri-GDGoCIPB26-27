import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
import type { PreferencesRepository } from './preferences.dto.js';
import {
  parseUpdateUserPreferenceRequest,
  parseUpdateWorkspacePreferenceRequest,
  parseWorkspacePreferenceQuery,
} from './preferences.request.js';
import {
  toUserPreferenceResource,
  toWorkspacePreferenceResource,
} from './preferences.resource.js';
import {
  defaultPreferencesRepository,
  getUserPreference,
  getWorkspacePreference,
  updateUserPreference,
  updateWorkspacePreference,
} from './preferences.service.js';

type AuthedContext = Context<{ Variables: AuthVariables }>;

export interface PreferencesControllerDeps {
  readonly repository?: PreferencesRepository | undefined;
}

export function createPreferencesHandlers(deps: PreferencesControllerDeps = {}) {
  const repository = deps.repository ?? defaultPreferencesRepository;

  return {
    async handleGetUserPreference(c: AuthedContext): Promise<Response> {
      const userId = c.get('user').id;
      const record = await getUserPreference(userId, repository);
      return successResponse(c, toUserPreferenceResource(record));
    },

    async handleUpdateUserPreference(c: AuthedContext): Promise<Response> {
      const userId = c.get('user').id;
      const input = await parseUpdateUserPreferenceRequest(c);
      const saved = await updateUserPreference(userId, input, repository);
      return successResponse(
        c,
        toUserPreferenceResource(saved),
        'Preferensi tampilan berhasil disimpan.',
      );
    },

    async handleGetWorkspacePreference(c: AuthedContext): Promise<Response> {
      const userId = c.get('user').id;
      const workspaceId = parseWorkspacePreferenceQuery(c);
      const record = await getWorkspacePreference(userId, workspaceId, repository);
      return successResponse(c, toWorkspacePreferenceResource(workspaceId, record));
    },

    async handleUpdateWorkspacePreference(c: AuthedContext): Promise<Response> {
      const userId = c.get('user').id;
      const input = await parseUpdateWorkspacePreferenceRequest(c);
      const saved = await updateWorkspacePreference(userId, input, repository);
      return successResponse(
        c,
        toWorkspacePreferenceResource(saved.workspace_id, saved),
        'Preferensi workspace berhasil disimpan.',
      );
    },
  };
}

const defaultHandlers = createPreferencesHandlers();

export const handleGetUserPreference = defaultHandlers.handleGetUserPreference;
export const handleUpdateUserPreference = defaultHandlers.handleUpdateUserPreference;
export const handleGetWorkspacePreference = defaultHandlers.handleGetWorkspacePreference;
export const handleUpdateWorkspacePreference =
  defaultHandlers.handleUpdateWorkspacePreference;
