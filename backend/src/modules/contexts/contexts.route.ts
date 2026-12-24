import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { AppException } from '../../exceptions/app-exception.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import {
  handleDeleteContext,
  handleDownloadContext,
  handleListContexts,
  handleRegisterContext,
  handleShowContext,
  handleUploadContext,
} from './contexts.controller.js';
import { MAX_UPLOAD_BYTES } from './contexts.request.js';

export const contextsRoute = new Hono<{ Variables: WorkspaceVariables }>();

contextsRoute.use('*', requireAuth, requireWorkspace);

contextsRoute.get('/', handleListContexts);
contextsRoute.get('/:id/download', handleDownloadContext);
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
