import type { MiddlewareHandler } from 'hono';
import { env } from '../config/env.js';
import { createSupabaseUserClient } from '../lib/supabase.js';

export interface AuthenticatedUser {
  id: string;
  email: string | null;
}

export interface AppVariables {
  user: AuthenticatedUser;
  accessToken: string;
}

export const requireAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return c.json(
      {
        error: 'SERVICE_UNAVAILABLE',
        message: 'Supabase authentication is not configured on this server.',
      },
      503,
    );
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json(
      {
        error: 'UNAUTHORIZED',
        message: 'Missing or invalid Authorization Bearer token.',
      },
      401,
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return c.json(
      {
        error: 'UNAUTHORIZED',
        message: 'Empty Bearer token.',
      },
      401,
    );
  }

  const supabase = createSupabaseUserClient(token);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    return c.json(
      {
        error: 'UNAUTHORIZED',
        message: error?.message ?? 'Invalid or expired access token.',
      },
      401,
    );
  }

  c.set('user', {
    id: data.user.id,
    email: data.user.email ?? null,
  });
  c.set('accessToken', token);

  await next();
};
