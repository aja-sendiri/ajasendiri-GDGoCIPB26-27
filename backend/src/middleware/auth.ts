import type { Context } from 'hono';
import { AppException } from '../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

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
