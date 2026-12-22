import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { AppException } from '../../exceptions/app-exception.js';
import { requireAuth, type AuthVariables } from '../../middleware/auth.js';
import {
  handleDeleteContext,
  handleListContexts,
  handleRegisterContext,
  handleShowContext,
  handleUploadContext,
} from './contexts.controller.js';
import { MAX_UPLOAD_BYTES } from './contexts.request.js';

export const contextsRoute = new Hono<{ Variables: AuthVariables }>();

contextsRoute.use('*', requireAuth);

contextsRoute.get('/', handleListContexts);
contextsRoute.get('/:id', handleShowContext);
contextsRoute.post('/register', handleRegisterContext);
contextsRoute.post(
  '/upload',
  bodyLimit({
    maxSize: MAX_UPLOAD_BYTES + 1024 * 1024,
    onError: () => {
      throw new AppException(413, 'Ukuran berkas melebihi batas maksimal 15 MB');
    },
  }),
  handleUploadContext,
);
contextsRoute.delete('/:id', handleDeleteContext);
