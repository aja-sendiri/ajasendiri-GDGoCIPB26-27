import type { MiddlewareHandler } from 'hono';
import { AppException } from '../exceptions/app-exception.js';
import type { WorkspaceRowDto, WorkspacesRepository } from '../modules/workspaces/workspaces.dto.js';
import { workspaceIdSchema } from '../modules/workspaces/workspaces.request.js';
import {
  assertWorkspaceAccess,
  supabaseWorkspacesRepository,
} from '../modules/workspaces/workspaces.service.js';
import type { AuthVariables } from './auth.js';

export const WORKSPACE_HEADER_NAME = 'X-Workspace-Id';

export interface WorkspaceVariables extends AuthVariables {
  workspaceId: string;
  workspace: WorkspaceRowDto;
}

export interface RequireWorkspaceOptions {
  readonly repo?: WorkspacesRepository | undefined;
}

export function createRequireWorkspace(
  options: RequireWorkspaceOptions = {},
): MiddlewareHandler<{ Variables: WorkspaceVariables }> {
  const repo = options.repo ?? supabaseWorkspacesRepository;

  return async (c, next) => {
    const user = c.get('user');
    const rawHeader = c.req.header(WORKSPACE_HEADER_NAME);
    if (rawHeader === undefined || rawHeader.trim() === '') {
      throw new AppException(400, `Header ${WORKSPACE_HEADER_NAME} wajib disertakan.`);
    }

    const parsed = workspaceIdSchema.safeParse(rawHeader.trim());
    if (!parsed.success) {
      throw new AppException(400, `Header ${WORKSPACE_HEADER_NAME} harus berupa UUID yang valid.`);
    }

    const workspace = await assertWorkspaceAccess(user.id, parsed.data, repo);
    c.set('workspaceId', workspace.id);
    c.set('workspace', workspace);

    await next();
  };
}

export const requireWorkspace = createRequireWorkspace();
