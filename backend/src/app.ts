import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { getAllowedOrigins } from './config/env.js';
import type { AppVariables } from './middleware/auth.js';
import { approvalsRoutes } from './routes/approvals.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';

const app = new Hono<{ Variables: AppVariables }>();

app.use('*', logger());

app.use(
  '/api/*',
  cors({
    origin: getAllowedOrigins(),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.get('/', (c) => {
  return c.json({
    name: 'Artha Backend API',
    status: 'running',
    health: '/api/health',
  });
});

app.route('/api/health', healthRoutes);
app.route('/api/me', meRoutes);
app.route('/api/approvals', approvalsRoutes);

app.notFound((c) => {
  return c.json(
    {
      error: 'NOT_FOUND',
      message: `Route ${c.req.method} ${c.req.path} not found.`,
    },
    404,
  );
});

app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json(
    {
      error: 'INTERNAL_SERVER_ERROR',
      message: err instanceof Error ? err.message : 'Unexpected server error.',
    },
    500,
  );
});

export { app };
