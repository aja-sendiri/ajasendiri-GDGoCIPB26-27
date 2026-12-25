import { Hono, type MiddlewareHandler } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import {
  createPreferencesHandlers,
  type PreferencesControllerDeps,
} from './preferences.controller.js';

export interface PreferencesRouterOptions extends PreferencesControllerDeps {
  readonly authMiddleware?: MiddlewareHandler<{ Variables: AuthVariables }> | undefined;
}

export function createPreferencesRouter(
  options: PreferencesRouterOptions = {},
): Hono<{ Variables: AuthVariables }> {
  const router = new Hono<{ Variables: AuthVariables }>();
  const auth = options.authMiddleware ?? requireAuth;
  const handlers = createPreferencesHandlers(options);

  router.use('*', auth);

  router.get('/', handlers.handleGetUserPreference);
  router.put('/', handlers.handleUpdateUserPreference);
  router.get('/workspace', handlers.handleGetWorkspacePreference);
  router.put('/workspace', handlers.handleUpdateWorkspacePreference);

  return router;
}

export const preferencesRoute = createPreferencesRouter();
