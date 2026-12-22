import { Hono, type MiddlewareHandler } from 'hono';
import {
  requireAuth,
  requireAuthStrict,
  type AuthVariables,
} from '../../middleware/auth.js';
import {
  createWorkspacesHandlers,
  type WorkspacesControllerDeps,
} from './workspaces.controller.js';

export interface WorkspacesRouterOptions extends WorkspacesControllerDeps {
  readonly authMiddleware?: MiddlewareHandler<{ Variables: AuthVariables }> | undefined;
  readonly strictAuthMiddleware?: MiddlewareHandler<{ Variables: AuthVariables }> | undefined;
}

export function createWorkspacesRouter(
  options: WorkspacesRouterOptions = {},
): Hono<{ Variables: AuthVariables }> {
  const router = new Hono<{ Variables: AuthVariables }>();
  const auth = options.authMiddleware ?? requireAuth;
  const strictAuth = options.strictAuthMiddleware ?? requireAuthStrict;
  const handlers = createWorkspacesHandlers(options);

  router.get('/', auth, handlers.handleListWorkspaces);
  router.get('/:id', auth, handlers.handleShowWorkspace);
  router.post('/', auth, handlers.handleCreateWorkspace);
  router.patch('/:id', auth, handlers.handleUpdateWorkspace);
  router.patch('/:id/default', auth, handlers.handleSetDefaultWorkspace);
  router.delete('/:id', strictAuth, handlers.handleDeleteWorkspace);

  return router;
}

export const workspacesRoute = createWorkspacesRouter();
