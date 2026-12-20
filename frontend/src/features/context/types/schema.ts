import { isPlainObject } from '@/lib/api-client';

export interface ContextResource {
  readonly status: 'ok';
  readonly service: string;
  readonly scope: string;
  readonly timestamp: string;
}

export function isContextResource(value: unknown): value is ContextResource {
  if (!isPlainObject(value)) {
    return false;
  }

  return (
    Object.hasOwn(value, 'status') &&
    Object.hasOwn(value, 'service') &&
    Object.hasOwn(value, 'scope') &&
    Object.hasOwn(value, 'timestamp') &&
    value.status === 'ok' &&
    typeof value.service === 'string' &&
    typeof value.scope === 'string' &&
    typeof value.timestamp === 'string'
  );
}
