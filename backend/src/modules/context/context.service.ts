import type { ContextStatusDto, GetContextQueryDto } from './context.dto.js';

export function getContextStatus(input: GetContextQueryDto): ContextStatusDto {
  return {
    status: 'ok',
    service: 'artha-backend',
    scope: input.scope,
    timestamp: new Date().toISOString(),
  };
}
