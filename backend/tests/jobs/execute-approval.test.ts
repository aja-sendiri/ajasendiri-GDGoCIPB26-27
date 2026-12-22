import { describe, expect, test } from 'bun:test';
import {
  createExecuteApprovalJobHandler,
  executeApprovalDraft,
} from '../../src/jobs/handlers/execute-approval.js';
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
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';

function makeDraft(overrides: Partial<ExecutableDraftRow> = {}): ExecutableDraftRow {
  return {
    id: DRAFT_ID,
    user_id: OWNER_ID,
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
  initialProducts: Array<{ id: string; user_id: string; name: string; stock_qty: number }> = [],
) {
  const drafts = new Map(initialDrafts.map((row) => [row.id, { ...row }]));
  const products = new Map(initialProducts.map((row) => [row.id, { ...row }]));
  const transactions = new Map<string, TransactionUpsertInput & { id: string }>();
  const movements: StockMovementInsertInput[] = [];
  const auditLogs: AuditLogInputDto[] = [];
  const notifications: NotificationInsertInput[] = [];
  let failOnTransaction = false;

  const repo: ApprovalExecutorRepository = {
    async findDraft(draftId, userId) {
      const row = drafts.get(draftId);
      if (row === undefined || row.user_id !== userId) {
        return null;
      }
      return { ...row };
    },

    async claimApprovedDraft(draftId, userId) {
      const row = drafts.get(draftId);
      if (row === undefined || row.user_id !== userId || row.status !== 'approved') {
        return null;
      }
      const executing = { ...row, status: 'executing' as const };
      drafts.set(draftId, executing);
      return { ...executing };
    },

    async runInTransaction(fn) {
      if (failOnTransaction) {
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
        async upsertTransaction(input) {
          const existing = transactions.get(input.action_draft_id);
          const id = existing?.id ?? `tx-${transactions.size + 1}`;
          transactions.set(input.action_draft_id, { ...input, id });
          return { id };
        },
        async getProductForUser(productId, userId) {
          const prod = products.get(productId);
          if (prod === undefined || prod.user_id !== userId) {
            return null;
          }
          return { id: prod.id, name: prod.name, stock_qty: prod.stock_qty };
        },
        async adjustProductStock(productId, userId, deltaQty) {
          const prod = products.get(productId);
          if (prod === undefined || prod.user_id !== userId) {
            return null;
          }
          const updated = { ...prod, stock_qty: prod.stock_qty + deltaQty };
          products.set(productId, updated);
          return { id: updated.id, name: updated.name, stock_qty: updated.stock_qty };
        },
        async insertStockMovement(input) {
          movements.push(input);
        },
        async markDraftExecuted(draftId, userId) {
          const row = drafts.get(draftId);
          if (row === undefined || row.user_id !== userId || row.status !== 'executing') {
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

    async markDraftFailed(draftId, userId, _sanitizedError, auditEntry, notification) {
      const row = drafts.get(draftId);
      if (row === undefined || row.user_id !== userId || row.status !== 'executing') {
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
    triggerInfraError: () => {
      failOnTransaction = true;
    },
  };
}

describe('post-approval executor', () => {
  test('executes record_purchase, record_sale, and stock_adjustment idempotently with stock deltas', async () => {
    const purchaseEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-buy', action_type: 'record_purchase' })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, name: 'Arabika', stock_qty: 5 }],
    );

    const buyResult = await executeApprovalDraft('d-buy', OWNER_ID, purchaseEnv.repo);
    expect(buyResult.status).toBe('executed');
    expect(purchaseEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(15);
    expect(purchaseEnv.transactions.size).toBe(1);
    expect(purchaseEnv.movements.length).toBe(1);
    expect(purchaseEnv.notifications.length).toBe(1);

    const replayBuy = await executeApprovalDraft('d-buy', OWNER_ID, purchaseEnv.repo);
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
      [{ id: PRODUCT_ID, user_id: OWNER_ID, name: 'Arabika', stock_qty: 10 }],
    );
    expect((await executeApprovalDraft('d-sell', OWNER_ID, saleEnv.repo)).status).toBe('executed');
    expect(saleEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(6);

    const adjEnv = createFakeExecutorRepo(
      [
        makeDraft({
          id: 'd-adj',
          action_type: 'stock_adjustment',
          payload: { items: [{ product_id: PRODUCT_ID, delta_qty: -2, reason: 'Rusak' }] },
        }),
      ],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, name: 'Arabika', stock_qty: 10 }],
    );
    expect((await executeApprovalDraft('d-adj', OWNER_ID, adjEnv.repo)).status).toBe('executed');
    expect(adjEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(8);
    expect(adjEnv.transactions.get('d-adj')?.type).toBe('adjustment');
  });

  test('executes purchase_order_draft, invoice_draft, and followup_message without external sending', async () => {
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

    expect((await executeApprovalDraft('d-po', OWNER_ID, env.repo)).status).toBe('executed');
    expect(env.transactions.get('d-po')?.type).toBe('purchase');
    expect(env.transactions.get('d-po')?.status).toBe('draft');

    expect((await executeApprovalDraft('d-inv', OWNER_ID, env.repo)).status).toBe('executed');
    expect(env.transactions.get('d-inv')?.type).toBe('sale');
    expect(env.transactions.get('d-inv')?.status).toBe('draft');

    expect((await executeApprovalDraft('d-fu', OWNER_ID, env.repo)).status).toBe('executed');
    expect(env.transactions.has('d-fu')).toBe(false);
    expect(env.notifications.length).toBe(3);
    expect(env.notifications[2]?.channel).toBe('in_app');
    expect(env.notifications[2]?.body).toContain('mohon konfirmasi pembayaran');
  });

  test('transitions missing/cross-tenant product and insufficient stock to failed with Bahasa Indonesia notification', async () => {
    const missingEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-miss', action_type: 'stock_adjustment', payload: { items: [{ product_id: PRODUCT_ID, delta_qty: 5 }] } })],
      [{ id: PRODUCT_ID, user_id: OTHER_ID, name: 'Milik Orang Lain', stock_qty: 100 }],
    );

    const missOut = await executeApprovalDraft('d-miss', OWNER_ID, missingEnv.repo);
    expect(missOut.status).toBe('failed');
    expect(missingEnv.drafts.get('d-miss')?.status).toBe('failed');
    expect(missingEnv.notifications[0]?.title).toBe('Eksekusi draf gagal');
    expect(missingEnv.notifications[0]?.body).toContain('bukan milik akun Anda');

    const lowStockEnv = createFakeExecutorRepo(
      [makeDraft({ id: 'd-low', action_type: 'record_sale', payload: { items: [{ product_id: PRODUCT_ID, qty: 20 }] } })],
      [{ id: PRODUCT_ID, user_id: OWNER_ID, name: 'Arabika', stock_qty: 3 }],
    );

    const lowOut = await executeApprovalDraft('d-low', OWNER_ID, lowStockEnv.repo);
    expect(lowOut.status).toBe('failed');
    expect(lowStockEnv.products.get(PRODUCT_ID)?.stock_qty).toBe(3);
    expect(lowStockEnv.transactions.size).toBe(0);
    expect(lowStockEnv.notifications[0]?.body).toContain('tidak mencukupi');
  });

  test('cross-tenant execution is skipped and infra errors are sanitized without leaking DB URI', async () => {
    const env = createFakeExecutorRepo([makeDraft({ id: DRAFT_ID, user_id: OWNER_ID })]);

    const crossTenant = await executeApprovalDraft(DRAFT_ID, OTHER_ID, env.repo);
    expect(crossTenant.status).toBe('skipped');
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('approved');

    env.triggerInfraError();
    const handler = createExecuteApprovalJobHandler(env.repo);
    let thrown: unknown;
    try {
      await handler({
        workerId: 'w-1',
        signal: new AbortController().signal,
        job: {
          id: 'job-1',
          job_type: 'execute_approved_action',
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
      });
    } catch (error: unknown) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    if (thrown instanceof Error) {
      expect(thrown.message).not.toContain('secret');
      expect(thrown.message).not.toContain('db.internal');
    }
    expect(env.drafts.get(DRAFT_ID)?.status).toBe('failed');
    expect(env.notifications[0]?.body).not.toContain('secret');
  });
});
