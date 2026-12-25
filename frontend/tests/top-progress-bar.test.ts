import { beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { TopProgressBar } from '@/components/custom/top-progress-bar';
import { apiRequest } from '@/lib/api-client';
import {
  beginApiRequest,
  endApiRequest,
  getActiveApiRequestCount,
  resetApiProgressForTests,
  subscribeApiRequestCount,
} from '@/lib/api-progress';

const GLOBAL_CSS_PATH = resolve(import.meta.dir, '../src/global.css');

describe('api-progress tracker', () => {
  beforeEach(() => {
    resetApiProgressForTests();
  });

  test('increments and decrements active count without ever going negative', () => {
    expect(getActiveApiRequestCount()).toBe(0);

    endApiRequest();
    expect(getActiveApiRequestCount()).toBe(0);

    beginApiRequest();
    beginApiRequest();
    expect(getActiveApiRequestCount()).toBe(2);

    endApiRequest();
    expect(getActiveApiRequestCount()).toBe(1);

    endApiRequest();
    endApiRequest();
    expect(getActiveApiRequestCount()).toBe(0);
  });

  test('notifies subscribers and stops after unsubscribe', () => {
    const firstEvents: number[] = [];
    const secondEvents: number[] = [];

    const unsubscribeFirst = subscribeApiRequestCount((count) => {
      firstEvents.push(count);
    });
    const unsubscribeSecond = subscribeApiRequestCount((count) => {
      secondEvents.push(count);
    });

    beginApiRequest();
    unsubscribeFirst();
    beginApiRequest();
    endApiRequest();
    endApiRequest();
    endApiRequest();
    unsubscribeSecond();

    expect(firstEvents).toEqual([1]);
    expect(secondEvents).toEqual([1, 2, 1, 0]);
  });

  test('tracks non-silent apiRequest calls and ignores silent requests', async () => {
    const originalFetch = globalThis.fetch;
    const events: number[] = [];
    const unsubscribe = subscribeApiRequestCount((count) => {
      events.push(count);
    });

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: true, message: 'ok', data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    try {
      const isOkPayload = (data: unknown): data is { ok: boolean } =>
        typeof data === 'object' && data !== null && 'ok' in data && data.ok === true;

      await apiRequest('/api/health', isOkPayload, { silent: true });
      expect(events).toEqual([]);

      await apiRequest('/api/health', isOkPayload);
      expect(events).toEqual([1, 0]);
      expect(getActiveApiRequestCount()).toBe(0);
    } finally {
      unsubscribe();
      globalThis.fetch = originalFetch;
    }
  });

  test('decrements active count when a non-silent request rejects', async () => {
    const originalFetch = globalThis.fetch;
    const events: number[] = [];
    const unsubscribe = subscribeApiRequestCount((count) => {
      events.push(count);
    });

    globalThis.fetch = (async () => {
      throw new Error('network down');
    }) as typeof fetch;

    try {
      const isAnyObj = (data: unknown): data is Record<string, unknown> =>
        typeof data === 'object' && data !== null;

      await expect(apiRequest('/api/health', isAnyObj)).rejects.toThrow('network down');
      expect(events).toEqual([1, 0]);
      expect(getActiveApiRequestCount()).toBe(0);
    } finally {
      unsubscribe();
      globalThis.fetch = originalFetch;
    }
  });
});

describe('TopProgressBar and primary brand polish', () => {
  test('renders accessible idle progressbar with primary GPU styling', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/dashboard'] }, createElement(TopProgressBar)),
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain('data-slot="top-progress-bar"');
    expect(html).toContain('data-state="idle"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('bg-primary');
    expect(html).toContain('origin-left');
    expect(html).toContain('transform-gpu');
    expect(html).toContain('motion-reduce:transition-none');
    expect(html).toContain('scaleX(0)');
  });

  test('uses primary color on AuthLoadingCard spinner', () => {
    const html = renderToStaticMarkup(createElement(AuthLoadingCard));

    expect(html).toContain('text-primary');
    expect(html).not.toContain('text-muted-foreground');
  });

  test('defines primary selection, inverted primary-surface selection, caret-color, and accent-color in global.css', () => {
    const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');

    expect(css).toContain('accent-color: var(--primary);');
    expect(css).toContain('caret-color: var(--primary);');
    expect(css).toContain('::selection');
    expect(css).toContain('::-moz-selection');
    expect(css).toContain('background-color: var(--primary);');
    expect(css).toContain('color: var(--primary-foreground);');
    expect(css).toContain('.bg-primary::selection');
    expect(css).toContain('[data-slot="sidebar-menu-button"][data-active="true"]::selection');
    expect(css).toContain('[data-slot="bubble"][data-variant="default"]::selection');
    expect(css).toContain('[data-slot="badge"][data-variant="default"]::selection');
    expect(css).toContain('background-color: var(--primary-foreground);');
    expect(css).toContain('color: var(--primary);');
    expect(css).toContain('[data-slot="code-block"] ::selection');
    expect(css).toContain('.bricka-input::selection');
  });
});
