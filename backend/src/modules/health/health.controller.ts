import type { Context } from 'hono';
import {
  isAiConfigured,
  isDatabaseConfigured,
  isSupabaseConfigured,
} from '../../config/env.js';
import { successResponse } from '../../helpers/response.js';

export interface HealthStatusResource {
  readonly status: 'ok';
  readonly uptimeSeconds: number;
  readonly readiness: {
    readonly supabaseConfigured: boolean;
    readonly databaseConfigured: boolean;
    readonly aiConfigured: boolean;
  };
}

export function handleGetHealth(c: Context): Response {
  const payload: HealthStatusResource = {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    readiness: {
      supabaseConfigured: isSupabaseConfigured(),
      databaseConfigured: isDatabaseConfigured(),
      aiConfigured: isAiConfigured(),
    },
  };

  return successResponse(c, payload, 'Service healthy');
}
