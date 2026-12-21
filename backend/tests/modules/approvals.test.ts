import { describe, expect, test } from 'bun:test';
import { app } from '../../src/app.js';
import type {
  ActionDraftRowDto,
  ApprovalsRepository,
  AuditLogInputDto,
} from '../../src/modules/approvals/approvals.dto.js';
import { toApprovalResource } from '../../src/modules/approvals/approvals.resource.js';
import {
  createApproval,
  decideApproval,
  deleteApproval,
  findApprovalById,
  listApprovals,
} from '../../src/modules/approvals/approvals.service.js';

function makeDraftRow(overrides: Partial<ActionDraftRowDto> = {}): ActionDraftRowDto {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: '22222222-2222-4222-8222-222222222222',
    action_type: 'purchase_order_draft',
    title: 'PO Arabika',
    summary: 'Ringkasan PO',
    payload: {
      action_label: 'Kirim email PO',
      details: [{ label: 'Jumlah', value: '20 kg', mono: true }],
    },
    confidence_score: '94.00',
    total_amount: '4500000.00',
    status: 'pending_review',
    idempotency_key: 'idem-01',
    duplicate_warning: null,
    reviewed_at: null,
    executed_at: null,
    created_at: '2026-12-21T07:15:00.000Z',
    updated_at: '2026-12-21T07:15:00.000Z',
    ...overrides,
  };
}

function createFakeRepo(initialRows: ActionDraftRowDto[]) {
  const rows = [...initialRows];
  const auditLogs: AuditLogInputDto[] = [];

  const repo: ApprovalsRepository = {
    async list(query, userId) {
      return rows.filter((row) => {
        if (userId !== null && row.user_id !== userId) {
          return false;
        }
        if (query.status !== undefined && row.status !== query.status) {
          return false;
        }
        return true;
      });
    },
    async findById(id, userId) {
      return (
        rows.find((row) => row.id === id && (userId === null || row.user_id === userId)) ?? null
      );
    },
    async findDefaultUserId() {
      return '22222222-2222-4222-8222-222222222222';
    },
    async create(input, userId) {
      const created = makeDraftRow({
        id: '33333333-3333-4333-8333-333333333333',
        user_id: userId,
        action_type: input.action_type,
        title: input.title,
        summary: input.summary,
        payload: input.payload,
        confidence_score: input.confidence_score,
        total_amount: input.total_amount,
        idempotency_key: input.idempotency_key,
        duplicate_warning: input.duplicate_warning,
      });
      rows.push(created);
      return created;
    },
    async transitionStatus(id, expectedStatus, nextStatus, reviewedAt, userId) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          row.status === expectedStatus &&
          (userId === null || row.user_id === userId),
      );
      const current = rows[index];
      if (index === -1 || current === undefined) {
        return null;
      }
      const updated: ActionDraftRowDto = {
        ...current,
        status: nextStatus,
        reviewed_at: reviewedAt,
      };
      rows[index] = updated;
      return updated;
    },
    async deleteById(id, userId) {
      const index = rows.findIndex(
        (row) => row.id === id && (userId === null || row.user_id === userId),
      );
      if (index === -1) {
        return false;
      }
      rows.splice(index, 1);
      return true;
    },
    async recordAuditLog(entry) {
      auditLogs.push(entry);
    },
  };

  return { repo, rows, auditLogs };
}

describe('approvals module', () => {
  test('toApprovalResource converts numeric strings, falls back labels and details', () => {
    const resource = toApprovalResource(makeDraftRow());
    expect(resource.confidence_score).toBe(94);
    expect(resource.total_amount).toBe(4500000);
    expect(resource.action_label).toBe('Kirim email PO');
    expect(resource.details).toEqual([{ label: 'Jumlah', value: '20 kg', mono: true }]);

    const fallback = toApprovalResource(
      makeDraftRow({
        action_type: 'invoice_draft',
        payload: {},
        confidence_score: null,
        total_amount: 1250000,
      }),
    );
    expect(fallback.action_label).toBe('Draf invoice');
    expect(fallback.confidence_score).toBe(0);
    expect(fallback.details[0]?.label).toBe('Nominal');
    expect(fallback.details[0]?.value).toBe('Rp1.250.000');
  });

  test('service handles list, detail, create, decide transition guard, audit log, and delete', async () => {
    const { repo, auditLogs } = createFakeRepo([makeDraftRow()]);

    const listed = await listApprovals({ status: 'pending_review' }, null, repo);
    expect(listed.length).toBe(1);

    const found = await findApprovalById('11111111-1111-4111-8111-111111111111', null, repo);
    expect(found.title).toBe('PO Arabika');

    await expect(
      findApprovalById('99999999-9999-4999-8999-999999999999', null, repo),
    ).rejects.toThrow(/not found/i);

    const approved = await decideApproval(
      '11111111-1111-4111-8111-111111111111',
      { decision: 'approve' },
      null,
      repo,
    );
    expect(approved.status).toBe('approved');
    expect(approved.reviewed_at).not.toBeNull();
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0]?.event).toBe('approval_approved');

    await expect(
      decideApproval('11111111-1111-4111-8111-111111111111', { decision: 'reject' }, null, repo),
    ).rejects.toThrow(/cannot be decided/i);

    const created = await createApproval(
      {
        action_type: 'stock_adjustment',
        title: 'Tambah stok',
        summary: null,
        payload: {},
        confidence_score: 90,
        total_amount: 100000,
        idempotency_key: 'idem-02',
        duplicate_warning: null,
      },
      null,
      repo,
    );
    expect(created.idempotency_key).toBe('idem-02');

    await deleteApproval(created.id, null, repo);
    await expect(deleteApproval(created.id, null, repo)).rejects.toThrow(/not found/i);
  });

  test('routes reject invalid UUID, status query, decision body, JSON, and auth header', async () => {
    const badId = await app.request('/api/approvals/not-a-uuid');
    expect(badId.status).toBe(400);

    const badStatus = await app.request('/api/approvals?status=invalid_status');
    expect(badStatus.status).toBe(400);

    const badDecision = await app.request(
      '/api/approvals/11111111-1111-4111-8111-111111111111/decision',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'maybe' }),
      },
    );
    expect(badDecision.status).toBe(400);

    const badJson = await app.request(
      '/api/approvals/11111111-1111-4111-8111-111111111111/decision',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{broken',
      },
    );
    expect(badJson.status).toBe(400);

    const badAuth = await app.request('/api/approvals', {
      headers: { Authorization: 'Basic abc123' },
    });
    expect(badAuth.status).toBe(401);
  });
});
