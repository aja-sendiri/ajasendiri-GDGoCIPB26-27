import type { Context, MiddlewareHandler } from 'hono';
import { env } from '../config/env.js';
import { AppException } from '../exceptions/app-exception.js';
import { createSupabaseUserClient, getSupabaseAdmin } from '../lib/supabase.js';

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string | null;
  readonly role: string;
}

export interface AuthVariables {
  user: AuthenticatedUser;
  accessToken: string;
}

function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (authorizationHeader === undefined || authorizationHeader.trim() === '') {
    return null;
  }

  const trimmed = authorizationHeader.trim();
  const match = /^Bearer\s+(\S+)$/i.exec(trimmed);
  if (match === null || match[1] === undefined) {
    throw new AppException(401, 'Invalid Authorization header format');
  }

  return match[1];
}

export async function resolveOptionalUserId(c: Context): Promise<string | null> {
  const token = extractBearerToken(c.req.header('Authorization'));
  if (token === null) {
    return null;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error !== null || data.user === null) {
    throw new AppException(401, 'Invalid or expired authentication token');
  }

  return data.user.id;
}

export async function verifyBearerToken(
  token: string,
  strict: boolean,
): Promise<AuthenticatedUser> {
  if (
    env.supabaseUrl === '' ||
    (env.supabaseServiceRoleKey === '' && env.supabaseAnonKey === '')
  ) {
    throw new AppException(503, 'Supabase authentication is not configured on this server.');
  }

  const supabase =
    env.supabaseAnonKey !== '' ? createSupabaseUserClient(token) : getSupabaseAdmin();

  if (strict || env.authVerifyMode === 'strict') {
    const { data, error } = await supabase.auth.getUser(token);
    if (error !== null || data.user === null) {
      throw new AppException(401, error?.message ?? 'Invalid or expired access token.');
    }

    return {
      id: data.user.id,
      email: data.user.email ?? null,
      role: data.user.role ?? 'authenticated',
    };
  }

  const { data, error } = await supabase.auth.getClaims(token);
  if (
    error !== null ||
    data === null ||
    typeof data.claims.sub !== 'string' ||
    data.claims.sub.length === 0
  ) {
    throw new AppException(401, error?.message ?? 'Invalid or expired access token.');
  }

  const email = typeof data.claims.email === 'string' ? data.claims.email : null;
  const role =
    typeof data.claims.role === 'string' && data.claims.role.length > 0
      ? data.claims.role
      : 'authenticated';

  return {
    id: data.claims.sub,
    email,
    role,
  };
}

function createAuthMiddleware(
  strict: boolean,
): MiddlewareHandler<{ Variables: AuthVariables }> {
  return async (c, next) => {
    const token = extractBearerToken(c.req.header('Authorization'));
    if (token === null) {
      throw new AppException(401, 'Missing or invalid Authorization Bearer token.');
    }

    const user = await verifyBearerToken(token, strict);
    c.set('user', user);
    c.set('accessToken', token);

    await next();
  };
}

export const requireAuth = createAuthMiddleware(false);
export const requireAuthStrict = createAuthMiddleware(true);
