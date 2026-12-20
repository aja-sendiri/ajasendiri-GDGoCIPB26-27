import type { ContextStatusDto } from './context.dto.js';

export interface ContextResource {
  readonly status: 'ok';
  readonly service: string;
  readonly scope: string;
  readonly timestamp: string;
}

export function toContextResource(dto: ContextStatusDto): ContextResource {
  return {
    status: dto.status,
    service: dto.service,
    scope: dto.scope,
    timestamp: dto.timestamp,
  };
}
