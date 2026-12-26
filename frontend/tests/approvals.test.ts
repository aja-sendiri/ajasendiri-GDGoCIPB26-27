import { afterEach, describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApprovalCard } from '../src/features/approvals/components/approval-card';
import { ApprovalListLoading } from '../src/features/approvals/components/approval-list-states';
import { ApprovalPayloadPreview } from '../src/features/approvals/components/approval-payload-preview';
import { ApprovalToolbar } from '../src/features/approvals/components/approval-toolbar';
import { WORKSPACE_HEADER_NAME } from '../src/lib/api-client';
import {
  buildDecisionBody,
  decideApproval,
} from '../src/features/approvals/api/decideApproval';
import {
  buildApprovalsQueryString,
  getApprovals,
} from '../src/features/approvals/api/getApprovals';
import { getApprovalById } from '../src/features/approvals/api/getApprovalById';
import { retryApproval } from '../src/features/approvals/api/retryApproval';
import {
  formatRupiahId,
  isValidDraftUuid,
  parsePayloadPreview,
} from '../src/features/approvals/utils/approval-formatters';
import {
  buildApprovalsRealtimeFilter,
  createDebouncedNotifier,
  shouldPollApprovals,
} from '../src/features/approvals/hooks/useApprovalsRealtime';
import {
  applyDraftTransitionToSnapshot,
  resolveDecisionSubmitBehavior,
  resolveShouldClearRejectReason,
} from '../src/features/approvals/hooks/approval-actions';
import {
  resolveApprovalTabCounts,
  resolveApprovalsForWorkspace,
  shouldApplyApprovalsResponse,
} from '../src/features/approvals/hooks/approvals-state';
import {
  formatAuditEventLabel,
  formatFileSizeId,
  getSafeSignedFileUrl,
} from '../src/features/approvals/utils/approval-detail-helpers';
import {
  actionDraftDetailSchema,
  approvalsResponseSchema,
  type ActionDraft,
  type ApprovalsMeta,
} from '../src/features/approvals/types/schema';

const WS_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const SAMPLE_DRAFT: ActionDraft = {
  id: '11111111-1111-4111-8111-111111111111',
  action_type: 'purchase_order_draft',
  action_label: 'Draf pesanan (PO)',
  title: 'PO Arabika',
  summary: null,
  confidence_score: 90,
  total_amount: 500000,
  details: [],
  status: 'pending_review',
  duplicate_warning: null,
  created_at: '2026-12-22T07:00:00.000Z',
};

const SAMPLE_META: ApprovalsMeta = {
  total: 1,
  limit: 50,
  offset: 0,
  counts: {
    pending_review: 7,
    approved: 2,
    executing: 1,
    executed: 4,
    failed: 3,
    rejected: 1,
    total: 18,
  },
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('approvals workspace scoping', () => {
  test('resets stale items, meta, and errors when activeWorkspaceId changes or is null', () => {
    const wsAState = {
      workspaceId: WS_A,
      status: 'success' as const,
      items: [SAMPLE_DRAFT],
      meta: SAMPLE_META,
      errorMessage: null,
      isRefreshing: false,
    };

    expect(resolveApprovalsForWorkspace(wsAState, null)).toEqual({
      status: 'loading',
      items: [],
      meta: null,
      errorMessage: null,
      isRefreshing: false,
    });
    expect(
      resolveApprovalsForWorkspace(wsAState, null, 'Gagal memuat daftar workspace.'),
    ).toEqual({
      status: 'error',
      items: [],
      meta: null,
      errorMessage: 'Gagal memuat daftar workspace.',
      isRefreshing: false,
    });
    expect(resolveApprovalsForWorkspace(wsAState, WS_B)).toEqual({
      status: 'loading',
      items: [],
      meta: null,
      errorMessage: null,
      isRefreshing: false,
    });
    const resolvedWsA = resolveApprovalsForWorkspace(wsAState, WS_A);
    expect(resolvedWsA.items).toEqual([SAMPLE_DRAFT]);
    expect(resolvedWsA.meta).toEqual(SAMPLE_META);
  });

  test('ignores stale or aborted responses from a previous workspace', () => {
    expect(shouldApplyApprovalsResponse(2, 2, WS_B, WS_B, false)).toBe(true);
    expect(shouldApplyApprovalsResponse(1, 2, WS_A, WS_B, false)).toBe(false);
    expect(shouldApplyApprovalsResponse(2, 2, WS_A, WS_B, false)).toBe(false);
    expect(shouldApplyApprovalsResponse(2, 2, WS_B, WS_B, true)).toBe(false);
  });

  test('parses executing status and additive fields while preserving backward compatibility', () => {
    const withExecuting = approvalsResponseSchema.safeParse({
      items: [
        {
          ...SAMPLE_DRAFT,
          status: 'executing',
          reviewed_at: '2026-12-23T01:00:00.000Z',
          executed_at: null,
          rejection_reason: null,
          execution_error: null,
          retry_count: 1,
          contact_id: null,
          context_file_id: null,
          agent_run_id: null,
          risk_level: 'medium',
          payload: { reference_no: 'PO-1' },
        },
      ],
      meta: SAMPLE_META,
    });
    expect(withExecuting.success).toBe(true);

    const legacyWithoutMeta = approvalsResponseSchema.safeParse({
      items: [SAMPLE_DRAFT],
    });
    expect(legacyWithoutMeta.success).toBe(true);
  });

  test('resolveApprovalTabCounts prefers backend meta.counts and falls back cleanly', () => {
    expect(resolveApprovalTabCounts([SAMPLE_DRAFT], SAMPLE_META)).toEqual(SAMPLE_META.counts);
    expect(
      resolveApprovalTabCounts(
        [
          { ...SAMPLE_DRAFT, id: '1', status: 'pending_review' },
          { ...SAMPLE_DRAFT, id: '2', status: 'executing' },
          { ...SAMPLE_DRAFT, id: '3', status: 'failed' },
          { ...SAMPLE_DRAFT, id: '4', status: 'rejected' },
        ],
        null,
      ),
    ).toEqual({
      pending_review: 1,
      approved: 0,
      executing: 1,
      executed: 0,
      failed: 1,
      rejected: 1,
      total: 4,
    });
  });

  test('getApprovals and decideApproval send explicit X-Workspace-Id header and query filters', async () => {
    const capturedHeaders: Array<string | null> = [];
    const capturedUrls: string[] = [];
    globalThis.fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeaders.push(headers.get(WORKSPACE_HEADER_NAME));
      const url = String(input);
      capturedUrls.push(url);
      if (url.includes('/decision')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: { ...SAMPLE_DRAFT, status: 'approved' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: { items: [SAMPLE_DRAFT], meta: SAMPLE_META },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    expect(
      buildApprovalsQueryString({
        status: 'failed',
        action_type: 'record_sale',
        q: '  kopi  ',
        limit: 20,
        offset: 40,
      }),
    ).toBe('?status=failed&action_type=record_sale&q=kopi&limit=20&offset=40');

    const controller = new AbortController();
    const res = await getApprovals(controller.signal, WS_A, {
      status: 'executing',
      action_type: 'purchase_order_draft',
      q: 'Arabika',
    });
    expect(res.meta?.counts.pending_review).toBe(7);

    await decideApproval(SAMPLE_DRAFT.id, 'approve', controller.signal, WS_B);

    expect(capturedHeaders).toEqual([WS_A, WS_B]);
    expect(capturedUrls[0]).toContain(
      '/api/approvals?status=executing&action_type=purchase_order_draft&q=Arabika',
    );
  });

  test('buildDecisionBody and applyDraftTransitionToSnapshot handle rejection_reason and counts', async () => {
    expect(buildDecisionBody('reject', '   ')).toBe(JSON.stringify({ decision: 'reject' }));
    expect(buildDecisionBody('reject', '  Stok cukup  ')).toBe(
      JSON.stringify({ decision: 'reject', decision_note: 'Stok cukup' }),
    );

    const capturedBodies: string[] = [];
    globalThis.fetch = async (_input, init) => {
      capturedBodies.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: {
            ...SAMPLE_DRAFT,
            status: 'rejected',
            rejection_reason: 'Stok cukup',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const updated = await decideApproval(
      SAMPLE_DRAFT.id,
      'reject',
      undefined,
      WS_A,
      'Stok cukup',
    );
    expect(capturedBodies[0]).toBe(
      JSON.stringify({ decision: 'reject', decision_note: 'Stok cukup' }),
    );
    expect(updated.rejection_reason).toBe('Stok cukup');

    const next = applyDraftTransitionToSnapshot(
      {
        workspaceId: WS_A,
        status: 'success',
        items: [SAMPLE_DRAFT],
        meta: SAMPLE_META,
        errorMessage: null,
        isRefreshing: false,
      },
      WS_A,
      'pending_review',
      updated,
    );
    expect(next.meta?.counts.pending_review).toBe(6);
    expect(next.meta?.counts.rejected).toBe(2);
    expect(next.items[0]?.status).toBe('rejected');
  });

  test('retryApproval posts to /retry with workspace header and updates failed counts', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedWs: string | null = null;
    globalThis.fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? 'GET';
      capturedWs = new Headers(init?.headers).get(WORKSPACE_HEADER_NAME);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: {
            ...SAMPLE_DRAFT,
            status: 'approved',
            execution_error: null,
            retry_count: 1,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const failedDraft: ActionDraft = {
      ...SAMPLE_DRAFT,
      status: 'failed',
      execution_error: 'Stok habis',
      retry_count: 0,
    };
    const retried = await retryApproval(failedDraft.id, undefined, WS_A);
    expect(capturedMethod).toBe('POST');
    expect(capturedUrl).toContain(`/api/approvals/${failedDraft.id}/retry`);
    expect(capturedWs).toBe(WS_A);
    expect(retried.status).toBe('approved');
    expect(retried.execution_error).toBeNull();
    expect(retried.retry_count).toBe(1);

    const next = applyDraftTransitionToSnapshot(
      {
        workspaceId: WS_A,
        status: 'success',
        items: [failedDraft],
        meta: SAMPLE_META,
        errorMessage: null,
        isRefreshing: false,
      },
      WS_A,
      'failed',
      retried,
    );
    expect(next.meta?.counts.failed).toBe(2);
    expect(next.meta?.counts.approved).toBe(3);
  });

  test('payload preview parser, rupiah formatter, uuid guard, and getApprovalById work cleanly', async () => {
    expect(isValidDraftUuid(SAMPLE_DRAFT.id)).toBe(true);
    expect(isValidDraftUuid('not-a-uuid')).toBe(false);
    expect(isValidDraftUuid(null)).toBe(false);
    expect(formatRupiahId(1500000)).toBe('Rp1.500.000');

    const purchaseParsed = parsePayloadPreview({
      reference_no: 'INV-2026-01',
      supplier_name: 'PT Kopi Nusantara',
      due_date: '2026-12-30',
      items: [{ name: 'Arabika', qty: '10', unit: 'kg', unit_price: '50000' }],
      custom_note: 'Kirim pagi',
    });
    expect(purchaseParsed.referenceNo).toBe('INV-2026-01');
    expect(purchaseParsed.contactName).toBe('PT Kopi Nusantara');
    expect(purchaseParsed.dueDate).toBe('2026-12-30');
    expect(purchaseParsed.items[0]?.qty).toBe(10);
    expect(purchaseParsed.items[0]?.unit_price).toBe(50000);
    expect(purchaseParsed.fallbackEntries).toEqual([{ key: 'custom_note', value: 'Kirim pagi' }]);

    const stockParsed = parsePayloadPreview({
      items: [{ name: 'Robusta', delta_qty: -3, reason: 'Rusak' }],
    });
    expect(stockParsed.items[0]?.delta_qty).toBe(-3);
    expect(stockParsed.items[0]?.reason).toBe('Rusak');

    const followupParsed = parsePayloadPreview({
      channel: 'email',
      recipient: 'owner@toko.test',
      message: 'Mohon konfirmasi pembayaran.',
    });
    expect(followupParsed.channel).toBe('email');
    expect(followupParsed.recipient).toBe('owner@toko.test');
    expect(followupParsed.message).toBe('Mohon konfirmasi pembayaran.');

    const emptyParsed = parsePayloadPreview({ items: ['bad-item', null] });
    expect(emptyParsed.items).toEqual([]);
    expect(emptyParsed.fallbackEntries).toEqual([]);

    let capturedWs: string | null = null;
    globalThis.fetch = async (_input, init) => {
      capturedWs = new Headers(init?.headers).get(WORKSPACE_HEADER_NAME);
      return new Response(
        JSON.stringify({ success: true, message: 'OK', data: SAMPLE_DRAFT }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const fetched = await getApprovalById(SAMPLE_DRAFT.id, undefined, WS_B);
    expect(fetched.id).toBe(SAMPLE_DRAFT.id);
    expect(capturedWs).toBe(WS_B);
  });

  test('detail context helpers sanitize signed URLs, format sizes/events, and validate detail schema', () => {
    expect(getSafeSignedFileUrl('https://storage.example.test/file.pdf?token=1')).toBe(
      'https://storage.example.test/file.pdf?token=1',
    );
    expect(getSafeSignedFileUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeSignedFileUrl('https://user:pass@example.test/file.pdf')).toBeNull();
    expect(getSafeSignedFileUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(getSafeSignedFileUrl(null)).toBeNull();

    expect(formatFileSizeId(512)).toBe('512 B');
    expect(formatFileSizeId(2048)).toBe('2.0 KB');
    expect(formatFileSizeId(1024 * 1024 * 2.5)).toBe('2.5 MB');
    expect(formatFileSizeId(null)).toBe('Ukuran tidak diketahui');

    expect(formatAuditEventLabel('approval_approved')).toBe('Draf disetujui');
    expect(formatAuditEventLabel('approval_rejected')).toBe('Draf ditolak');
    expect(formatAuditEventLabel('approval_retried')).toBe('Eksekusi dijadwalkan ulang');
    expect(formatAuditEventLabel('context_file_uploaded')).toBe('Berkas diunggah');
    expect(formatAuditEventLabel('custom_event')).toBe('custom event');

    const parsed = actionDraftDetailSchema.safeParse({
      ...SAMPLE_DRAFT,
      contact: {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'PT Kopi',
        phone: '0812',
        email: null,
        type: 'supplier',
      },
      context_file: {
        id: '44444444-4444-4444-8444-444444444444',
        file_name: 'nota.pdf',
        mime_type: 'application/pdf',
        file_size: 4096,
        source_type: 'pdf',
        signed_url: 'https://storage.example.test/nota.pdf',
      },
      audit_trail: [
        {
          id: 'a-1',
          event: 'approval_approved',
          metadata: { decision_note: 'Oke' },
          created_at: '2026-12-23T01:00:00.000Z',
        },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(actionDraftDetailSchema.safeParse(SAMPLE_DRAFT).success).toBe(true);
  });

  test('realtime filter sanitizer, fallback polling policy, and debounce cleanup work accurately', async () => {
    expect(buildApprovalsRealtimeFilter(WS_A)).toBe(`workspace_id=eq.${WS_A}`);
    expect(buildApprovalsRealtimeFilter('not-a-uuid')).toBeNull();
    expect(buildApprovalsRealtimeFilter(null)).toBeNull();

    expect(shouldPollApprovals({ approved: 0, executing: 0 }, 'subscribed', true)).toBe(false);
    expect(shouldPollApprovals({ approved: 1, executing: 0 }, 'subscribed', true)).toBe(true);
    expect(shouldPollApprovals({ approved: 0, executing: 1 }, 'subscribed', true)).toBe(true);
    expect(shouldPollApprovals({ approved: 0, executing: 0 }, 'unavailable', true)).toBe(true);
    expect(shouldPollApprovals({ approved: 1, executing: 1 }, 'unavailable', false)).toBe(false);

    let callCount = 0;
    const notifier = createDebouncedNotifier(() => {
      callCount += 1;
    }, 20);
    notifier.trigger();
    notifier.trigger();
    notifier.trigger();
    await new Promise((resolve) => setTimeout(resolve, 45));
    expect(callCount).toBe(1);

    notifier.trigger();
    notifier.cancel();
    await new Promise((resolve) => setTimeout(resolve, 45));
    expect(callCount).toBe(1);
  });

  test('reject dialog helpers preserve typed reason and keep dialog open with inline error on failure', () => {
    expect(resolveShouldClearRejectReason(true)).toBe(true);
    expect(resolveShouldClearRejectReason(false)).toBe(false);
    expect(resolveDecisionSubmitBehavior('reject', false)).toEqual({
      keepDialogOpen: true,
      showInlineError: true,
      showErrorToast: false,
    });
    expect(resolveDecisionSubmitBehavior('reject', true)).toEqual({
      keepDialogOpen: false,
      showInlineError: false,
      showErrorToast: false,
    });
    expect(resolveDecisionSubmitBehavior('approve', false)).toEqual({
      keepDialogOpen: false,
      showInlineError: false,
      showErrorToast: true,
    });
    expect(resolveDecisionSubmitBehavior('approve', true)).toEqual({
      keepDialogOpen: false,
      showInlineError: false,
      showErrorToast: false,
    });
  });

  test('renders refined ApprovalCard with canonical label, calm row layout, mobile semantics, and non-pending states', () => {
    const richDraft: ActionDraft = {
      ...SAMPLE_DRAFT,
      action_type: 'purchase_order_draft',
      action_label: 'Draf invoice',
      confidence_score: 92,
      total_amount: 1_500_000,
      duplicate_warning: null,
      details: [
        { label: 'Pemasok', value: 'CV Kopi Nusantara' },
        { label: 'Catatan', value: 'Pengiriman pagi' },
      ],
    };

    const html = renderToStaticMarkup(
      createElement(ApprovalCard, {
        draft: richDraft,
        onRequestDecision: () => {},
        onSelectDraft: () => {},
      }),
    );

    expect(html).toContain('md:hidden');
    expect(html).toContain('hidden items-center justify-between gap-6 px-5 py-4 md:flex');
    expect(html).toContain('grid grid-cols-2 gap-2');
    expect(html).toContain('Rp1.500.000');
    expect(html).toContain('Draf pesanan (PO)');
    expect(html).not.toContain('Draf invoice');
    expect(html).not.toContain('purchase_order_draft');
    expect(html).not.toContain('Keyakinan');
    expect(html).not.toContain('CV Kopi Nusantara');
    expect(html).not.toContain('Perlu dicek teliti');
    expect(html).toMatch(/<h3[^>]*><button type="button"/);

    const highRiskHtml = renderToStaticMarkup(
      createElement(ApprovalCard, {
        draft: {
          ...richDraft,
          duplicate_warning: 'Potensi duplikat terdeteksi.',
        },
        onRequestDecision: () => {},
        onSelectDraft: () => {},
      }),
    );
    expect(highRiskHtml).toContain('Perlu dicek teliti');
    expect(highRiskHtml).toContain('Potensi duplikat terdeteksi.');

    const failedHtml = renderToStaticMarkup(
      createElement(ApprovalCard, {
        draft: {
          ...richDraft,
          status: 'failed',
          execution_error: 'Koneksi timeout',
        },
        onRequestDecision: () => {},
        onSelectDraft: () => {},
        onRetryDraft: () => {},
      }),
    );
    expect(failedHtml).toContain('Coba Lagi');
    expect(failedHtml).toContain('Koneksi timeout');

    const executedHtml = renderToStaticMarkup(
      createElement(ApprovalCard, {
        draft: {
          ...richDraft,
          status: 'executed',
        },
        onRequestDecision: () => {},
        onSelectDraft: () => {},
      }),
    );
    expect(executedHtml).not.toContain('Coba Lagi');
    expect(executedHtml).toContain('aria-label="Lihat detail ');
  });

  test('ApprovalPayloadPreview preserves draft.details alongside items and followup_message', () => {
    const withItemsHtml = renderToStaticMarkup(
      createElement(ApprovalPayloadPreview, {
        draft: {
          ...SAMPLE_DRAFT,
          payload: {
            items: [{ name: 'Biji Kopi', qty: 2, unit_price: 50000 }],
          },
          details: [{ label: 'Catatan Ekstra', value: 'Kirim pagi hari' }],
        },
      }),
    );
    expect(withItemsHtml).toContain('Biji Kopi');
    expect(withItemsHtml).toContain('Catatan Ekstra');
    expect(withItemsHtml).toContain('Kirim pagi hari');

    const followupHtml = renderToStaticMarkup(
      createElement(ApprovalPayloadPreview, {
        draft: {
          ...SAMPLE_DRAFT,
          action_type: 'followup_message',
          payload: {
            channel: 'WhatsApp',
            message: 'Pengingat tagihan sintetis',
          },
          details: [{ label: 'Referensi', value: 'INV-SYN-01' }],
        },
      }),
    );
    expect(followupHtml).toContain('Pengingat tagihan sintetis');
    expect(followupHtml).toContain('INV-SYN-01');
  });

  test('renders ApprovalToolbar refresh button, exact reset filter wrapper state, and 3 loading skeletons', () => {
    const idleHtml = renderToStaticMarkup(
      createElement(ApprovalToolbar, {
        actionTypeFilter: 'all',
        onActionTypeFilterChange: () => {},
        searchQuery: '',
        onSearchQueryChange: () => {},
        onResetFilters: () => {},
        onRefresh: () => {},
      }),
    );
    expect(idleHtml).toContain('aria-label="Muat ulang daftar persetujuan"');
    expect(idleHtml).toMatch(
      /aria-hidden="true"[^>]*data-testid="approval-reset-filter-wrapper"[^>]*max-w-0/,
    );
    expect(idleHtml).toMatch(/tabindex="-1"[^>]*aria-label="Reset filter"/);

    const activeHtml = renderToStaticMarkup(
      createElement(ApprovalToolbar, {
        actionTypeFilter: 'record_sale',
        onActionTypeFilterChange: () => {},
        searchQuery: 'kopi',
        onSearchQueryChange: () => {},
        onResetFilters: () => {},
        onRefresh: () => {},
        isRefreshing: true,
      }),
    );
    expect(activeHtml).toMatch(
      /aria-hidden="false"[^>]*data-testid="approval-reset-filter-wrapper"[^>]*overflow-visible/,
    );
    expect(activeHtml).toMatch(/tabindex="0"[^>]*aria-label="Reset filter"/);
    expect(activeHtml).toContain('animate-spin');

    const loadingHtml = renderToStaticMarkup(createElement(ApprovalListLoading));
    expect(loadingHtml).toContain('Memuat antrean persetujuan');
    expect(loadingHtml.match(/data-slot="card"/g)?.length).toBe(3);
  });
});
