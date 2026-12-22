import { Hono } from 'hono';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import {
  handleDeleteContext,
  handleListContexts,
  handleRegisterContext,
  handleShowContext,
  handleUploadContext,
} from './contexts.controller.js';

export const contextsRoute = new Hono<{ Variables: AuthVariables }>();

// Semua endpoint Gudang Konteks wajib login (tanpa fallback ke user default).
contextsRoute.use('*', requireAuth);

contextsRoute.get('/', handleListContexts);
contextsRoute.get('/:id', handleShowContext);
contextsRoute.post('/register', handleRegisterContext);
contextsRoute.post('/upload', handleUploadContext);
contextsRoute.delete('/:id', handleDeleteContext);
