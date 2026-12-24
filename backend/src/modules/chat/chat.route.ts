import { Hono, type MiddlewareHandler } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import { createChatHandlers, type ChatControllerDeps } from './chat.controller.js';

export interface ChatRouterOptions extends ChatControllerDeps {
  readonly authMiddleware?: MiddlewareHandler<{ Variables: AuthVariables }> | undefined;
  readonly workspaceMiddleware?: MiddlewareHandler<{ Variables: WorkspaceVariables }> | undefined;
}

export function createChatRouter(
  options: ChatRouterOptions = {},
): Hono<{ Variables: WorkspaceVariables }> {
  const router = new Hono<{ Variables: WorkspaceVariables }>();
  const auth = options.authMiddleware ?? requireAuth;
  const workspace = options.workspaceMiddleware ?? requireWorkspace;
  const handlers = createChatHandlers(options);

  router.post('/conversations', auth, workspace, handlers.handleCreateConversation);
  router.get('/conversations', auth, workspace, handlers.handleListConversations);
  router.get('/conversations/:id', auth, workspace, handlers.handleGetConversation);
  router.patch('/conversations/:id', auth, workspace, handlers.handleRenameConversation);
  router.post('/autocomplete', auth, workspace, handlers.handleAutocomplete);
  router.post('/messages', auth, workspace, handlers.handleEnqueueMessage);
  router.get('/runs/:runId', auth, workspace, handlers.handleGetRun);
  router.post('/runs/:runId/cancel', auth, workspace, handlers.handleCancelRun);
  router.get('/runs/:runId/events', auth, workspace, handlers.handleStreamRunEvents);
  router.get('/policies', auth, workspace, handlers.handleListPolicies);
  router.delete('/policies/:actionType', auth, workspace, handlers.handleDeletePolicy);

  return router;
}

export const chatRoute = createChatRouter();
