import { Hono } from 'hono';
import { handleGetHealth } from './health.controller.js';

export const healthRoute = new Hono();

healthRoute.get('/', handleGetHealth);
