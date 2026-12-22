import { afterEach, describe, expect, test } from 'bun:test';
import { WORKSPACE_HEADER_NAME } from '../src/lib/api-client';
import { decideApproval } from '../src/features/approvals/api/decideApproval';
import { getApprovals } from '../src/features/approvals/api/getApprovals';
import {
  resolveApprovalsForWorkspace,
  shouldApplyApprovalsResponse,
} from '../src/features/approvals/hooks/approvals-state';
import type { ActionDraft } from '../src/features/approvals/types/schema';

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

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('approvals workspace scoping', () => {
  test('resets stale items and errors when activeWorkspaceId changes or is null', () => {
    const wsAState = {
      workspaceId: WS_A,
      status: 'success' as const,
      items: [SAMPLE_DRAFT],
      errorMessage: null,
      isRefreshing: false,
    };

    expect(resolveApprovalsForWorkspace(wsAState, null)).toEqual({
      status: 'loading',
      items: [],
      errorMessage: null,
      isRefreshing: false,
    });
    expect(
      resolveApprovalsForWorkspace(wsAState, null, 'Gagal memuat daftar workspace.'),
    ).toEqual({
      status: 'error',
      items: [],
      errorMessage: 'Gagal memuat daftar workspace.',
      isRefreshing: false,
    });
    expect(resolveApprovalsForWorkspace(wsAState, WS_B)).toEqual({
      status: 'loading',
      items: [],
      errorMessage: null,
      isRefreshing: false,
    });
    expect(resolveApprovalsForWorkspace(wsAState, WS_A).items).toEqual([SAMPLE_DRAFT]);
  });

  test('ignores stale or aborted responses from a previous workspace', () => {
    expect(shouldApplyApprovalsResponse(2, 2, WS_B, WS_B, false)).toBe(true);
    expect(shouldApplyApprovalsResponse(1, 2, WS_A, WS_B, false)).toBe(false);
    expect(shouldApplyApprovalsResponse(2, 2, WS_A, WS_B, false)).toBe(false);
    expect(shouldApplyApprovalsResponse(2, 2, WS_B, WS_B, true)).toBe(false);
  });

  test('getApprovals and decideApproval send explicit X-Workspace-Id header', async () => {
    const capturedHeaders: Array<string | null> = [];
    globalThis.fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeaders.push(headers.get(WORKSPACE_HEADER_NAME));
      const url = String(input);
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
          data: { items: [SAMPLE_DRAFT] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const controller = new AbortController();
    await getApprovals(controller.signal, WS_A);
    await decideApproval(SAMPLE_DRAFT.id, 'approve', controller.signal, WS_B);

    expect(capturedHeaders).toEqual([WS_A, WS_B]);
  });
});
