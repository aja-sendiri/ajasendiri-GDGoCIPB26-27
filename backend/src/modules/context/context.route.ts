import { Hono } from 'hono';
import { handleGetContext } from './context.controller.js';

export const contextRoute = new Hono();

contextRoute.get('/', handleGetContext);
