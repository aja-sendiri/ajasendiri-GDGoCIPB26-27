import { z } from 'zod';

export const timestampSchema = z.union([z.string(), z.date()]).transform((value) =>
  value instanceof Date ? value.toISOString() : value,
);

export const nullableTimestampSchema = z
  .union([z.string(), z.date()])
  .nullable()
  .transform((value) => (value instanceof Date ? value.toISOString() : value));

export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  return (
    ('code' in error && error.code === '23505') ||
    ('errno' in error && error.errno === '23505')
  );
}

export type PostgresUrlParseResult =
  | { readonly ok: true; readonly url: string; readonly parsed: URL }
  | { readonly ok: false; readonly reason: 'missing' | 'invalid' | 'protocol' };

export function parsePostgresUrl(rawUrl: string | undefined): PostgresUrlParseResult {
  const trimmed = rawUrl?.trim() ?? '';
  if (trimmed === '') {
    return { ok: false, reason: 'missing' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return { ok: false, reason: 'protocol' };
  }

  return { ok: true, url: trimmed, parsed };
}
