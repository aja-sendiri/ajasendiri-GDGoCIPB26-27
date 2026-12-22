import { Hono, type MiddlewareHandler } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import { createChatHandlers, type ChatControllerDeps } from './chat.controller.js';

export interface ChatRouterOptions extends ChatControllerDeps {
  readonly authMiddleware?: MiddlewareHandler<{ Variables: AuthVariables }> | undefined;
}

export function createChatRouter(
  options: ChatRouterOptions = {},
): Hono<{ Variables: AuthVariables }> {
  const router = new Hono<{ Variables: AuthVariables }>();
  const auth = options.authMiddleware ?? requireAuth;
  const handlers = createChatHandlers(options);

  router.post('/conversations', auth, handlers.handleCreateConversation);
  router.get('/conversations', auth, handlers.handleListConversations);
  router.get('/conversations/:id', auth, handlers.handleGetConversation);
  router.post('/messages', auth, handlers.handleEnqueueMessage);
  router.get('/runs/:runId', auth, handlers.handleGetRun);
  router.post('/runs/:runId/cancel', auth, handlers.handleCancelRun);
  router.get('/runs/:runId/events', auth, handlers.handleStreamRunEvents);

  return router;
}

export const chatRoute = createChatRouter();
