import { describe, expect, test } from 'bun:test';
import {
  isUniqueViolation,
  nullableTimestampSchema,
  parsePostgresUrl,
  timestampSchema,
} from '../../src/lib/db-helpers.js';

describe('db-helpers', () => {
  test('timestampSchema normalizes Date and string values', () => {
    const date = new Date('2026-12-22T01:02:03.000Z');
    expect(timestampSchema.parse(date)).toBe('2026-12-22T01:02:03.000Z');
    expect(timestampSchema.parse('2026-12-22T01:02:03.000Z')).toBe('2026-12-22T01:02:03.000Z');
    expect(nullableTimestampSchema.parse(null)).toBeNull();
    expect(nullableTimestampSchema.parse(date)).toBe('2026-12-22T01:02:03.000Z');
  });

  test('isUniqueViolation detects postgres code and errno 23505', () => {
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ errno: '23505' })).toBe(true);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation('23505')).toBe(false);
  });

  test('parsePostgresUrl accepts postgres URIs and classifies failures', () => {
    const valid = parsePostgresUrl('  postgresql://user:pass@localhost:5432/artha  ');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.url).toBe('postgresql://user:pass@localhost:5432/artha');
      expect(valid.parsed.hostname).toBe('localhost');
    }

    const shortProto = parsePostgresUrl('postgres://localhost:5432/artha');
    expect(shortProto.ok).toBe(true);

    expect(parsePostgresUrl(undefined)).toEqual({ ok: false, reason: 'missing' });
    expect(parsePostgresUrl('   ')).toEqual({ ok: false, reason: 'missing' });
    expect(parsePostgresUrl('not-a-url')).toEqual({ ok: false, reason: 'invalid' });
    expect(parsePostgresUrl('https://localhost:5432/artha')).toEqual({
      ok: false,
      reason: 'protocol',
    });
  });
});
