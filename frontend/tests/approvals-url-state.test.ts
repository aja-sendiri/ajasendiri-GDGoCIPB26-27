import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useQueryState, useQueryStates } from 'nuqs';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import { withPageReset } from '../src/lib/url-state';
import {
  buildApprovalsQueryKey,
  resolveApprovalsViewStatus,
} from '../src/features/approvals/hooks/approvals-state';
import { ApprovalPagination } from '../src/features/approvals/components/approval-pagination';
import { ApprovalToolbar } from '../src/features/approvals/components/approval-toolbar';
import { ApprovalListOutOfRange } from '../src/features/approvals/components/approval-list-states';
import {
  APPROVAL_PAGE_LIMITS,
  DEFAULT_APPROVAL_ACTION_TYPE,
  DEFAULT_APPROVAL_LIMIT,
  DEFAULT_APPROVAL_STATUS,
  MAX_APPROVALS_OFFSET,
  approvalsDraftParser,
  approvalsLimitParser,
  approvalsListParsers,
  approvalsStatusParser,
  approvalsTypeParser,
  areApprovalsListQueriesEqual,
  buildResetFiltersPatch,
  clampApprovalsPage,
  computeApprovalsOffset,
  computeApprovalsRange,
  computeApprovalsReachableTotalPages,
  computeApprovalsTotalPages,
  computeMaxApprovalsPage,
  isApprovalsPageOutOfRange,
  resolveDraftParamState,
} from '../src/features/approvals/hooks/approvals-url-state';

const SAMPLE_UUID_LOWER = '11111111-1111-4111-8111-111111111111';
const SAMPLE_UUID_UPPER = '11111111-1111-4111-8111-111111111111'.toUpperCase();

describe('approvals url-state parsers', () => {
  test('enforces whitelisted status, type, limit, and default values', () => {
    expect(APPROVAL_PAGE_LIMITS).toEqual([20, 50, 100]);
    expect(DEFAULT_APPROVAL_LIMIT).toBe(50);
    expect(DEFAULT_APPROVAL_STATUS).toBe('pending_review');
    expect(DEFAULT_APPROVAL_ACTION_TYPE).toBe('all');

    expect(approvalsStatusParser.parse('failed')).toBe('failed');
    expect(approvalsStatusParser.parse('executing')).toBe('executing');
    expect(approvalsStatusParser.parse('deleted')).toBeNull();
    expect(approvalsStatusParser.parseServerSide('invalid')).toBe('pending_review');

    expect(approvalsTypeParser.parse('record_purchase')).toBe('record_purchase');
    expect(approvalsTypeParser.parse('all')).toBe('all');
    expect(approvalsTypeParser.parse('drop_table')).toBeNull();
    expect(approvalsTypeParser.parseServerSide('evil')).toBe('all');

    expect(approvalsLimitParser.parse('20')).toBe(20);
    expect(approvalsLimitParser.parse('50')).toBe(50);
    expect(approvalsLimitParser.parse('100')).toBe(100);
    expect(approvalsLimitParser.parse('15')).toBeNull();
    expect(approvalsLimitParser.parseServerSide('999')).toBe(50);

    expect(approvalsDraftParser.parse(SAMPLE_UUID_UPPER)).toBe(SAMPLE_UUID_LOWER);
    expect(approvalsDraftParser.parse('not-a-uuid')).toBeNull();
    expect(approvalsDraftParser.history).toBe('push');
  });

  test('computes max page, clamps offset at 10000, and calculates ranges safely', () => {
    expect(computeMaxApprovalsPage(20)).toBe(501);
    expect(computeMaxApprovalsPage(50)).toBe(201);
    expect(computeMaxApprovalsPage(100)).toBe(101);

    expect(clampApprovalsPage(0, 50)).toBe(1);
    expect(clampApprovalsPage(-3, 50)).toBe(1);
    expect(clampApprovalsPage(Number.NaN, 50)).toBe(1);
    expect(clampApprovalsPage(999, 50)).toBe(201);
    expect(clampApprovalsPage(999, 100)).toBe(101);

    expect(computeApprovalsOffset(1, 50)).toBe(0);
    expect(computeApprovalsOffset(2, 20)).toBe(20);
    expect(computeApprovalsOffset(3, 50)).toBe(100);
    expect(computeApprovalsOffset(999, 50)).toBe(MAX_APPROVALS_OFFSET);
    expect(computeApprovalsOffset(999, 20)).toBe(MAX_APPROVALS_OFFSET);

    expect(computeApprovalsTotalPages(0, 50)).toBe(0);
    expect(computeApprovalsTotalPages(120, 50)).toBe(3);
    expect(computeApprovalsTotalPages(50, 50)).toBe(1);
    expect(computeApprovalsReachableTotalPages(20_000, 50)).toBe(201);

    expect(computeApprovalsRange(0, 1, 50)).toBeNull();
    expect(computeApprovalsRange(120, 1, 50)).toEqual({ start: 1, end: 50 });
    expect(computeApprovalsRange(120, 3, 50)).toEqual({ start: 101, end: 120 });
    expect(computeApprovalsRange(30, 99, 50)).toBeNull();

    expect(isApprovalsPageOutOfRange(0, 1, 50)).toBe(false);
    expect(isApprovalsPageOutOfRange(30, 1, 50)).toBe(false);
    expect(isApprovalsPageOutOfRange(30, 2, 50)).toBe(true);
  });

  test('resets filters atomically without removing status or draft and detects equality', () => {
    expect(buildResetFiltersPatch()).toEqual({
      type: 'all',
      q: '',
      page: 1,
    });
    expect(withPageReset({ status: 'failed' })).toEqual({
      status: 'failed',
      page: 1,
    });

    const baseQuery = {
      status: 'pending_review' as const,
      actionType: 'all' as const,
      searchQuery: '',
      limit: 50 as const,
      offset: 0,
    };
    expect(areApprovalsListQueriesEqual(baseQuery, { ...baseQuery })).toBe(true);
    expect(areApprovalsListQueriesEqual(baseQuery, { ...baseQuery, offset: 50 })).toBe(false);
    expect(areApprovalsListQueriesEqual(null, baseQuery)).toBe(false);
    expect(areApprovalsListQueriesEqual(null, null)).toBe(true);
  });

  test('distinguishes empty, valid, and invalid raw draft query params', () => {
    expect(resolveDraftParamState(null, null)).toEqual({
      hasDraftParam: false,
      validDraftId: null,
      isInvalidDraftParam: false,
    });
    expect(resolveDraftParamState(null, '   ')).toEqual({
      hasDraftParam: false,
      validDraftId: null,
      isInvalidDraftParam: false,
    });
    expect(resolveDraftParamState(null, 'invalid-draft-id')).toEqual({
      hasDraftParam: true,
      validDraftId: null,
      isInvalidDraftParam: true,
    });
    expect(resolveDraftParamState(SAMPLE_UUID_LOWER, SAMPLE_UUID_UPPER)).toEqual({
      hasDraftParam: true,
      validDraftId: SAMPLE_UUID_LOWER,
      isInvalidDraftParam: false,
    });
  });
});

describe('approvals url-state nuqs hydration & pagination ui', () => {
  test('hydrates approvals query states and draft param via withNuqsTestingAdapter', () => {
    function Probe() {
      const [list] = useQueryStates(approvalsListParsers);
      const [draft] = useQueryState('draft', approvalsDraftParser);
      return createElement('pre', null, JSON.stringify({ ...list, draft }));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: `?status=failed&type=record_purchase&q=%20kopi%20&page=2&limit=20&draft=${SAMPLE_UUID_UPPER}`,
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;status&quot;:&quot;failed&quot;');
    expect(html).toContain('&quot;type&quot;:&quot;record_purchase&quot;');
    expect(html).toContain('&quot;q&quot;:&quot;kopi&quot;');
    expect(html).toContain('&quot;page&quot;:2');
    expect(html).toContain('&quot;limit&quot;:20');
    expect(html).toContain(`&quot;draft&quot;:&quot;${SAMPLE_UUID_LOWER}&quot;`);
  });

  test('falls back to safe defaults for invalid approvals URL params', () => {
    function Probe() {
      const [list] = useQueryStates(approvalsListParsers);
      const [draft] = useQueryState('draft', approvalsDraftParser);
      return createElement('pre', null, JSON.stringify({ ...list, draft }));
    }

    const Wrapper = withNuqsTestingAdapter({
      searchParams: '?status=hacked&type=evil&page=-9&limit=999&draft=not-a-uuid',
    });

    const html = renderToStaticMarkup(createElement(Wrapper, null, createElement(Probe)));
    expect(html).toContain('&quot;status&quot;:&quot;pending_review&quot;');
    expect(html).toContain('&quot;type&quot;:&quot;all&quot;');
    expect(html).toContain('&quot;page&quot;:1');
    expect(html).toContain('&quot;limit&quot;:50');
    expect(html).toContain('&quot;draft&quot;:null');
  });

  test('renders ApprovalPagination cleanly and hides it when total is 0 or out of range', () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(ApprovalPagination, {
        total: 0,
        page: 1,
        limit: 50,
        onPageChange: () => {},
        onLimitChange: () => {},
      }),
    );
    expect(emptyHtml).toBe('');

    const outOfRangeHtml = renderToStaticMarkup(
      createElement(ApprovalPagination, {
        total: 30,
        page: 99,
        limit: 50,
        onPageChange: () => {},
        onLimitChange: () => {},
      }),
    );
    expect(outOfRangeHtml).toBe('');

    const html = renderToStaticMarkup(
      createElement(ApprovalPagination, {
        total: 120,
        page: 1,
        limit: 50,
        onPageChange: () => {},
        onLimitChange: () => {},
      }),
    );
    expect(html).toContain('Menampilkan ');
    expect(html).toContain('whitespace-nowrap');
    expect(html).toContain('lg:flex-row');
    expect(html).not.toContain('md:flex-row');
    expect(html).not.toMatch(/<select(?![^>]*aria-hidden="true")/);
    expect(html).toContain('data-slot="select-trigger"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('1-50');
    expect(html).toContain('120');
    expect(html).toContain('50 per halaman');
    expect(html).toContain('Sebelumnya');
    expect(html).toContain('Berikutnya');

    const toolbarHtml = renderToStaticMarkup(
      createElement(ApprovalToolbar, {
        actionTypeFilter: 'all',
        onActionTypeFilterChange: () => {},
        searchQuery: '',
        onSearchQueryChange: () => {},
      }),
    );
    expect(toolbarHtml).not.toMatch(/<select(?![^>]*aria-hidden="true")/);
    expect(toolbarHtml).toContain('data-slot="select-trigger"');
    expect(toolbarHtml).toContain('role="combobox"');
    expect(toolbarHtml).toContain('aria-label="Filter tipe aksi"');
    expect(toolbarHtml).toContain('Semua tipe aksi');

    const lastPageCardHtml = renderToStaticMarkup(
      createElement(ApprovalListOutOfRange, {
        page: 99,
        totalPages: 3,
        maxReachablePage: 3,
        onPageChange: () => {},
      }),
    );
    expect(lastPageCardHtml).toContain('Halaman tidak tersedia');
    expect(lastPageCardHtml).toContain('Ke halaman terakhir (3)');
    expect(lastPageCardHtml).toContain('Kembali ke halaman 1');
  });

  test('returns loading status when active query key changes and preserves status on same-key refresh', () => {
    const wsId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const pendingKey = buildApprovalsQueryKey(wsId, 'pending_review', 'all', '', 50, 0);
    const failedKey = buildApprovalsQueryKey(wsId, 'failed', 'all', '', 50, 0);
    const pageTwoKey = buildApprovalsQueryKey(wsId, 'pending_review', 'all', '', 50, 50);

    expect(buildApprovalsQueryKey(null, 'pending_review', 'all', '', 50, 0)).toBeNull();
    expect(pendingKey).not.toBe(failedKey);
    expect(pendingKey).not.toBe(pageTwoKey);

    expect(
      resolveApprovalsViewStatus('empty', pendingKey, failedKey, false, null, wsId),
    ).toBe('loading');
    expect(
      resolveApprovalsViewStatus('success', pendingKey, pageTwoKey, false, null, wsId),
    ).toBe('loading');
    expect(
      resolveApprovalsViewStatus('success', pendingKey, pendingKey, true, null, wsId),
    ).toBe('loading');
    expect(
      resolveApprovalsViewStatus('success', pendingKey, pendingKey, false, null, wsId),
    ).toBe('success');
    expect(
      resolveApprovalsViewStatus('empty', failedKey, failedKey, false, null, wsId),
    ).toBe('empty');
    expect(
      resolveApprovalsViewStatus('error', failedKey, failedKey, false, null, wsId),
    ).toBe('error');
    expect(
      resolveApprovalsViewStatus('loading', null, null, false, 'Workspace error', null),
    ).toBe('error');
    expect(
      resolveApprovalsViewStatus('loading', null, null, false, null, null),
    ).toBe('loading');
  });
});
