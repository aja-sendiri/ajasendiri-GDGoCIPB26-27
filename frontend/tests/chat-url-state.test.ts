import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useQueryState } from 'nuqs';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
  chatConversationParser,
  resolveConversationParamState,
} from '@/features/chat/hooks/chat-url-state';
import {
  normalizeUuidParam,
  sanitizeSearchParam,
} from '@/lib/url-state';

const SAMPLE_UUID_LOWER = '11111111-1111-4111-8111-111111111111';
const SAMPLE_UUID_UPPER = SAMPLE_UUID_LOWER.toUpperCase();

describe('chat url-state parsers and sanitization', () => {
  test('parses valid UUIDs with push history and rejects malformed values', () => {
    expect(chatConversationParser.history).toBe('push');
    expect(chatConversationParser.parse(SAMPLE_UUID_LOWER)).toBe(SAMPLE_UUID_LOWER);
    expect(chatConversationParser.parse(SAMPLE_UUID_UPPER)).toBe(SAMPLE_UUID_LOWER);
    expect(chatConversationParser.parse(`  ${SAMPLE_UUID_UPPER}  `)).toBe(
      SAMPLE_UUID_LOWER,
    );
    expect(chatConversationParser.parse('not-a-uuid')).toBeNull();
    expect(chatConversationParser.parse('')).toBeNull();
    expect(chatConversationParser.parse('00000000-0000-0000-0000-000000000000')).toBeNull();
    expect(chatConversationParser.serialize(SAMPLE_UUID_UPPER)).toBe(SAMPLE_UUID_LOWER);
    expect(chatConversationParser.serialize('invalid')).toBe('');
  });

  test('normalizes UUID params strictly for versions 1 through 5', () => {
    expect(normalizeUuidParam('  12345678-1234-1234-8234-123456789ABC ')).toBe(
      '12345678-1234-1234-8234-123456789abc',
    );
    expect(normalizeUuidParam('12345678-1234-5234-b234-123456789abc')).toBe(
      '12345678-1234-5234-b234-123456789abc',
    );
    expect(normalizeUuidParam('12345678-1234-6234-8234-123456789abc')).toBeNull();
    expect(normalizeUuidParam('12345678-1234-4234-0234-123456789abc')).toBeNull();
    expect(normalizeUuidParam(null)).toBeNull();
    expect(normalizeUuidParam(undefined)).toBeNull();
    expect(normalizeUuidParam('   ')).toBeNull();
  });

  test('sanitizes search params by stripping control characters and clamping length', () => {
    expect(sanitizeSearchParam('  kopi\u0000\n\tarabika  ')).toBe('kopi arabika');
    expect(sanitizeSearchParam('a'.repeat(150))).toHaveLength(100);
    expect(sanitizeSearchParam('halo dunia', 4)).toBe('halo');
    expect(sanitizeSearchParam('halo dunia', 0)).toBe('');
    expect(sanitizeSearchParam('halo dunia', -5)).toBe('');
    expect(sanitizeSearchParam('halo\u007fdunia')).toBe('halo dunia');
  });

  test('distinguishes empty, valid, and invalid raw ?c= query params', () => {
    expect(resolveConversationParamState(null, null)).toEqual({
      hasConversationParam: false,
      validConversationId: null,
      isInvalidConversationParam: false,
    });
    expect(resolveConversationParamState(null, '   ')).toEqual({
      hasConversationParam: false,
      validConversationId: null,
      isInvalidConversationParam: false,
    });
    expect(resolveConversationParamState(null, 'invalid-id')).toEqual({
      hasConversationParam: true,
      validConversationId: null,
      isInvalidConversationParam: true,
    });
    expect(resolveConversationParamState('not-a-uuid', 'not-a-uuid')).toEqual({
      hasConversationParam: true,
      validConversationId: null,
      isInvalidConversationParam: true,
    });
    expect(resolveConversationParamState(SAMPLE_UUID_UPPER, SAMPLE_UUID_UPPER)).toEqual({
      hasConversationParam: true,
      validConversationId: SAMPLE_UUID_LOWER,
      isInvalidConversationParam: false,
    });
  });
});

describe('chat url-state nuqs hydration and workspace reset behavior', () => {
  test('hydrates valid ?c=<uuid> into normalized lowercase via nuqs adapter', () => {
    function Probe() {
      const [conversationId] = useQueryState('c', chatConversationParser);
      return createElement('pre', null, JSON.stringify({ conversationId }));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: `?c=${SAMPLE_UUID_UPPER}`,
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain(`&quot;conversationId&quot;:&quot;${SAMPLE_UUID_LOWER}&quot;`);
  });

  test('clears invalid ?c= param to null during nuqs hydration', () => {
    function Probe() {
      const [conversationId] = useQueryState('c', chatConversationParser);
      return createElement('pre', null, JSON.stringify({ conversationId }));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: '?c=../../etc/passwd',
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;conversationId&quot;:null');
  });

  test('clears conversation id cleanly when workspace resets to empty query', () => {
    function Probe() {
      const [conversationId] = useQueryState('c', chatConversationParser);
      const state = resolveConversationParamState(conversationId, null);
      return createElement('pre', null, JSON.stringify(state));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: '',
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;hasConversationParam&quot;:false');
    expect(html).toContain('&quot;validConversationId&quot;:null');
    expect(html).toContain('&quot;isInvalidConversationParam&quot;:false');
  });
});
