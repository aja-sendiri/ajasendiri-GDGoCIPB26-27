import { Hono } from 'hono';
import { contextRoute } from '../modules/context/context.route.js';

export const apiRoutes = new Hono();

apiRoutes.route('/context', contextRoute);
