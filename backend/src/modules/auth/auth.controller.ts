import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { AuthVariables } from '../../middleware/auth.js';
import { parseUpdateProfileRequest } from './auth.request.js';
import { toProfileResource, toSessionResource } from './auth.resource.js';
import { getProfile, recordLogout, updateProfile } from './auth.service.js';

export function handleGetSession(c: Context<{ Variables: AuthVariables }>): Response {
  const user = c.get('user');
  return successResponse(c, toSessionResource(user));
}

export async function handleGetMe(c: Context<{ Variables: AuthVariables }>): Promise<Response> {
  const user = c.get('user');
  const profile = await getProfile(user.id);
  return successResponse(c, toProfileResource(profile));
}

export async function handleUpdateMe(c: Context<{ Variables: AuthVariables }>): Promise<Response> {
  const user = c.get('user');
  const input = await parseUpdateProfileRequest(c);
  const profile = await updateProfile(user.id, input);
  return successResponse(c, toProfileResource(profile), 'Profile updated');
}

export async function handleLogout(c: Context<{ Variables: AuthVariables }>): Promise<Response> {
  const user = c.get('user');
  const accessToken = c.get('accessToken');
  await recordLogout(user.id, accessToken);
  return successResponse(c, null, 'Logged out');
}
