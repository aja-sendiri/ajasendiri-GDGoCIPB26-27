import { Hono } from 'hono';
import {
  handleDeleteContext,
  handleListContexts,
  handleRegisterContext,
  handleShowContext,
  handleUploadContext,
} from './contexts.controller.js';

export const contextsRoute = new Hono();

contextsRoute.get('/', handleListContexts);
contextsRoute.get('/:id', handleShowContext);
contextsRoute.post('/register', handleRegisterContext);
contextsRoute.post('/upload', handleUploadContext);
contextsRoute.delete('/:id', handleDeleteContext);
