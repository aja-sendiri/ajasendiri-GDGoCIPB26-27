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
  buildApprovalsSearchOrFilter,
  escapeIlikePattern,
  normalizeSearchQuery,
} from '../../src/modules/approvals/approvals.queries.js';
import { throwSanitizedApprovalsDbError } from '../../src/modules/approvals/approvals.repository.js';
import {
  parseApprovalDecisionRequest,
  parseApprovalIdParam,
  parseCreateApprovalRequest,
  parseListApprovalsRequest,
} from '../../src/modules/approvals/approvals.request.js';
import {
  computeRiskLevel,
  toApprovalResource,
  toApprovalsListWithMetaResource,
} from '../../src/modules/approvals/approvals.resource.js';
import {
  createApproval,
  decideApproval,
  deleteApproval,
  findApprovalById,
  listApprovals,
  listApprovalsWithMeta,
  retryFailedApproval,
} from '../../src/modules/approvals/approvals.service.js';
import {
  buildRetryJobIdempotencyKey,
  decideApprovalInTransaction,
} from '../../src/modules/approvals/approvals.transactions.js';

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '44444444-4444-4444-8444-444444444444';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONTACT_WS_B = 'ccccccc3-cccc-4ccc-8ccc-cccccccccccc';
const CONTEXT_WS_B = 'ddddddd4-dddd-4ddd-8ddd-dddddddddddd';
const DRAFT_ID = '11111111-1111-4111-8111-111111111111';

function makeDraftRow(overrides: Partial<ActionDraftRowDto> = {}): ActionDraftRowDto {
  return {
    id: DRAFT_ID,
    user_id: OWNER_ID,
    workspace_id: WORKSPACE_A,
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
  const enqueued: Array<{
    draftId: string;
    userId: string;
    workspaceId: string;
    idempotencyKey: string | undefined;
  }> = [];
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
          workspaceId: payload.workspace_id,
          idempotencyKey,
        });
      }
      const nowIso = new Date().toISOString();
      return {
        id: 'job-1',
        job_type: 'execute_approved_action',
        workspace_id: payload.workspace_id,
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

function createFakeRepo(
  initialRows: ActionDraftRowDto[],
  ownedContacts: ReadonlyArray<{ id: string; userId: string; workspaceId: string }> = [],
  ownedContextFiles: ReadonlyArray<{ id: string; userId: string; workspaceId: string }> = [],
) {
  const rows = [...initialRows];
  const auditLogs: AuditLogInputDto[] = [];

  const repo: ApprovalsRepository = {
    async list(query, userId, workspaceId) {
      return rows.filter((row) => {
        if (row.user_id !== userId || row.workspace_id !== workspaceId) {
          return false;
        }
        if (query.status !== undefined && row.status !== query.status) {
          return false;
        }
        return true;
      });
    },
    async findById(id, userId, workspaceId) {
      return (
        rows.find(
          (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async findByIdempotencyKey(idempotencyKey, userId, workspaceId) {
      return (
        rows.find(
          (row) =>
            row.idempotency_key === idempotencyKey &&
            row.user_id === userId &&
            row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async contactExists(contactId, userId, workspaceId) {
      return ownedContacts.some(
        (c) => c.id === contactId && c.userId === userId && c.workspaceId === workspaceId,
      );
    },
    async contextFileExists(contextFileId, userId, workspaceId) {
      return ownedContextFiles.some(
        (f) => f.id === contextFileId && f.userId === userId && f.workspaceId === workspaceId,
      );
    },
    async create(input, userId, workspaceId) {
      const created = makeDraftRow({
        id: '33333333-3333-4333-8333-333333333333',
        user_id: userId,
        workspace_id: workspaceId,
        action_type: input.action_type,
        title: input.title,
        summary: input.summary,
        payload: input.payload,
        confidence_score: input.confidence_score,
        total_amount: input.total_amount,
        idempotency_key: input.idempotency_key,
        duplicate_warning: input.duplicate_warning,
        contact_id: input.contact_id ?? null,
        context_file_id: input.context_file_id ?? null,
      });
      rows.push(created);
      return created;
    },
    async transitionStatus(id, expectedStatus, nextStatus, reviewedAt, userId, workspaceId) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          row.status === expectedStatus &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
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
    async decideWithOutbox(
      id,
      nextStatus,
      reviewedAt,
      userId,
      workspaceId,
      auditEntry,
      jobQueue,
      rejectionReason = null,
    ) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          row.status === 'pending_review' &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      const current = rows[index];
      if (index === -1 || current === undefined) {
        return null;
      }
      const updated: ActionDraftRowDto = {
        ...current,
        status: nextStatus,
        reviewed_at: reviewedAt,
        rejection_reason: nextStatus === 'rejected' ? rejectionReason : null,
      };
      rows[index] = updated;
      auditLogs.push(auditEntry);
      if (nextStatus === 'approved' && jobQueue !== undefined) {
        await jobQueue.enqueueApprovedAction(
          {
            draft_id: updated.id,
            user_id: updated.user_id,
            workspace_id: updated.workspace_id,
          },
          { idempotencyKey: `exec:${updated.id}` },
        );
      }
      return updated;
    },
    async retryFailedWithOutbox(id, reviewedAt, userId, workspaceId, jobQueue) {
      const index = rows.findIndex(
        (row) =>
          row.id === id &&
          row.status === 'failed' &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      const current = rows[index];
      if (index === -1 || current === undefined) {
        return null;
      }
      const nextRetryCount = (current.retry_count ?? 0) + 1;
      const updated: ActionDraftRowDto = {
        ...current,
        status: 'approved',
        execution_error: null,
        retry_count: nextRetryCount,
        reviewed_at: reviewedAt,
      };
      rows[index] = updated;
      auditLogs.push({
        user_id: userId,
        workspace_id: workspaceId,
        entity_type: 'action_draft',
        entity_id: updated.id,
        event: 'approval_retried',
        metadata: {
          retry_count: nextRetryCount,
          previous_status: 'failed',
          new_status: 'approved',
          reviewed_at: reviewedAt,
        },
      });
      if (jobQueue !== undefined) {
        await jobQueue.enqueueApprovedAction(
          {
            draft_id: updated.id,
            user_id: updated.user_id,
            workspace_id: updated.workspace_id,
          },
          { idempotencyKey: buildRetryJobIdempotencyKey(updated.id, nextRetryCount) },
        );
      }
      return updated;
    },
    async deleteById(id, userId, workspaceId) {
      const index = rows.findIndex(
        (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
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

  test('service handles list, detail, create, decide transition guard, outbox enqueue, audit log, and delete', async () => {
    const { repo, auditLogs } = createFakeRepo([makeDraftRow()]);
    const { queue, enqueued } = createFakeQueue();

    const listed = await listApprovals({ status: 'pending_review' }, OWNER_ID, WORKSPACE_A, repo);
    expect(listed.length).toBe(1);

    const executingResource = toApprovalResource(makeDraftRow({ status: 'executing' }));
    expect(executingResource.status).toBe('executing');

    const found = await findApprovalById(DRAFT_ID, OWNER_ID, WORKSPACE_A, repo);
    expect(found.title).toBe('PO Arabika');

    let missingFindError: unknown;
    try {
      await findApprovalById('99999999-9999-4999-8999-999999999999', OWNER_ID, WORKSPACE_A, repo);
    } catch (error: unknown) {
      missingFindError = error;
    }
    expect(missingFindError).toBeInstanceOf(AppException);
    if (missingFindError instanceof AppException) {
      expect(missingFindError.statusCode).toBe(404);
    }

    const approved = await decideApproval(
      DRAFT_ID,
      { decision: 'approve' },
      OWNER_ID,
      WORKSPACE_A,
      repo,
      queue,
    );
    expect(approved.status).toBe('approved');
    expect(approved.reviewed_at).not.toBeNull();
    expect(auditLogs.length).toBe(1);
    expect(auditLogs[0]?.event).toBe('approval_approved');
    expect(auditLogs[0]?.user_id).toBe(OWNER_ID);
    expect(auditLogs[0]?.workspace_id).toBe(WORKSPACE_A);
    expect(enqueued).toEqual([
      {
        draftId: DRAFT_ID,
        userId: OWNER_ID,
        workspaceId: WORKSPACE_A,
        idempotencyKey: `exec:${DRAFT_ID}`,
      },
    ]);

    await expect(
      decideApproval(DRAFT_ID, { decision: 'approve' }, OWNER_ID, WORKSPACE_A, repo, queue),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(enqueued.length).toBe(1);

    await expect(
      decideApproval(DRAFT_ID, { decision: 'reject' }, OWNER_ID, WORKSPACE_A, repo, queue),
    ).rejects.toMatchObject({ statusCode: 409 });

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
      WORKSPACE_A,
      repo,
    );
    expect(created.idempotency_key).toBe('idem-02');
    expect(created.user_id).toBe(OWNER_ID);
    expect(created.workspace_id).toBe(WORKSPACE_A);

    await deleteApproval(created.id, OWNER_ID, WORKSPACE_A, repo);
    await expect(deleteApproval(created.id, OWNER_ID, WORKSPACE_A, repo)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  test('service enforces reject transition, cross-tenant, and cross-workspace IDOR isolation', async () => {
    const { repo, rows, auditLogs } = createFakeRepo(
      [makeDraftRow()],
      [{ id: CONTACT_WS_B, userId: OWNER_ID, workspaceId: WORKSPACE_B }],
      [{ id: CONTEXT_WS_B, userId: OWNER_ID, workspaceId: WORKSPACE_B }],
    );
    const { queue, enqueued } = createFakeQueue();

    expect(await listApprovals({}, OTHER_USER_ID, WORKSPACE_A, repo)).toEqual([]);
    expect(await listApprovals({}, OWNER_ID, WORKSPACE_B, repo)).toEqual([]);

    for (const action of [
      () => findApprovalById(DRAFT_ID, OTHER_USER_ID, WORKSPACE_A, repo),
      () => decideApproval(DRAFT_ID, { decision: 'approve' }, OTHER_USER_ID, WORKSPACE_A, repo, queue),
      () => decideApproval(DRAFT_ID, { decision: 'reject' }, OTHER_USER_ID, WORKSPACE_A, repo, queue),
      () => deleteApproval(DRAFT_ID, OTHER_USER_ID, WORKSPACE_A, repo),
      () => findApprovalById(DRAFT_ID, OWNER_ID, WORKSPACE_B, repo),
      () => decideApproval(DRAFT_ID, { decision: 'approve' }, OWNER_ID, WORKSPACE_B, repo, queue),
      () => decideApproval(DRAFT_ID, { decision: 'reject' }, OWNER_ID, WORKSPACE_B, repo, queue),
      () => deleteApproval(DRAFT_ID, OWNER_ID, WORKSPACE_B, repo),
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

    await expect(
      createApproval(
        {
          action_type: 'purchase_order_draft',
          title: 'Cross workspace contact',
          summary: null,
          payload: {},
          confidence_score: 80,
          total_amount: 10000,
          idempotency_key: 'idem-cross-contact',
          duplicate_warning: null,
          contact_id: CONTACT_WS_B,
        },
        OWNER_ID,
        WORKSPACE_A,
        repo,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });

    await expect(
      createApproval(
        {
          action_type: 'purchase_order_draft',
          title: 'Cross workspace file',
          summary: null,
          payload: {},
          confidence_score: 80,
          total_amount: 10000,
          idempotency_key: 'idem-cross-file',
          duplicate_warning: null,
          context_file_id: CONTEXT_WS_B,
        },
        OWNER_ID,
        WORKSPACE_A,
        repo,
      ),
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(rows.length).toBe(1);
    expect(rows[0]?.status).toBe('pending_review');
    expect(auditLogs.length).toBe(0);
    expect(enqueued.length).toBe(0);

    const rejected = await decideApproval(
      DRAFT_ID,
      { decision: 'reject' },
      OWNER_ID,
      WORKSPACE_A,
      repo,
      queue,
    );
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
      { path: `/api/approvals/${DRAFT_ID}/retry`, method: 'POST' },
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

  test('throwSanitizedApprovalsDbError hides raw database details', () => {
    const originalConsoleError = console.error;
    const captured: string[] = [];
    console.error = (...args: unknown[]) => {
      captured.push(args.map(String).join(' '));
    };
    try {
      let caught: unknown;
      try {
        throwSanitizedApprovalsDbError('list', {
          code: '42P01',
          message: 'relation "secret_table" postgres://admin:pass@host/db does not exist',
        });
      } catch (error: unknown) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AppException);
      if (caught instanceof AppException) {
        expect(caught.statusCode).toBe(500);
        expect(caught.message).not.toContain('secret_table');
        expect(caught.message).not.toContain('postgres://');
      }
      expect(captured[0]).toContain('42P01');
      expect(captured[0]).not.toContain('secret_table');
    } finally {
      console.error = originalConsoleError;
    }
  });

  test('listApprovalsWithMeta filters action_type, search q, pagination, and returns cross-status counts', async () => {
    const { repo } = createFakeRepo([
      makeDraftRow({
        id: '10000000-0000-4000-8000-000000000001',
        status: 'pending_review',
        action_type: 'purchase_order_draft',
        title: 'PO Kopi 50% Premium',
        summary: 'Pesan biji robusta',
      }),
      makeDraftRow({
        id: '10000000-0000-4000-8000-000000000002',
        status: 'executing',
        action_type: 'record_purchase',
        title: 'Catat Beli Gula',
        summary: 'Gula pasir 10 kg',
      }),
      makeDraftRow({
        id: '10000000-0000-4000-8000-000000000003',
        status: 'failed',
        action_type: 'record_sale',
        title: 'Penjualan Kopi',
        summary: 'Invoice outlet A',
        execution_error: 'Stok tidak mencukupi',
        retry_count: 1,
      }),
      makeDraftRow({
        id: '10000000-0000-4000-8000-000000000004',
        status: 'rejected',
        action_type: 'purchase_order_draft',
        title: 'PO Gelas',
        summary: 'Ditolak karena stok cukup',
        rejection_reason: 'Stok masih tersedia',
      }),
      makeDraftRow({
        id: '10000000-0000-4000-8000-000000000005',
        user_id: OWNER_ID,
        workspace_id: WORKSPACE_B,
        status: 'pending_review',
        action_type: 'purchase_order_draft',
        title: 'PO Workspace B',
      }),
    ]);

    const result = await listApprovalsWithMeta(
      { status: 'pending_review', action_type: 'purchase_order_draft', limit: 1, offset: 0 },
      OWNER_ID,
      WORKSPACE_A,
      repo,
    );
    expect(result.rows.length).toBe(1);
    expect(result.meta.total).toBe(1);
    expect(result.meta.limit).toBe(1);
    expect(result.meta.offset).toBe(0);
    expect(result.meta.counts).toEqual({
      pending_review: 1,
      approved: 0,
      executing: 1,
      executed: 0,
      failed: 1,
      rejected: 1,
      total: 4,
    });

    const searched = await listApprovalsWithMeta({ q: 'robusta' }, OWNER_ID, WORKSPACE_A, repo);
    expect(searched.rows.map((r) => r.id)).toEqual(['10000000-0000-4000-8000-000000000001']);

    const paged = await listApprovalsWithMeta({ limit: 2, offset: 2 }, OWNER_ID, WORKSPACE_A, repo);
    expect(paged.rows.length).toBe(2);
    expect(paged.meta.total).toBe(4);

    const listResource = toApprovalsListWithMetaResource(result);
    expect(listResource.meta?.counts.pending_review).toBe(1);
    expect(listResource.items[0]?.risk_level).toBe('medium');
  });

  test('search escaping, query parser filters, and additive resource sanitization work safely', async () => {
    expect(escapeIlikePattern('50%_off\\test*')).toBe('50\\%\\_off\\\\test');
    expect(normalizeSearchQuery('kopi\r\narabika\u0000')).toBe('kopi arabika');
    expect(buildApprovalsSearchOrFilter('  ')).toBeNull();
    expect(buildApprovalsSearchOrFilter('***')).toBeNull();
    expect(buildApprovalsSearchOrFilter('\r\n\t\u0000')).toBeNull();
    expect(buildApprovalsSearchOrFilter('kopi\r\narabika\u0000')).toBe(
      'title.ilike."%kopi arabika%",summary.ilike."%kopi arabika%"',
    );
    expect(buildApprovalsSearchOrFilter('50%"a')).toBe(
      'title.ilike."%50\\\\%\\"a%",summary.ilike."%50\\\\%\\"a%"',
    );

    const parserApp = new Hono();
    parserApp.onError(errorHandler);
    parserApp.get('/approvals', (c) => c.json(parseListApprovalsRequest(c)));

    const allOk = await parserApp.request(
      '/approvals?status=all&action_type=all&q=kopi&limit=20&offset=5',
    );
    expect(allOk.status).toBe(200);
    expect(await allOk.json()).toEqual({ q: 'kopi', limit: 20, offset: 5 });

    expect((await parserApp.request('/approvals?action_type=unknown_type')).status).toBe(400);
    expect((await parserApp.request('/approvals?limit=101')).status).toBe(400);
    expect((await parserApp.request('/approvals?offset=-1')).status).toBe(400);

    expect(computeRiskLevel('invoice_draft', 95, 500000, null)).toBe('low');
    expect(computeRiskLevel('record_sale', 90, 200000, null)).toBe('medium');
    expect(computeRiskLevel('invoice_draft', 50, 200000, null)).toBe('high');
    expect(computeRiskLevel('invoice_draft', 95, 10000000, null)).toBe('high');
    expect(computeRiskLevel('invoice_draft', 95, 100000, 'Mirip draf lain')).toBe('high');

    const enriched = toApprovalResource(
      makeDraftRow({
        status: 'failed',
        rejection_reason: 'Catatan',
        execution_error: 'Stok habis',
        retry_count: 2,
        contact_id: CONTACT_WS_B,
        context_file_id: CONTEXT_WS_B,
        agent_run_id: DRAFT_ID,
        payload: {
          reference_no: 'PO-001',
          user_id: OWNER_ID,
          workspace_id: WORKSPACE_A,
          idempotency_key: 'secret-idem',
          items: [{ qty: 2, note: 'ok' }],
        },
      }),
    );
    expect(enriched.rejection_reason).toBe('Catatan');
    expect(enriched.execution_error).toBe('Stok habis');
    expect(enriched.retry_count).toBe(2);
    expect(enriched.contact_id).toBe(CONTACT_WS_B);
    expect(enriched.context_file_id).toBe(CONTEXT_WS_B);
    expect(enriched.agent_run_id).toBe(DRAFT_ID);
    expect(enriched.payload).toEqual({
      reference_no: 'PO-001',
      items: [{ qty: 2, note: 'ok' }],
    });
  });

  test('decideApproval persists rejection_reason, logs decision_note, and enforces max length', async () => {
    const withNoteEnv = createFakeRepo([makeDraftRow()]);
    const { queue } = createFakeQueue();
    const rejectedWithNote = await decideApproval(
      DRAFT_ID,
      { decision: 'reject', decision_note: '  Harga terlalu tinggi  ' },
      OWNER_ID,
      WORKSPACE_A,
      withNoteEnv.repo,
      queue,
    );
    expect(rejectedWithNote.status).toBe('rejected');
    expect(rejectedWithNote.rejection_reason).toBe('Harga terlalu tinggi');
    expect(withNoteEnv.auditLogs[0]?.metadata.decision_note).toBe('Harga terlalu tinggi');

    const withoutNoteEnv = createFakeRepo([makeDraftRow()]);
    const rejectedNoNote = await decideApproval(
      DRAFT_ID,
      { decision: 'reject' },
      OWNER_ID,
      WORKSPACE_A,
      withoutNoteEnv.repo,
      queue,
    );
    expect(rejectedNoNote.rejection_reason).toBeNull();
    expect(withoutNoteEnv.auditLogs[0]?.metadata.decision_note).toBeUndefined();

    const approveWithNoteEnv = createFakeRepo([makeDraftRow()]);
    const approvedWithNote = await decideApproval(
      DRAFT_ID,
      { decision: 'approve', decision_note: 'Disetujui owner' },
      OWNER_ID,
      WORKSPACE_A,
      approveWithNoteEnv.repo,
      queue,
    );
    expect(approvedWithNote.status).toBe('approved');
    expect(approvedWithNote.rejection_reason).toBeNull();
    expect(approveWithNoteEnv.auditLogs[0]?.metadata.decision_note).toBe('Disetujui owner');

    const parserApp = new Hono();
    parserApp.onError(errorHandler);
    parserApp.patch('/approvals/:id/decision', async (c) => {
      parseApprovalIdParam(c);
      return c.json(await parseApprovalDecisionRequest(c));
    });
    expect(
      (
        await parserApp.request(`/approvals/${DRAFT_ID}/decision`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'reject', decision_note: 'x'.repeat(501) }),
        })
      ).status,
    ).toBe(400);
  });

  test('retryFailedApproval transitions failed to approved with versioned job key and strict guards', async () => {
    const { repo, rows, auditLogs } = createFakeRepo([
      makeDraftRow({
        status: 'failed',
        execution_error: 'Stok habis',
        retry_count: 0,
      }),
      makeDraftRow({
        id: '55555555-5555-4555-8555-555555555555',
        status: 'pending_review',
      }),
      makeDraftRow({
        id: '66666666-6666-4666-8666-666666666666',
        status: 'executed',
      }),
    ]);
    const { queue, enqueued } = createFakeQueue();

    const firstRetry = await retryFailedApproval(DRAFT_ID, OWNER_ID, WORKSPACE_A, repo, queue);
    expect(firstRetry.status).toBe('approved');
    expect(firstRetry.execution_error).toBeNull();
    expect(firstRetry.retry_count).toBe(1);
    expect(enqueued[0]?.idempotencyKey).toBe(`exec:${DRAFT_ID}:retry:1`);
    expect(auditLogs[0]?.event).toBe('approval_retried');
    expect(auditLogs[0]?.metadata.retry_count).toBe(1);

    await expect(
      retryFailedApproval(DRAFT_ID, OWNER_ID, WORKSPACE_A, repo, queue),
    ).rejects.toMatchObject({ statusCode: 409 });

    const target = rows[0];
    if (target !== undefined) {
      rows[0] = { ...target, status: 'failed', execution_error: 'Stok masih kurang' };
    }
    const secondRetry = await retryFailedApproval(DRAFT_ID, OWNER_ID, WORKSPACE_A, repo, queue);
    expect(secondRetry.retry_count).toBe(2);
    expect(enqueued[1]?.idempotencyKey).toBe(`exec:${DRAFT_ID}:retry:2`);

    for (const badId of [
      '55555555-5555-4555-8555-555555555555',
      '66666666-6666-4666-8666-666666666666',
    ]) {
      await expect(
        retryFailedApproval(badId, OWNER_ID, WORKSPACE_A, repo, queue),
      ).rejects.toMatchObject({ statusCode: 409 });
    }

    await expect(
      retryFailedApproval(DRAFT_ID, OTHER_USER_ID, WORKSPACE_A, repo, queue),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      retryFailedApproval(DRAFT_ID, OWNER_ID, WORKSPACE_B, repo, queue),
    ).rejects.toMatchObject({ statusCode: 404 });

    const { readFile } = await import('node:fs/promises');
    const txSource = await readFile(
      new URL('../../src/modules/approvals/approvals.transactions.ts', import.meta.url),
      'utf8',
    );
    expect(txSource).toContain("and status = 'failed'");
    expect(txSource).toContain('retry_count = retry_count + 1');
    expect(txSource).toContain('execution_error = null');
    expect(txSource).toContain('buildRetryJobIdempotencyKey');
  });

  test('decideApproval validates and forwards permission_scope for approved decisions', async () => {
    const capturedScopes: Array<string | undefined> = [];
    const base = createFakeRepo([
      makeDraftRow({ session_id: '77777777-7777-4777-8777-777777777777' }),
    ]);
    const repo: ApprovalsRepository = {
      ...base.repo,
      async decideWithOutbox(
        id,
        nextStatus,
        reviewedAt,
        userId,
        workspaceId,
        auditEntry,
        jobQueue,
        rejectionReason,
        permissionScope,
      ) {
        capturedScopes.push(permissionScope);
        return base.repo.decideWithOutbox(
          id,
          nextStatus,
          reviewedAt,
          userId,
          workspaceId,
          auditEntry,
          jobQueue,
          rejectionReason,
          permissionScope,
        );
      },
    };
    const { queue } = createFakeQueue();

    await decideApproval(
      DRAFT_ID,
      { decision: 'approve', permission_scope: 'session' },
      OWNER_ID,
      WORKSPACE_A,
      repo,
      queue,
    );
    expect(capturedScopes).toEqual(['session']);
    expect(base.auditLogs[0]?.metadata.permission_scope).toBe('session');

    const rejectEnv = createFakeRepo([makeDraftRow()]);
    const rejectScopes: Array<string | undefined> = [];
    const rejectRepo: ApprovalsRepository = {
      ...rejectEnv.repo,
      async decideWithOutbox(
        id,
        nextStatus,
        reviewedAt,
        userId,
        workspaceId,
        auditEntry,
        jobQueue,
        rejectionReason,
        permissionScope,
      ) {
        rejectScopes.push(permissionScope);
        return rejectEnv.repo.decideWithOutbox(
          id,
          nextStatus,
          reviewedAt,
          userId,
          workspaceId,
          auditEntry,
          jobQueue,
          rejectionReason,
          permissionScope,
        );
      },
    };
    await decideApproval(
      DRAFT_ID,
      { decision: 'reject', permission_scope: 'always' },
      OWNER_ID,
      WORKSPACE_A,
      rejectRepo,
      queue,
    );
    expect(rejectScopes).toEqual([undefined]);

    const parserApp = new Hono();
    parserApp.onError(errorHandler);
    parserApp.patch('/approvals/:id/decision', async (c) => {
      parseApprovalIdParam(c);
      return c.json(await parseApprovalDecisionRequest(c));
    });
    expect(
      (
        await parserApp.request(`/approvals/${DRAFT_ID}/decision`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'approve', permission_scope: 'forever' }),
        })
      ).status,
    ).toBe(400);

    const { readFile } = await import('node:fs/promises');
    const txSource = await readFile(
      new URL('../../src/modules/approvals/approvals.transactions.ts', import.meta.url),
      'utf8',
    );
    expect(txSource).toContain('public.chat_session_policies');
    expect(txSource).toContain('public.workspace_action_policies');
  });

  test('decideApprovalInTransaction returns 400 for session scope without session_id', async () => {
    const queries: string[] = [];
    const { queue, enqueued } = createFakeQueue();
    const auditEntry: AuditLogInputDto = {
      user_id: OWNER_ID,
      workspace_id: WORKSPACE_A,
      entity_type: 'action_draft',
      entity_id: DRAFT_ID,
      event: 'approval_approved',
      metadata: { decision: 'approve', permission_scope: 'session' },
    };

    const txWithoutSession = {
      async query(text: string) {
        queries.push(text);
        if (text.includes('update public.action_drafts')) {
          return [makeDraftRow({ status: 'approved', session_id: null })];
        }
        return [];
      },
    };

    await expect(
      decideApprovalInTransaction(
        txWithoutSession,
        DRAFT_ID,
        'approved',
        '2026-12-24T10:00:00.000Z',
        OWNER_ID,
        WORKSPACE_A,
        auditEntry,
        queue,
        null,
        'session',
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(queries.some((q) => q.includes('insert into public.audit_logs'))).toBe(false);
    expect(queries.some((q) => q.includes('public.chat_session_policies'))).toBe(false);
    expect(enqueued).toHaveLength(0);

    const sessionQueries: string[] = [];
    const txWithSession = {
      async query(text: string) {
        sessionQueries.push(text);
        if (text.includes('update public.action_drafts')) {
          return [
            makeDraftRow({
              status: 'approved',
              session_id: '77777777-7777-4777-8777-777777777777',
            }),
          ];
        }
        return [];
      },
    };

    const approved = await decideApprovalInTransaction(
      txWithSession,
      DRAFT_ID,
      'approved',
      '2026-12-24T10:00:00.000Z',
      OWNER_ID,
      WORKSPACE_A,
      auditEntry,
      queue,
      null,
      'session',
    );
    expect(approved?.status).toBe('approved');
    expect(sessionQueries.some((q) => q.includes('insert into public.audit_logs'))).toBe(true);
    expect(sessionQueries.some((q) => q.includes('public.chat_session_policies'))).toBe(true);
    expect(enqueued).toHaveLength(1);
  });
});
