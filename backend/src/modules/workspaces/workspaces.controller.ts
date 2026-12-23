import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
import type { WorkspacesRepository } from './workspaces.dto.js';
import {
  parseCreateWorkspaceRequest,
  parseUpdateWorkspaceRequest,
  parseWorkspaceIdParam,
} from './workspaces.request.js';
import { toWorkspaceResource, toWorkspacesListResource } from './workspaces.resource.js';
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspaceById,
  listWorkspaces,
  supabaseWorkspacesRepository,
  updateWorkspace,
} from './workspaces.service.js';

export interface WorkspacesControllerDeps {
  readonly repo?: WorkspacesRepository | undefined;
}

export function createWorkspacesHandlers(deps: WorkspacesControllerDeps = {}) {
  const repo = deps.repo ?? supabaseWorkspacesRepository;

  return {
    async handleListWorkspaces(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const rows = await listWorkspaces(user.id, repo);
      return successResponse(c, toWorkspacesListResource(rows));
    },

    async handleShowWorkspace(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const { id } = parseWorkspaceIdParam(c);
      const row = await getWorkspaceById(user.id, id, repo);
      return successResponse(c, toWorkspaceResource(row));
    },

    async handleCreateWorkspace(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const input = await parseCreateWorkspaceRequest(c);
      const row = await createWorkspace(user.id, input, repo);
      return successResponse(c, toWorkspaceResource(row), 'Workspace dibuat', 201);
    },

    async handleUpdateWorkspace(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const { id } = parseWorkspaceIdParam(c);
      const input = await parseUpdateWorkspaceRequest(c);
      const row = await updateWorkspace(user.id, id, input, repo);
      return successResponse(c, toWorkspaceResource(row), 'Workspace diperbarui');
    },

    async handleSetDefaultWorkspace(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const { id } = parseWorkspaceIdParam(c);
      const row = await updateWorkspace(user.id, id, { is_default: true }, repo);
      return successResponse(c, toWorkspaceResource(row), 'Workspace default diperbarui');
    },

    async handleDeleteWorkspace(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const { id } = parseWorkspaceIdParam(c);
      await deleteWorkspace(user.id, id, repo);
      return successResponse(c, null, 'Workspace dihapus');
    },
  };
}

const defaultHandlers = createWorkspacesHandlers();

export const handleListWorkspaces = defaultHandlers.handleListWorkspaces;
export const handleShowWorkspace = defaultHandlers.handleShowWorkspace;
export const handleCreateWorkspace = defaultHandlers.handleCreateWorkspace;
export const handleUpdateWorkspace = defaultHandlers.handleUpdateWorkspace;
export const handleSetDefaultWorkspace = defaultHandlers.handleSetDefaultWorkspace;
export const handleDeleteWorkspace = defaultHandlers.handleDeleteWorkspace;
