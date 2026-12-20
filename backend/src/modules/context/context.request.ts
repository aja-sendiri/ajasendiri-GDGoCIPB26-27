import type { Context } from 'hono';
import { AppException } from '../../exceptions/app-exception.js';
import type { GetContextQueryDto } from './context.dto.js';

export function parseGetContextRequest(c: Context): GetContextQueryDto {
  const rawScope = c.req.query('scope');
  if (rawScope === undefined || rawScope.trim() === '') {
    return { scope: 'default' };
  }

  const trimmed = rawScope.trim();
  if (trimmed.length > 50) {
    throw new AppException(400, 'Query parameter "scope" must be at most 50 characters');
  }

  return { scope: trimmed };
}
