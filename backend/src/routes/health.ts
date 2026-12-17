import { Hono } from 'hono';
import { getIntegrationStatus } from '../config/env.js';

export const healthRoutes = new Hono();

healthRoutes.get('/', (c) => {
  return c.json({
    status: 'ok',
    service: 'artha-backend',
    timestamp: new Date().toISOString(),
    integrations: getIntegrationStatus(),
  });
});
