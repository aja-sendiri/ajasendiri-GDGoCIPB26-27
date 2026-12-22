import { describe, expect, test } from 'bun:test';
import { app } from '../../src/app.js';
import { isDatabaseConfigured } from '../../src/config/env.js';

describe('health module', () => {
  test('isDatabaseConfigured validates postgres URIs safely', () => {
    expect(isDatabaseConfigured({})).toBe(false);
    expect(isDatabaseConfigured({ DATABASE_URL: '   ' })).toBe(false);
    expect(isDatabaseConfigured({ DATABASE_URL: 'not-a-uri' })).toBe(false);
    expect(isDatabaseConfigured({ DATABASE_URL: 'https://example.com/db' })).toBe(false);
    expect(isDatabaseConfigured({ DATABASE_URL: 'postgres://user:pass@localhost:5432/postgres' })).toBe(true);
    expect(isDatabaseConfigured({ DATABASE_URL: 'postgresql://user:pass@localhost:5432/postgres' })).toBe(true);
  });

  test('GET /api/health returns 200 envelope with liveness, uptime, and boolean readiness', async () => {
    const response = await app.request('/api/health');
    expect(response.status).toBe(200);

    const rawText = await response.text();
    const body: unknown = JSON.parse(rawText);

    expect(body).toMatchObject({
      success: true,
      message: 'Service healthy',
      data: {
        status: 'ok',
      },
    });

    if (typeof body !== 'object' || body === null || !('data' in body)) {
      throw new Error('Expected response body to include data');
    }

    const data = body.data;
    if (typeof data !== 'object' || data === null) {
      throw new Error('Expected data to be an object');
    }

    expect('uptimeSeconds' in data && typeof data.uptimeSeconds === 'number').toBe(true);
    if ('uptimeSeconds' in data && typeof data.uptimeSeconds === 'number') {
      expect(data.uptimeSeconds).toBeGreaterThanOrEqual(0);
    }

    expect('readiness' in data).toBe(true);
    if ('readiness' in data && typeof data.readiness === 'object' && data.readiness !== null) {
      expect(Object.keys(data.readiness).sort()).toEqual([
        'aiConfigured',
        'databaseConfigured',
        'supabaseConfigured',
      ]);
      expect('supabaseConfigured' in data.readiness && typeof data.readiness.supabaseConfigured).toBe(
        'boolean',
      );
      expect('databaseConfigured' in data.readiness && typeof data.readiness.databaseConfigured).toBe(
        'boolean',
      );
      expect('aiConfigured' in data.readiness && typeof data.readiness.aiConfigured).toBe('boolean');
    } else {
      throw new Error('Expected data.readiness to be an object');
    }

    expect(Object.keys(data).sort()).toEqual(['readiness', 'status', 'uptimeSeconds']);

    const forbiddenSubstrings = [
      'API_KEY',
      'SERVICE_ROLE',
      'DATABASE_URL',
      'ENCRYPTION_KEY',
      'AI_BASE_URL',
      'SUPABASE_URL',
      'postgres://',
      'postgresql://',
      'stack',
      'http://',
      'https://',
    ];
    for (const token of forbiddenSubstrings) {
      expect(rawText.includes(token)).toBe(false);
    }
  });
});
