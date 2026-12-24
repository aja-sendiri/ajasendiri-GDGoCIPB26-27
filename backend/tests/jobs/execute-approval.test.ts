import { describe, expect, test } from 'bun:test';
import {
  createExecuteApprovalJobHandler,
  executeApprovalDraft,
} from '../../src/jobs/handlers/execute-approval.js';
import { buildExecutorTx } from '../../src/jobs/handlers/execute-approval.repository.js';
import type {
  ApprovalExecutorRepository,
  ApprovalExecutorTx,
  ExecutableDraftRow,
  NotificationInsertInput,
  StockMovementInsertInput,
  TransactionUpsertInput,
} from '../../src/jobs/handlers/execute-approval.dto.js';
import type { AuditLogInputDto } from '../../src/modules/approvals/approvals.dto.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';

function makeDraft(overrides: Partial<ExecutableDraftRow> = {}): ExecutableDraftRow {
  return {
    id: DRAFT_ID,
    user_id: OWNER_ID,
    workspace_id: WORKSPACE_A,
    action_type: 'record_purchase',
    title: 'Beli Arabika',
    summary: null,
    payload: { items: [{ product_id: PRODUCT_ID, qty: 10 }] },
    total_amount: 1000000,
    contact_id: null,
    status: 'approved',
    ...overrides,
  };
}

function createFakeExecutorRepo(
  initialDrafts: ExecutableDraftRow[],
  initialProducts: Array<{
    id: string;
    user_id: string;
    workspace_id: string;
    name: string;
    stock_qty: number;
  }> = [],
) {
  const drafts = new Map(initialDrafts.map((row) => [row.id, { ...row }]));
  const products = new Map(initialProducts.map((row) => [row.id, { ...row }]));
  const transactions = new Map<string, TransactionUpsertInput & { id: string }>();
  const movements: StockMovementInsertInput[] = [];
  const auditLogs: AuditLogInputDto[] = [];
  const notifications: NotificationInsertInput[] = [];
  const queuedEmails: string[] = [];
  let failOnTransaction = false;
  let failMidTransaction = false;
  let markFailedCalls = 0;
  let failAdjustProduct = false;
  let failMarkExecuted = false;

  const repo: ApprovalExecutorRepository = {
    async findDraft(draftId, userId, workspaceId) {
      const row = drafts.get(draftId);
      if (row === undefined || row.user_id !== userId || row.workspace_id !== workspaceId) {
        return null;
      }
      return { ...row };
    },

    async runInTransaction(fn) {
      if (failOnTransaction) {
        failOnTransaction = false;
        throw new Error('pg connection dropped postgres://admin:secret@db.internal:5432/postgres');
      }

      const snapshotDrafts = new Map(drafts);
      const snapshotProducts = new Map(
        [...products.entries()].map(([k, v]) => [k, { ...v }]),
      );
      const snapshotTx = new Map(transactions);
      const snapshotMovements = [...movements];
      const snapshotAudit = [...auditLogs];
      const snapshotNotif = [...notifications];

      const tx: ApprovalExecutorTx = {
        async claimApprovedDraft(draftId, userId, workspaceId) {
          const row = drafts.get(draftId);
          if (
            row === undefined ||
            row.user_id !== userId ||
            row.workspace_id !== workspaceId ||
            row.status !== 'approved'
          ) {
            return null;
          }
          const executing = { ...row, status: 'executing' as const };
          drafts.set(draftId, executing);
          return { ...executing };
        },
        async upsertTransaction(input) {
          if (failMidTransaction) {
            failMidTransaction = false;
            throw new Error(
              'connection reset mid-tx postgres://admin:secret@db.internal:5432/postgres',
            );
          }
          const existing = transactions.get(input.action_draft_id);
          const id = existing?.id ?? `tx-${transactions.size + 1}`;
          transactions.set(input.action_draft_id, { ...input, id });
          return { id };
        },
        async getProductForUser(productId, userId, workspaceId) {
          const prod = products.get(productId);
          if (
            prod === undefined ||
            prod.user_id !== userId ||
            prod.workspace_id !== workspaceId
          ) {
            return null;
          }
          return { id: prod.id, name: prod.name, stock_qty: prod.stock_qty };
        },
        async adjustProductStock(productId, userId, workspaceId, deltaQty) {
          if (failAdjustProduct) {
            return null;
          }
          const prod = products.get(productId);
          if (
            prod === undefined ||
            prod.user_id !== userId ||
            prod.workspace_id !== workspaceId
          ) {
            return null;
          }
          const updated = { ...prod, stock_qty: prod.stock_qty + deltaQty };
          products.set(productId, updated);
          return { id: updated.id, name: updated.name, stock_qty: updated.stock_qty };
        },
        async insertStockMovement(input) {
          movements.push(input);
        },
        async markDraftExecuted(draftId, userId, workspaceId) {
          if (failMarkExecuted) {
            return false;
          }
          const row = drafts.get(draftId);
          if (
            row === undefined ||
            row.user_id !== userId ||
            row.workspace_id !== workspaceId ||
            row.status !== 'executing'
          ) {
            return false;
          }
          drafts.set(draftId, { ...row, status: 'executed' });
          return true;
        },
        async insertAuditLog(entry) {
          auditLogs.push(entry);
        },
        async insertNotification(input) {
          notifications.push(input);
        },
        async enqueueContactEmail(draft) {
          queuedEmails.push(draft.id);
        },
      };

      try {
        return await fn(tx);
      } catch (error: unknown) {
        drafts.clear();
        for (const [k, v] of snapshotDrafts) drafts.set(k, v);
        products.clear();
        for (const [k, v] of snapshotProducts) products.set(k, v);
        transactions.clear();
        for (const [k, v] of snapshotTx) transactions.set(k, v);
        movements.splice(0, movements.length, ...snapshotMovements);
        auditLogs.splice(0, auditLogs.length, ...snapshotAudit);
        notifications.splice(0, notifications.length, ...snapshotNotif);
        throw error;
      }
    },

    async markDraftFailed(draftId, userId, workspaceId, _sanitizedError, auditEntry, notification) {
      markFailedCalls += 1;
      const row = drafts.get(draftId);
      if (
        row === undefined ||
        row.user_id !== userId ||
        row.workspace_id !== workspaceId ||
        (row.status !== 'approved' && row.status !== 'executing')
      ) {
        return false;
      }
      drafts.set(draftId, { ...row, status: 'failed' });
      auditLogs.push(auditEntry);
      notifications.push(notification);
      return true;
    },
  };

  return {
    repo,
    drafts,
    products,
    transactions,
    movements,
    auditLogs,
    notifications,
    queuedEmails,
    getMarkFailedCalls: () => markFailedCalls,
    triggerInfraError: () => {
      failOnTransaction = true;
    },
    triggerMidTransactionError: () => {
      failMidTransaction = true;
    },
    triggerAdjustStockNull: () => {
      failAdjustProduct = true;
    },
    triggerMarkExecutedFalse: () => {
      failMarkExecuted = true;
    },
  };
}

describe('post-approval executor', () => {
  test('executes record_purchase, record_sale, and stock_adjustment idempotently with stock deltas', async () => {
    const purchaseEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-buy', action_type: 'record_purchase' })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );

    const buyResult = await executeApprovalDraft('d-buy', OWNER_ID, WORKSPACE_A, purchaseEnv.repo);
    expect(buyResult.status).toBe('executed');
    expect(purchaseEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(15);
    expect(purchaseEnv.transactions.size).toBe(1);
    expect(purchaseEnv.transactions.get('d-buy')?.workspace_id).toBe(WORKSPACE_A);
    expect(purchaseEnv.movements.length).toBe(1);
    expect(purchaseEnv.movements[0]?.workspace_id).toBe(WORKSPACE_A);
    expect(purchaseEnv.notifications.length).toBe(1);
    expect(purchaseEnv.notifications[0]?.workspace_id).toBe(WORKSPACE_A);

    const replayBuy = await executeApprovalDraft('d-buy', OWNER_ID, WORKSPACE_A, purchaseEnv.repo);
    expect(replayBuy.status).toBe('noop_already_executed');
    expect(purchaseEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(15);
    expect(purchaseEnv.movements.length).toBe(1);

    const saleEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-sell',
          action_type: 'record_sale',
          payload: { items: [{ product_id: PRODUCT_ID, qty: 4 }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 10 }],
    );
    expect((await executeApprovalDraft('d-sell', OWNER_ID, WORKSPACE_A, saleEnv.repo)).status).toBe(
      'executed',
    );
    expect(saleEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(6);

    const adjEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-adj',
          action_type: 'stock_adjustment',
          payload: { items: [{ product_id: PRODUCT_ID, delta_qty: -2, reason: 'Rusak' }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 10 }],
    );
    expect((await executeApprovalDraft('d-adj', OWNER_ID, WORKSPACE_A, adjEnv.repo)).status).toBe(
      'executed',
    );
    expect(adjEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(8);
    expect(adjEnv.transactions.get('d-adj')?.type).toBe('adjustment');
  });

  test('executes purchase_order_draft, invoice_draft, and followup_message and queues their emails', async () => {
    const env = createFakeExecutorRepo([
      makeDraft({ id: 'd-po', action_type: 'purchase_order_draft', title: 'PO Supplier' }),
      makeDraft({ id: 'd-inv', action_type: 'invoice_draft', title: 'Invoice A' }),
      makeDraft({
        id: 'd-fu',
        action_type: 'followup_message',
        title: 'Pengingat Tagihan',
        payload: { message: 'Halo, mohon konfirmasi pembayaran.' },
      }),
    ]);

    expect((await executeApprovalDraft('d-po', OWNER_ID, WORKSPACE_A, env.repo)).status).toBe(
      'executed',
    );
    expect(env.transactions.get('d-po')?.type).toBe('purchase');
    expect(env.transactions.get('d-po')?.status).toBe('draft');
    expect(env.transactions.get('d-po')?.workspace_id).toBe(WORKSPACE_A);

    expect((await executeApprovalDraft('d-inv', OWNER_ID, WORKSPACE_A, env.repo)).status).toBe(
      'executed',
    );
    expect(env.transactions.get('d-inv')?.type).toBe('sale');
    expect(env.transactions.get('d-inv')?.status).toBe('draft');

    expect((await executeApprovalDraft('d-fu', OWNER_ID, WORKSPACE_A, env.repo)).status).toBe(
      'executed',
    );
    expect(env.transactions.has('d-fu')).toBe(false);
    expect(env.notifications.length).toBe(3);
    expect(env.notifications[2]?.channel).toBe('in_app');
    expect(env.notifications[2]?.body).toContain('mohon konfirmasi pembayaran');
    expect(env.queuedEmails).toEqual(['d-po', 'd-inv', 'd-fu']);
  });

  test('does not queue emails for stock records or non-email followups', async () => {
    const env = createFakeExecutorRepo([
      makeDraft({ id: 'd-rec', action_type: 'record_purchase', payload: {} }),
      makeDraft({
        id: 'd-wa',
        action_type: 'followup_message',
        payload: { channel: 'whatsapp', message: 'Halo' },
      }),
    ]);
    await executeApprovalDraft('d-rec', OWNER_ID, WORKSPACE_A, env.repo);
    await executeApprovalDraft('d-wa', OWNER_ID, WORKSPACE_A, env.repo);
    expect(env.drafts.get('d-rec')?.status).toBe('executed');
    expect(env.drafts.get('d-wa')?.status).toBe('executed');
    expect(env.queuedEmails).toEqual([]);
  });

  test('transitions missing, cross-tenant, and cross-workspace product plus insufficient stock to failed', async () => {
    const missingEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-miss',
          action_type: 'stock_adjustment',
          payload: { items: [{ product_id: PRODUCT_ID, delta_qty: 5 }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OTHER_ID, workspace_id: WORKSPACE_A, name: 'Milik Orang Lain', stock_qty: 100 }],
    );

    const missOut = await executeApprovalDraft('d-miss', OWNER_ID, WORKSPACE_A, missingEnv.repo);
    expect(missOut.status).toBe('failed');
    expect(missingEnv.drafts.get('d-miss')?.status).toBe('failed');
    expect(missingEnv.notifications[0]?.title).toBe('Eksekusi draf gagal');

    const crossWsProductEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-cross-ws-prod',
          action_type: 'record_purchase',
          payload: { items: [{ product_id: PRODUCT_ID, qty: 5 }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_B, name: 'Outlet Lain', stock_qty: 10 }],
    );
    const crossWsOut = await executeApprovalDraft(
      'd-cross-ws-prod',
      OWNER_ID,
      WORKSPACE_A,
      crossWsProductEnv.repo,
    );
    expect(crossWsOut.status).toBe('failed');
    expect(crossWsProductEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(10);
    expect(crossWsProductEnv.movements.length).toBe(0);

    const lowStockEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-low',
          action_type: 'record_sale',
          payload: { items: [{ product_id: PRODUCT_ID, qty: 20 }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 3 }],
    );

    const lowOut = await executeApprovalDraft('d-low', OWNER_ID, WORKSPACE_A, lowStockEnv.repo);
    expect(lowOut.status).toBe('failed');
    expect(lowStockEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(3);
    expect(lowStockEnv.transactions.size).toBe(0);
    expect(lowStockEnv.notifications[0]?.body).toContain('tidak mencukupi');
  });

  test('cross-tenant and cross-workspace executions are skipped and invalid job payload fails validation', async () => {
    const env = createFakeExecutorRepo(
      [makeDraft({ id: DRAFT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );

    const crossTenant = await executeApprovalDraft(DRAFT_ID, OTHER_ID, WORKSPACE_A, env.repo);
    expect(crossTenant.status).toBe('skipped');
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('approved');

    const crossWorkspace = await executeApprovalDraft(DRAFT_ID, OWNER_ID, WORKSPACE_B, env.repo);
    expect(crossWorkspace.status).toBe('skipped');
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('approved');

    const handler = createExecuteApprovalJobHandler(env.repo);
    await expect(
      handler({
        workerId: 'w-1',
        signal: new AbortController().signal,
        job: {
          id: 'job-missing-ws',
          job_type: 'execute_approved_action',
          workspace_id: null,
          payload: { draft_id: DRAFT_ID, user_id: OWNER_ID },
          idempotency_key: `exec:${DRAFT_ID}`,
          status: 'running',
          attempts: 1,
          max_attempts: 3,
          run_after: new Date().toISOString(),
          locked_at: new Date().toISOString(),
          locked_until: new Date().toISOString(),
          worker_id: 'w-1',
          last_error: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      }),
    ).rejects.toThrow('Invalid execute_approved_action job payload.');

    env.triggerInfraError();
    let thrown: unknown;
    try {
      await handler({
        workerId: 'w-1',
        signal: new AbortController().signal,
        job: {
          id: 'job-1',
          job_type: 'execute_approved_action',
          workspace_id: WORKSPACE_A,
          payload: { draft_id: DRAFT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A },
          idempotency_key: `exec:${DRAFT_ID}`,
          status: 'running',
          attempts: 1,
          max_attempts: 3,
          run_after: new Date().toISOString(),
          locked_at: new Date().toISOString(),
          locked_until: new Date().toISOString(),
          worker_id: 'w-1',
          last_error: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });
    } catch (error: unknown) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    if (thrown instanceof Error) {
      expect(thrown.message).not.toContain('secret');
      expect(thrown.message).not.toContain('db.internal');
    }
    expect(env.getMarkFailedCalls()).toBe(0);
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('approved');
    expect(env.notifications.length).toBe(0);

    const retryOutcome = await executeApprovalDraft(DRAFT_ID, OWNER_ID, WORKSPACE_A, env.repo);
    expect(retryOutcome.status).toBe('executed');
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('executed');
    expect(env.products.get(PRODUCT_ID)?.stock_qty).toBe(15);
  });

  test('stock locking SQL includes FOR UPDATE, workspace filter, and non-negative guard', async () => {
    const queries: string[] = [];
    const tx = buildExecutorTx({
      async query(text) {
        queries.push(text.replace(/\s+/g, ' ').trim().toLowerCase());
        return [{ id: PRODUCT_ID, name: 'Arabika', stock_qty: 5 }];
      },
    });
    await tx.getProductForUser(PRODUCT_ID, OWNER_ID, WORKSPACE_A);
    await tx.adjustProductStock(PRODUCT_ID, OWNER_ID, WORKSPACE_A, -2);
    await tx.markDraftExecuted(DRAFT_ID, OWNER_ID, WORKSPACE_A, '2026-12-23T03:00:00.000Z');
    expect(queries[0]).toContain('for update');
    expect(queries[0]).toContain('and workspace_id = $3');
    expect(queries[1]).toContain('and workspace_id = $3');
    expect(queries[1]).toContain('($4 >= 0 or stock_qty + $4 >= 0)');
    expect(queries[2]).toContain('execution_error = null');

    const nullAdjustEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-race-stock',
          action_type: 'record_sale',
          payload: { items: [{ product_id: PRODUCT_ID, qty: 2 }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );
    nullAdjustEnv.triggerAdjustStockNull();
    const raceOut = await executeApprovalDraft('d-race-stock', OWNER_ID, WORKSPACE_A, nullAdjustEnv.repo);
    expect(raceOut.status).toBe('failed');
    expect(nullAdjustEnv.movements.length).toBe(0);
    expect(nullAdjustEnv.transactions.size).toBe(0);

    const conflictEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-state-conflict', action_type: 'record_purchase' })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );
    conflictEnv.triggerMarkExecutedFalse();
    const conflictOut = await executeApprovalDraft(
      'd-state-conflict',
      OWNER_ID,
      WORKSPACE_A,
      conflictEnv.repo,
    );
    expect(conflictOut.status).toBe('skipped');
    expect(conflictEnv.auditLogs.length).toBe(0);
    expect(conflictEnv.notifications.length).toBe(0);
    expect(conflictEnv.getMarkFailedCalls()).toBe(0);
    expect(conflictEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(5);
  });

  test('mid-transaction crash rolls back executing claim to approved for retry and concurrent execution runs once', async () => {
    const midTxEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-mid-tx', action_type: 'record_purchase' })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );
    midTxEnv.triggerMidTransactionError();

    let midTxError: unknown;
    try {
      await executeApprovalDraft('d-mid-tx', OWNER_ID, WORKSPACE_A, midTxEnv.repo);
    } catch (error: unknown) {
      midTxError = error;
    }
    expect(midTxError).toBeInstanceOf(Error);
    if (midTxError instanceof Error) {
      expect(midTxError.message).not.toContain('secret');
    }
    expect(midTxEnv.drafts.get('d-mid-tx')?.status).toBe('approved');
    expect(midTxEnv.getMarkFailedCalls()).toBe(0);

    const retryOut = await executeApprovalDraft('d-mid-tx', OWNER_ID, WORKSPACE_A, midTxEnv.repo);
    expect(retryOut.status).toBe('executed');
    expect(midTxEnv.drafts.get('d-mid-tx')?.status).toBe('executed');
    expect(midTxEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(15);

    const concurrentEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-conc', action_type: 'record_purchase' })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, name: 'Arabika', stock_qty: 5 }],
    );
    const [first, second] = await Promise.all([
      executeApprovalDraft('d-conc', OWNER_ID, WORKSPACE_A, concurrentEnv.repo),
      executeApprovalDraft('d-conc', OWNER_ID, WORKSPACE_A, concurrentEnv.repo),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses[0]).toBe('executed');
    expect(statuses[1] === 'skipped' || statuses[1] === 'noop_already_executed').toBe(true);
    expect(concurrentEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(15);
    expect(concurrentEnv.movements.length).toBe(1);
  });

  test('markDraftFailed SQL stores execution_error without overwriting summary', async () => {
    const { readFile } = await import('node:fs/promises');
    const source = await readFile(
      new URL('../../src/jobs/handlers/execute-approval.repository.ts', import.meta.url),
      'utf8',
    );
    expect(source).toContain('execution_error = left($4, 1000)');
    expect(source).not.toContain('summary = coalesce(summary');
  });
});
