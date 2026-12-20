import { Hono } from 'hono';
import { errorResponse } from './helpers/response.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler } from './middleware/error-handler.js';
import { apiRoutes } from './routes/index.js';

export const app = new Hono();

app.use('/api/*', corsMiddleware);
app.onError(errorHandler);
app.notFound((c) => errorResponse(c, 'Route not found', 404));

app.route('/api', apiRoutes);
