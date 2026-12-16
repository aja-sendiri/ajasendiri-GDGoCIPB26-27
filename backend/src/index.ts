import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

const app = new Hono();

const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173';
const port = Number(process.env.PORT ?? 3000);

app.use(
  '/api/*',
  cors({
    origin: frontendUrl,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'artha-backend',
    timestamp: new Date().toISOString(),
  });
});

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`Server listening on http://localhost:${info.port}`);
  },
);
