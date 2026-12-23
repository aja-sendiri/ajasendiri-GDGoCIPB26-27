import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
  ALLOWED_PAGE_LIMITS,
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  OTP_SESSION_EXPIRED_NOTICE,
  PENDING_OTP_STORAGE_KEY,
  PENDING_OTP_STORAGE_VERSION,
  PENDING_OTP_TTL_MS,
  authStepParser,
  clearPendingOtp,
  createEnumFilterParser,
  createLimitParser,
  createListQueryParsers,
  createSortByParser,
  defaultLimitParser,
  isValidUuidParam,
  normalizeUuidParam,
  pageParser,
  readPendingOtp,
  resolveAuthStepState,
  sanitizeSearchParam,
  savePendingOtp,
  searchQueryParser,
  sortOrderParser,
  useListQueryState,
  uuidParamParser,
  withPageReset,
  type StorageLike,
} from '../src/lib/url-state';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  readonly data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem(): string | null {
      throw new Error('storage blocked');
    },
    setItem(): void {
      throw new Error('storage blocked');
    },
    removeItem(): void {
      throw new Error('storage blocked');
    },
  };
}

describe('url-state parsers', () => {
  test('pageParser accepts positive integers and rejects invalid values', () => {
    expect(pageParser.parse('1')).toBe(1);
    expect(pageParser.parse('3')).toBe(3);
    expect(pageParser.parse(' 12 ')).toBe(12);
    expect(pageParser.parse('0')).toBeNull();
    expect(pageParser.parse('-2')).toBeNull();
    expect(pageParser.parse('abc')).toBeNull();
    expect(pageParser.parse('2.5')).toBeNull();
    expect(pageParser.parse('1e3')).toBeNull();
    expect(pageParser.parse('')).toBeNull();

    expect(pageParser.parseServerSide('0')).toBe(DEFAULT_PAGE);
    expect(pageParser.parseServerSide('-2')).toBe(DEFAULT_PAGE);
    expect(pageParser.parseServerSide('abc')).toBe(DEFAULT_PAGE);
    expect(pageParser.parseServerSide('2.5')).toBe(DEFAULT_PAGE);
    expect(pageParser.parseServerSide('4')).toBe(4);
    expect(pageParser.serialize(0)).toBe('1');
    expect(pageParser.serialize(Number.NaN)).toBe('1');
    expect(pageParser.serialize(5)).toBe('5');
  });

  test('createLimitParser whitelists allowed page sizes', () => {
    const parser = createLimitParser(ALLOWED_PAGE_LIMITS, DEFAULT_LIMIT);
    expect(parser.parse('20')).toBe(20);
    expect(parser.parse('50')).toBe(50);
    expect(parser.parse('100')).toBe(100);
    expect(parser.parse('10')).toBeNull();
    expect(parser.parse('0')).toBeNull();
    expect(parser.parse('-20')).toBeNull();
    expect(parser.parse('20.5')).toBeNull();
    expect(parser.parse('20px')).toBeNull();
    expect(parser.parse('abc')).toBeNull();
    expect(defaultLimitParser.parseServerSide('999')).toBe(DEFAULT_LIMIT);
    expect(parser.serialize(50)).toBe('50');
  });

  test('sortOrderParser, createSortByParser, and createEnumFilterParser enforce whitelists', () => {
    expect(sortOrderParser.parse('asc')).toBe('asc');
    expect(sortOrderParser.parse('desc')).toBe('desc');
    expect(sortOrderParser.parse('up')).toBeNull();
    expect(sortOrderParser.parseServerSide('invalid')).toBe('desc');

    const sortByParser = createSortByParser(['created_at', 'title'] as const, 'created_at');
    expect(sortByParser.parse('title')).toBe('title');
    expect(sortByParser.parse('drop_table')).toBeNull();
    expect(sortByParser.parseServerSide('unknown')).toBe('created_at');

    const statusFilter = createEnumFilterParser(['all', 'pending', 'approved'] as const, 'all');
    expect(statusFilter.parse('pending')).toBe('pending');
    expect(statusFilter.parse('deleted')).toBeNull();
    expect(statusFilter.parseServerSide('invalid')).toBe('all');
  });

  test('uuidParamParser validates UUID v1-v5 strictly and rejects XSS strings', () => {
    const v1 = '6BA7B810-9DAD-11D1-80B4-00C04FD430C8';
    const v4 = '550e8400-e29b-41d4-a716-446655440000';
    const v5 = '886313e1-3b8a-5372-9b90-0c9aee199e5d';

    expect(isValidUuidParam(v1)).toBe(true);
    expect(isValidUuidParam(v4)).toBe(true);
    expect(isValidUuidParam(v5)).toBe(true);
    expect(uuidParamParser.parse(v1)).toBe(v1.toLowerCase());
    expect(uuidParamParser.parse(` ${v4.toUpperCase()} `)).toBe(v4);
    expect(uuidParamParser.serialize(v1)).toBe(v1.toLowerCase());

    const invalidInputs = [
      '',
      'not-a-uuid',
      '00000000-0000-0000-0000-000000000000',
      '550e8400-e29b-61d4-a716-446655440000',
      '550e8400-e29b-41d4-0716-446655440000',
      '<script>alert(1)</script>',
      "' OR '1'='1",
      '550e8400e29b41d4a716446655440000',
    ];
    for (const invalid of invalidInputs) {
      expect(isValidUuidParam(invalid)).toBe(false);
      expect(uuidParamParser.parse(invalid)).toBeNull();
    }
    expect(uuidParamParser.serialize('<script>alert(1)</script>')).toBe('');
  });

  test('normalizeUuidParam normalizes valid UUIDs and returns null for invalid or missing values', () => {
    const v4 = '550e8400-e29b-41d4-a716-446655440000';
    expect(normalizeUuidParam(`  ${v4.toUpperCase()}  `)).toBe(v4);
    expect(normalizeUuidParam(null)).toBeNull();
    expect(normalizeUuidParam(undefined)).toBeNull();
    expect(normalizeUuidParam('')).toBeNull();
    expect(normalizeUuidParam('not-a-uuid')).toBeNull();
    expect(normalizeUuidParam('<script>alert(1)</script>')).toBeNull();
  });

  test('sanitizeSearchParam removes control characters and normalizes whitespace', () => {
    expect(sanitizeSearchParam('  kopi\u0000\u0007\tsusu\n\raren\u007f  ')).toBe('kopi susu aren');
    expect(sanitizeSearchParam('a'.repeat(150), 100)).toHaveLength(100);
    expect(sanitizeSearchParam('hello', 0)).toBe('');
    expect(searchQueryParser.parse('  inv\u0000-001   paid  ')).toBe('inv -001 paid');
    expect(searchQueryParser.serialize('  test\nquery ')).toBe('test query');
  });

  test('withPageReset resets page to 1 atomically', () => {
    expect(withPageReset({ q: 'faktur' })).toEqual({ q: 'faktur', page: 1 });
    expect(withPageReset({ sort: 'title', order: 'asc', page: 5 })).toEqual({
      sort: 'title',
      order: 'asc',
      page: 1,
    });
  });

  test('createListQueryParsers builds complete parser map with optional filters', () => {
    const parsers = createListQueryParsers({
      limits: ALLOWED_PAGE_LIMITS,
      defaultLimit: DEFAULT_LIMIT,
      sortFields: ['created_at', 'name'] as const,
      defaultSort: 'created_at',
      defaultOrder: 'asc',
      filters: {
        status: createEnumFilterParser(['all', 'open', 'closed'] as const, 'all'),
      },
    });

    expect(parsers.q.parseServerSide('  alpha  ')).toBe('alpha');
    expect(parsers.page.parseServerSide('0')).toBe(1);
    expect(parsers.limit.parseServerSide('50')).toBe(50);
    expect(parsers.sort.parseServerSide('name')).toBe('name');
    expect(parsers.order.parseServerSide('bad')).toBe('asc');
    expect(parsers.status.parseServerSide('open')).toBe('open');
  });

  test('authStepParser accepts only email and otp', () => {
    expect(authStepParser.parse('otp')).toBe('otp');
    expect(authStepParser.parse('email')).toBe('email');
    expect(authStepParser.parse('reset')).toBeNull();
    expect(authStepParser.parseServerSide('unknown')).toBe('email');
  });
});

describe('pending-otp-storage', () => {
  test('saves and reads valid pending OTP entry within TTL', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    const saved = savePendingOtp(' owner@artha.example ', '/approvals?tab=pending', now, storage);
    expect(saved).toEqual({
      version: PENDING_OTP_STORAGE_VERSION,
      email: 'owner@artha.example',
      expiresAt: now + PENDING_OTP_TTL_MS,
      nextPath: '/approvals?tab=pending',
    });

    const loaded = readPendingOtp(now + PENDING_OTP_TTL_MS - 1, storage);
    expect(loaded).toEqual(saved);
  });

  test('expires and removes pending OTP once TTL elapses', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    savePendingOtp('owner@artha.example', '/settings', now, storage);
    expect(readPendingOtp(now + PENDING_OTP_TTL_MS, storage)).toBeNull();
    expect(storage.data.has(PENDING_OTP_STORAGE_KEY)).toBe(false);
  });

  test('rejects and clears corrupt JSON, wrong version, and invalid fields', () => {
    const cases = [
      '{not-json',
      '[]',
      JSON.stringify({
        version: 99,
        email: 'owner@artha.example',
        expiresAt: 2_000_000_000_000,
        nextPath: '/',
      }),
      JSON.stringify({
        version: 1,
        email: 'not-an-email',
        expiresAt: 2_000_000_000_000,
        nextPath: '/',
      }),
      JSON.stringify({
        version: 1,
        email: 'owner@artha.example',
        expiresAt: 'soon',
        nextPath: '/',
      }),
    ];

    for (const raw of cases) {
      const storage = createMemoryStorage({ [PENDING_OTP_STORAGE_KEY]: raw });
      expect(readPendingOtp(1_700_000_000_000, storage)).toBeNull();
      expect(storage.data.has(PENDING_OTP_STORAGE_KEY)).toBe(false);
    }
  });

  test('sanitizes dangerous nextPath values on save and read', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    const savedExternal = savePendingOtp('owner@artha.example', 'https://evil.com/steal', now, storage);
    expect(savedExternal?.nextPath).toBe('/');

    storage.setItem(
      PENDING_OTP_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        email: 'owner@artha.example',
        expiresAt: now + 60_000,
        nextPath: '//evil.com/phish',
      }),
    );
    expect(readPendingOtp(now, storage)?.nextPath).toBe('/');
  });

  test('clearPendingOtp removes entry and invalid emails are not saved', () => {
    const storage = createMemoryStorage();
    expect(savePendingOtp('invalid-email', '/', 1_700_000_000_000, storage)).toBeNull();
    expect(storage.data.has(PENDING_OTP_STORAGE_KEY)).toBe(false);

    savePendingOtp('owner@artha.example', '/', 1_700_000_000_000, storage);
    expect(storage.data.has(PENDING_OTP_STORAGE_KEY)).toBe(true);
    clearPendingOtp(storage);
    expect(storage.data.has(PENDING_OTP_STORAGE_KEY)).toBe(false);
  });

  test('handles throwing storage safely without crashing', () => {
    const broken = createThrowingStorage();
    expect(savePendingOtp('owner@artha.example', '/', 1_700_000_000_000, broken)).toBeNull();
    expect(readPendingOtp(1_700_000_000_000, broken)).toBeNull();
    expect(() => clearPendingOtp(broken)).not.toThrow();
  });
});

describe('resolveAuthStepState', () => {
  const validPending = {
    version: PENDING_OTP_STORAGE_VERSION,
    email: 'owner@artha.example',
    expiresAt: 1_700_000_600_000,
    nextPath: '/settings',
  };

  test('shows otp step when url step is otp and pending entry is valid', () => {
    expect(resolveAuthStepState('otp', validPending)).toEqual({
      activeStep: 'otp',
      activeEmail: 'owner@artha.example',
      shouldClearStepParam: false,
      expiredNotice: null,
    });
  });

  test('falls back to email step and clears url param when pending entry is missing', () => {
    expect(resolveAuthStepState('otp', null)).toEqual({
      activeStep: 'email',
      activeEmail: '',
      shouldClearStepParam: true,
      expiredNotice: OTP_SESSION_EXPIRED_NOTICE,
    });
  });

  test('keeps otp step during same-tab flow when storage is blocked but local email is valid', () => {
    expect(resolveAuthStepState('otp', null, 'owner@artha.example')).toEqual({
      activeStep: 'otp',
      activeEmail: 'owner@artha.example',
      shouldClearStepParam: false,
      expiredNotice: null,
    });
  });

  test('stays on email step when url step is email', () => {
    expect(resolveAuthStepState('email', validPending)).toEqual({
      activeStep: 'email',
      activeEmail: '',
      shouldClearStepParam: false,
      expiredNotice: null,
    });
  });
});

describe('nuqs testing adapter integration in bun test', () => {
  test('hydrates useListQueryState from initial search params via renderToStaticMarkup', () => {
    const parsers = createListQueryParsers({
      limits: ALLOWED_PAGE_LIMITS,
      defaultLimit: DEFAULT_LIMIT,
      sortFields: ['created_at', 'title'] as const,
      defaultSort: 'created_at',
      filters: {
        status: createEnumFilterParser(['all', 'pending', 'approved'] as const, 'all'),
      },
    });

    function Probe() {
      const { state } = useListQueryState(parsers);
      return createElement('pre', null, JSON.stringify(state));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: '?q=%20%20kopi%20%20&page=3&limit=50&sort=title&order=asc&status=pending',
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;q&quot;:&quot;kopi&quot;');
    expect(html).toContain('&quot;page&quot;:3');
    expect(html).toContain('&quot;limit&quot;:50');
    expect(html).toContain('&quot;sort&quot;:&quot;title&quot;');
    expect(html).toContain('&quot;order&quot;:&quot;asc&quot;');
    expect(html).toContain('&quot;status&quot;:&quot;pending&quot;');
  });

  test('falls back to defaults for invalid search params', () => {
    const parsers = createListQueryParsers({
      limits: ALLOWED_PAGE_LIMITS,
      defaultLimit: DEFAULT_LIMIT,
      sortFields: ['created_at', 'title'] as const,
      defaultSort: 'created_at',
      filters: {
        status: createEnumFilterParser(['all', 'pending', 'approved'] as const, 'all'),
      },
    });

    function Probe() {
      const { state } = useListQueryState(parsers);
      return createElement('pre', null, JSON.stringify(state));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: '?page=-5&limit=999&sort=evil&order=sideways&status=hacked',
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;page&quot;:1');
    expect(html).toContain('&quot;limit&quot;:20');
    expect(html).toContain('&quot;sort&quot;:&quot;created_at&quot;');
    expect(html).toContain('&quot;order&quot;:&quot;desc&quot;');
    expect(html).toContain('&quot;status&quot;:&quot;all&quot;');
  });
});
