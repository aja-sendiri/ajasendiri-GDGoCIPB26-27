import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { app } from '../../src/app.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import type { JobQueue } from '../../src/jobs/job-queue.dto.js';
import { errorHandler } from '../../src/middleware/error-handler.js';
import type {
  ActionDraftRowDto,
  ApprovalsRepository,
  AuditLogInputDto,
} from '../../src/modules/approvals/approvals.dto.js';
import {
  parseApprovalDecisionRequest,
  parseApprovalIdParam,
  parseCreateApprovalRequest,
  parseListApprovalsRequest,
} from '../../src/modules/approvals/approvals.request.js';
import { toApprovalResource } from '../../src/modules/approvals/approvals.resource.js';
import {
  createApproval,
  decideApproval,
  deleteApproval,
  findApprovalById,
  listApprovals,
} from '../../src/modules/approvals/approvals.service.js';

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '44444444-4444-4444-8444-444444444444';
const DRAFT_ID = '11111111-1111-4111-8111-111111111111';

function makeDraftRow(overrides: Partial<ActionDraftRowDto> = {}): ActionDraftRowDto {
  return {
    id: DRAFT_ID,
    user_id: OWNER_ID,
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

function createFakeQueue() {
  const enqueued: Array<{ draftId: string; userId: string; idempotencyKey: string | undefined }> = [];
  const queue: JobQueue = {
    async enqueueAgentRun() {
      throw new Error('Unused');
    },
    async enqueueApprovedAction(payload, options) {
      const idempotencyKey = options?.idempotencyKey ?? `exec:${payload.draft_id}`;
      if (!enqueued.some((item) => item.idempotencyKey === idempotencyKey)) {
        enqueued.push({
          draftId: payload.draft_id,
          userId: payload.user_id,
          idempotencyKey,
        });
      }
      const nowIso = new Date().toISOString();
      return {
        id: 'job-1',
        job_type: 'execute_approved_action',
        payload: { ...payload },
        idempotency_key: idempotencyKey,
        status: 'queued',
        attempts: 0,
        max_attempts: 3,
        run_after: nowIso,
        locked_at: null,
        locked_until: null,
        worker_id: null,
        last_error: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
    },
    async claimNextJob() {
      return null;
    },
    async completeJob() {
      return false;
    },
    async failJob() {
      return null;
    },
    async reclaimExpiredLeases() {
      return 0;
    },
    async renewLease() {
      return false;
    },
  };
  return { queue, enqueued };
}

function createFakeRepo(initialRows: ActionDraftRowDto[]) {
  const rows = [...initialRows];
  const auditLogs: AuditLogInputDto[] = [];

  const repo: ApprovalsRepository = {
    async list(query, userId) {
      return rows.filter((row) => {
        if (row.user_id !== userId) {
          return false;
        }
        if (query.status !== undefined && row.status !== query.status) {
          return false;
        }
        return true;
      });
    },
    async findById(id, userId) {
      return rows.find((row) => row.id === id && row.user_id === userId) ?? null;
    },
    async findByIdempotencyKey(idempotencyKey, userId) {
      return (
        rows.find((row) => row.idempotency_key === idempotencyKey && row.user_id === userId) ??
        null
      );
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
        (row) => row.id === id && row.status === expectedStatus && row.user_id === userId,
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
    async decideWithOutbox(id, nextStatus, reviewedAt, userId, auditEntry, jobQueue) {
      const index = rows.findIndex(
        (row) => row.id === id && row.status === 'pending_review' && row.user_id === userId,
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
      auditLogs.push(auditEntry);
      if (nextStatus === 'approved' && jobQueue !== undefined) {
        await jobQueue.enqueueApprovedAction(
          { draft_id: updated.id, user_id: updated.user_id },
          { idempotencyKey: `exec:${updated.id}` },
        );
      }
      return updated;
    },
    async deleteById(id, userId) {
      const index = rows.findIndex((row) => row.id === id && row.user_id === userId);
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

  test('service handles list, detail, create, decide transition guard, outbox enqueue, audit log, and delete', async () => {
    const { repo, auditLogs } = createFakeRepo([makeDraftRow()]);
    const { queue, enqueued } = createFakeQueue();

    const listed = await listApprovals({ status: 'pending_review' }, OWNER_ID, repo);
    expect(listed.length).toBe(1);

    const executingResource = toApprovalResource(makeDraftRow({ status: 'executing' }));
    expect(executingResource.status).toBe('executing');

    const found = await findApprovalById(DRAFT_ID, OWNER_ID, repo);
    expect(found.title).toBe('PO Arabika');

    let missingFindError: unknown;
    try {
      await findApprovalById('99999999-9999-4999-8999-999999999999', OWNER_ID, repo);
    } catch (error: unknown) {
      missingFindError = error;
    }
    expect(missingFindError).toBeInstanceOf(AppException);
    if (missingFindError instanceof AppException) {
      expect(missingFindError.statusCode).toBe(404);
    }

    const approved = await decideApproval(DRAFT_ID, { decision: 'approve' }, OWNER_ID, repo, queue);
    expect(approved.status).toBe('approved');
    expect(approved.reviewed_at).not.toBeNull();
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0]?.event).toBe('approval_approved');
    expect(auditLogs[0]?.user_id).toBe(OWNER_ID);
    expect(enqueued).toEqual([
      { draftId: DRAFT_ID, userId: OWNER_ID, idempotencyKey: `exec:${DRAFT_ID}` },
    ]);

    let doubleApproveError: unknown;
    try {
      await decideApproval(DRAFT_ID, { decision: 'approve' }, OWNER_ID, repo, queue);
    } catch (error: unknown) {
      doubleApproveError = error;
    }
    expect(doubleApproveError).toBeInstanceOf(AppException);
    if (doubleApproveError instanceof AppException) {
      expect(doubleApproveError.statusCode).toBe(409);
    }
    expect(enqueued.length).toBe(1);

    let invalidTransitionError: unknown;
    try {
      await decideApproval(DRAFT_ID, { decision: 'reject' }, OWNER_ID, repo, queue);
    } catch (error: unknown) {
      invalidTransitionError = error;
    }
    expect(invalidTransitionError).toBeInstanceOf(AppException);
    if (invalidTransitionError instanceof AppException) {
      expect(invalidTransitionError.statusCode).toBe(409);
      expect(invalidTransitionError.message).toMatch(/cannot be decided/i);
    }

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
      OWNER_ID,
      repo,
    );
    expect(created.idempotency_key).toBe('idem-02');
    expect(created.user_id).toBe(OWNER_ID);

    await deleteApproval(created.id, OWNER_ID, repo);
    let missingDeleteError: unknown;
    try {
      await deleteApproval(created.id, OWNER_ID, repo);
    } catch (error: unknown) {
      missingDeleteError = error;
    }
    expect(missingDeleteError).toBeInstanceOf(AppException);
    if (missingDeleteError instanceof AppException) {
      expect(missingDeleteError.statusCode).toBe(404);
    }
  });

  test('service enforces reject transition with zero jobs and cross-tenant ownership isolation', async () => {
    const { repo, rows, auditLogs } = createFakeRepo([makeDraftRow()]);
    const { queue, enqueued } = createFakeQueue();

    expect(await listApprovals({}, OTHER_USER_ID, repo)).toEqual([]);

    for (const action of [
      () => findApprovalById(DRAFT_ID, OTHER_USER_ID, repo),
      () => decideApproval(DRAFT_ID, { decision: 'approve' }, OTHER_USER_ID, repo, queue),
      () => decideApproval(DRAFT_ID, { decision: 'reject' }, OTHER_USER_ID, repo, queue),
      () => deleteApproval(DRAFT_ID, OTHER_USER_ID, repo),
    ]) {
      let caught: unknown;
      try {
        await action();
      } catch (error: unknown) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AppException);
      if (caught instanceof AppException) {
        expect(caught.statusCode).toBe(404);
      }
    }

    expect(rows.length).toBe(1);
    expect(rows[0]?.status).toBe('pending_review');
    expect(auditLogs.length).toBe(0);
    expect(enqueued.length).toBe(0);

    const rejected = await decideApproval(DRAFT_ID, { decision: 'reject' }, OWNER_ID, repo, queue);
    expect(rejected.status).toBe('rejected');
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0]?.event).toBe('approval_rejected');
    expect(enqueued.length).toBe(0);
  });

  test('routes reject missing or malformed Bearer token with 401 envelope', async () => {
    const endpoints: ReadonlyArray<{ readonly path: string; readonly method: string }> = [
      { path: '/api/approvals', method: 'GET' },
      { path: `/api/approvals/${DRAFT_ID}`, method: 'GET' },
      { path: '/api/approvals', method: 'POST' },
      { path: `/api/approvals/${DRAFT_ID}/decision`, method: 'PATCH' },
      { path: `/api/approvals/${DRAFT_ID}`, method: 'DELETE' },
    ];

    const invalidHeaders: ReadonlyArray<string | undefined> = [
      undefined,
      'Basic abc123',
      'Bearer',
      'Bearer    ',
      'Bearer token extra',
    ];

    for (const endpoint of endpoints) {
      for (const header of invalidHeaders) {
        const init: RequestInit =
          header === undefined
            ? { method: endpoint.method }
            : { method: endpoint.method, headers: { Authorization: header } };

        const response = await app.request(endpoint.path, init);
        expect(response.status).toBe(401);

        const body: unknown = await response.json();
        expect(body).toMatchObject({ success: false });
        if (typeof body === 'object' && body !== null && 'message' in body) {
          expect(typeof body.message).toBe('string');
          expect(String(body.message).length).toBeGreaterThan(0);
        } else {
          throw new Error('Expected error response body to include message');
        }
      }
    }
  });

  test('request parsers reject invalid UUID, status query, decision body, create body, and JSON', async () => {
    const parserApp = new Hono();
    parserApp.onError(errorHandler);
    parserApp.get('/approvals', (c) => c.json(parseListApprovalsRequest(c)));
    parserApp.get('/approvals/:id', (c) => c.json(parseApprovalIdParam(c)));
    parserApp.post('/approvals', async (c) => c.json(await parseCreateApprovalRequest(c)));
    parserApp.patch('/approvals/:id/decision', async (c) => {
      parseApprovalIdParam(c);
      return c.json(await parseApprovalDecisionRequest(c));
    });

    expect((await parserApp.request('/approvals/not-a-uuid')).status).toBe(400);
    expect((await parserApp.request('/approvals?status=invalid_status')).status).toBe(400);

    expect(
      (
        await parserApp.request(`/approvals/${DRAFT_ID}/decision`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'maybe' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await parserApp.request(`/approvals/${DRAFT_ID}/decision`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: '{broken',
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await parserApp.request('/approvals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action_type: 'record_sale', title: '' }),
        })
      ).status,
    ).toBe(400);
  });
});
