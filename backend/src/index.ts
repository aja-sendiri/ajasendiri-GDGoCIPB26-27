import { app } from './app.js';
import { env } from './config/env.js';

const server = Bun.serve({
  fetch: app.fetch,
  port: env.port,
});

console.log(`Server listening on http://localhost:${server.port}`);
