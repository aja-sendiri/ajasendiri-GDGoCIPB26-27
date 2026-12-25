import { describe, expect, test } from 'bun:test';
import { AppException } from '../../../src/exceptions/app-exception.js';
import type { ActionDraftRowDto, ApprovalsRepository } from '../../../src/modules/approvals/approvals.dto.js';
import {
  createActionDraftInputSchema,
  createActionDraftTool,
  sanitizeDraftPayload,
} from '../../../src/modules/chat/tools/draft-tool.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const MESSAGE_ID = '44444444-4444-4444-8444-444444444444';
const RUN_ID = '55555555-5555-4555-8555-555555555555';
const OWNER_CONTACT_ID = '66666666-6666-4666-8666-666666666666';
const OTHER_CONTACT_ID = '77777777-7777-4777-8777-777777777777';
const WS_B_CONTACT_ID = '88888888-8888-4888-8888-000000000001';
const WS_B_FILE_ID = '88888888-8888-4888-8888-000000000002';

function createFakeDraftDeps() {
  const drafts: ActionDraftRowDto[] = [];
  const contacts = new Map<string, { userId: string; workspaceId: string }>([
    [OWNER_CONTACT_ID, { userId: OWNER_ID, workspaceId: WORKSPACE_A }],
    [OTHER_CONTACT_ID, { userId: OTHER_ID, workspaceId: WORKSPACE_A }],
    [WS_B_CONTACT_ID, { userId: OWNER_ID, workspaceId: WORKSPACE_B }],
  ]);
  const files = new Map<string, { userId: string; workspaceId: string }>([
    [WS_B_FILE_ID, { userId: OWNER_ID, workspaceId: WORKSPACE_B }],
  ]);

  let seq = 0;
  let simulateRaceOnce = false;

  const approvalsRepo: ApprovalsRepository = {
    async list(query, userId, workspaceId) {
      return drafts.filter(
        (row) =>
          row.user_id === userId &&
          row.workspace_id === workspaceId &&
          (query.status === undefined || row.status === query.status),
      );
    },
    async findById(id, userId, workspaceId) {
      return (
        drafts.find(
          (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async findByIdempotencyKey(key, userId, workspaceId) {
      return (
        drafts.find(
          (row) =>
            row.idempotency_key === key &&
            row.user_id === userId &&
            row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async contextFileExists(contextFileId, userId, workspaceId) {
      const f = files.get(contextFileId);
      return f?.userId === userId && f.workspaceId === workspaceId;
    },
    async create(input, userId, workspaceId) {
      if (simulateRaceOnce) {
        simulateRaceOnce = false;
        const raced: ActionDraftRowDto = {
          id: '88888888-8888-4888-8888-888888888888',
          user_id: userId,
          workspace_id: workspaceId,
          action_type: input.action_type,
          title: input.title,
          summary: input.summary,
          payload: input.payload,
          confidence_score: input.confidence_score,
          total_amount: input.total_amount,
          status: 'pending_review',
          idempotency_key: input.idempotency_key,
          duplicate_warning: input.duplicate_warning,
          contact_id: input.contact_id ?? null,
          context_file_id: input.context_file_id ?? null,
          session_id: input.session_id ?? null,
          message_id: input.message_id ?? null,
          agent_run_id: input.agent_run_id ?? null,
          reviewed_at: null,
          executed_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        drafts.push(raced);
        throw new AppException(409, 'Duplicate approval draft');
      }

      seq += 1;
      const created: ActionDraftRowDto = {
        id: `99999999-9999-4999-8999-${String(seq).padStart(12, '0')}`,
        user_id: userId,
        workspace_id: workspaceId,
        action_type: input.action_type,
        title: input.title,
        summary: input.summary,
        payload: input.payload,
        confidence_score: input.confidence_score,
        total_amount: input.total_amount,
        status: 'pending_review',
        idempotency_key: input.idempotency_key,
        duplicate_warning: input.duplicate_warning,
        contact_id: input.contact_id ?? null,
        context_file_id: input.context_file_id ?? null,
        session_id: input.session_id ?? null,
        message_id: input.message_id ?? null,
        agent_run_id: input.agent_run_id ?? null,
        reviewed_at: null,
        executed_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      drafts.push(created);
      return created;
    },
    async transitionStatus() {
      return null;
    },
    async decideWithOutbox() {
      return null;
    },
    async deleteById() {
      return false;
    },
    async recordAuditLog() {
      return;
    },
  };

  return {
    drafts,
    approvalsRepo,
    contactsRepo: {
      async existsForUser(contactId: string, userId: string, workspaceId: string) {
        const c = contacts.get(contactId);
        return c?.userId === userId && c.workspaceId === workspaceId;
      },
    },
    triggerRaceOnNextCreate: () => {
      simulateRaceOnce = true;
    },
  };
}

describe('create_action_draft tool', () => {
  test('schema excludes tenant/status overrides and enforces positive amount and confidence bounds', () => {
    expect('user_id' in createActionDraftInputSchema.shape).toBe(false);
    expect('workspace_id' in createActionDraftInputSchema.shape).toBe(false);
    expect('status' in createActionDraftInputSchema.shape).toBe(false);
    expect('idempotency_key' in createActionDraftInputSchema.shape).toBe(false);

    expect(
      createActionDraftInputSchema.safeParse({
        action_type: 'record_sale',
        title: 'Jual kopi',
        total_amount: -5000,
      }).success,
    ).toBe(false);
    expect(
      createActionDraftInputSchema.safeParse({
        action_type: 'record_sale',
        title: 'Jual kopi',
        confidence_score: 120,
      }).success,
    ).toBe(false);
  });

  test('creates pending_review draft with traceability FKs, strips forbidden payload keys, and replays idempotently', async () => {
    const deps = createFakeDraftDeps();
    const draftTool = createActionDraftTool({
      userId: OWNER_ID,
      workspaceId: WORKSPACE_A,
      sessionId: SESSION_ID,
      messageId: MESSAGE_ID,
      runId: RUN_ID,
      approvalsRepo: deps.approvalsRepo,
      contactsRepo: deps.contactsRepo,
    });

    const first = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO Arabika 20 kg',
        summary: 'Pesan ulang stok menipis',
        total_amount: 2000000,
        confidence_score: 92,
        contact_id: OWNER_CONTACT_ID,
        payload: {
          qty: 20,
          status: 'executed',
          user_id: OTHER_ID,
          workspace_id: WORKSPACE_B,
          approved_at: '2026-12-22T00:00:00.000Z',
        },
      },
      { toolCallId: 'tc-create-1', messages: [] },
    );

    expect(first.ok).toBe(true);
    expect(first.idempotent_replay).toBe(false);
    expect(first.status).toBe('pending_review');
    expect(deps.drafts.length).toBe(1);
    expect(deps.drafts[0]?.workspace_id).toBe(WORKSPACE_A);
    expect(deps.drafts[0]?.idempotency_key).toBe(`${RUN_ID}:tc-create-1`);
    expect(deps.drafts[0]?.payload).toEqual({ qty: 20 });

    const replay = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO Arabika 20 kg',
        total_amount: 2000000,
        payload: {},
      },
      { toolCallId: 'tc-create-1', messages: [] },
    );
    expect(replay.ok).toBe(true);
    expect(replay.idempotent_replay).toBe(true);
    expect(replay.draft_id).toBe(first.draft_id);
    expect(deps.drafts.length).toBe(1);

    const similar = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO Arabika 20 kg',
        total_amount: 2000000,
        payload: {},
      },
      { toolCallId: 'tc-create-2', messages: [] },
    );
    expect(similar.ok).toBe(true);
    expect(similar.duplicate_warning).toContain('Terindikasi mirip');
  });

  test('rejects negative amount, cross-tenant, and cross-workspace references', async () => {
    const deps = createFakeDraftDeps();
    const draftTool = createActionDraftTool({
      userId: OWNER_ID,
      workspaceId: WORKSPACE_A,
      sessionId: SESSION_ID,
      messageId: MESSAGE_ID,
      runId: RUN_ID,
      approvalsRepo: deps.approvalsRepo,
      contactsRepo: deps.contactsRepo,
    });

    const negativeOut = await draftTool.execute(
      {
        action_type: 'record_purchase',
        title: 'Pembelian tidak valid',
        total_amount: -100,
        payload: {},
      },
      { toolCallId: 'tc-neg', messages: [] },
    );
    expect(negativeOut.ok).toBe(false);
    expect(negativeOut.error).toContain('lebih besar dari nol');

    const crossTenantOut = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO lintas tenant',
        contact_id: OTHER_CONTACT_ID,
        total_amount: 100000,
        payload: {},
      },
      { toolCallId: 'tc-cross', messages: [] },
    );
    expect(crossTenantOut.ok).toBe(false);
    expect(crossTenantOut.error).toContain('workspace aktif');

    const crossWorkspaceContact = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO kontak outlet lain',
        contact_id: WS_B_CONTACT_ID,
        total_amount: 100000,
        payload: {},
      },
      { toolCallId: 'tc-cross-ws-contact', messages: [] },
    );
    expect(crossWorkspaceContact.ok).toBe(false);

    const crossWorkspaceFile = await draftTool.execute(
      {
        action_type: 'purchase_order_draft',
        title: 'PO file outlet lain',
        context_file_id: WS_B_FILE_ID,
        total_amount: 100000,
        payload: {},
      },
      { toolCallId: 'tc-cross-ws-file', messages: [] },
    );
    expect(crossWorkspaceFile.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);
  });

  test('handles concurrent 409 unique conflict idempotently', async () => {
    const deps = createFakeDraftDeps();
    deps.triggerRaceOnNextCreate();
    const draftTool = createActionDraftTool({
      userId: OWNER_ID,
      workspaceId: WORKSPACE_A,
      sessionId: SESSION_ID,
      messageId: MESSAGE_ID,
      runId: RUN_ID,
      approvalsRepo: deps.approvalsRepo,
      contactsRepo: deps.contactsRepo,
    });

    const raced = await draftTool.execute(
      {
        action_type: 'invoice_draft',
        title: 'Invoice Pelanggan',
        total_amount: 500000,
        payload: {},
      },
      { toolCallId: 'tc-race', messages: [] },
    );

    expect(raced.ok).toBe(true);
    expect(raced.idempotent_replay).toBe(true);
    expect(raced.status).toBe('pending_review');
    expect(deps.drafts.length).toBe(1);
  });

  test('sanitizeDraftPayload strips prototype keys recursively across nested objects and arrays', () => {
    const hostile = JSON.parse(
      '{"ok":1,"__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2},"nested":{"keep":"yes","__proto__":{"x":1},"items":[{"constructor":"evil","val":42}]}}',
    ) as Record<string, unknown>;

    const cleaned = sanitizeDraftPayload(hostile);
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'prototype')).toBe(false);
    const nested = cleaned.nested as Record<string, unknown>;
    expect(nested.keep).toBe('yes');
    expect(Object.prototype.hasOwnProperty.call(nested, '__proto__')).toBe(false);
    const items = nested.items as Array<Record<string, unknown>>;
    expect(Object.prototype.hasOwnProperty.call(items[0] ?? {}, 'constructor')).toBe(false);
    expect(items[0]?.val).toBe(42);
  });

  test('rejects invalid stock_adjustment and record_purchase/record_sale payloads without creating draft', async () => {
    const validProductId = '77777777-7777-4777-8777-000000000101';
    const missingProductId = '77777777-7777-4777-8777-000000000999';
    const deps = createFakeDraftDeps();
    const productsRepo = {
      async existsForUser(productId: string, userId: string, workspaceId: string) {
        return (
          productId === validProductId &&
          userId === OWNER_ID &&
          workspaceId === WORKSPACE_A
        );
      },
    };
    const draftTool = createActionDraftTool({
      userId: OWNER_ID,
      workspaceId: WORKSPACE_A,
      sessionId: SESSION_ID,
      messageId: MESSAGE_ID,
      runId: RUN_ID,
      approvalsRepo: deps.approvalsRepo,
      contactsRepo: deps.contactsRepo,
      productsRepo,
    });

    const excelLikeRes = await draftTool.execute(
      {
        action_type: 'stock_adjustment',
        title: 'Penyesuaian Stok TokoHasan',
        payload: {
          items: [
            {
              no: 1,
              row: 2,
              name: 'Kopi Arabika',
              stok: 2,
              status_baru: 'Habis',
              status_lama: 'Menipis',
            },
          ],
        },
      },
      { toolCallId: 'tc-tokohasan', messages: [] },
    );
    expect(excelLikeRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const zeroDeltaRes = await draftTool.execute(
      {
        action_type: 'stock_adjustment',
        title: 'Delta Nol',
        payload: { items: [{ product_id: validProductId, delta_qty: 0 }] },
      },
      { toolCallId: 'tc-zero-delta', messages: [] },
    );
    expect(zeroDeltaRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const missingProductRes = await draftTool.execute(
      {
        action_type: 'stock_adjustment',
        title: 'Produk Tidak Ada',
        payload: { items: [{ product_id: missingProductId, delta_qty: 5 }] },
      },
      { toolCallId: 'tc-missing-prod', messages: [] },
    );
    expect(missingProductRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const emptyItemsRes = await draftTool.execute(
      {
        action_type: 'stock_adjustment',
        title: 'Items Kosong',
        payload: { items: [] },
      },
      { toolCallId: 'tc-empty-items', messages: [] },
    );
    expect(emptyItemsRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const badPurchaseIdRes = await draftTool.execute(
      {
        action_type: 'record_purchase',
        title: 'Beli ID Salah',
        total_amount: 50000,
        payload: { items: [{ product_id: 'bukan-uuid', qty: 2 }] },
      },
      { toolCallId: 'tc-bad-buy-id', messages: [] },
    );
    expect(badPurchaseIdRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const badSaleQtyRes = await draftTool.execute(
      {
        action_type: 'record_sale',
        title: 'Jual Qty Nol',
        total_amount: 50000,
        payload: { items: [{ product_id: validProductId, qty: 0 }] },
      },
      { toolCallId: 'tc-bad-sale-qty', messages: [] },
    );
    expect(badSaleQtyRes.ok).toBe(false);
    expect(deps.drafts.length).toBe(0);

    const validAdjRes = await draftTool.execute(
      {
        action_type: 'stock_adjustment',
        title: 'Koreksi Stok Kopi',
        payload: { items: [{ product_id: validProductId, delta_qty: -2, reason: 'Rusak' }] },
      },
      { toolCallId: 'tc-valid-adj', messages: [] },
    );
    expect(validAdjRes.ok).toBe(true);
    expect(deps.drafts.length).toBe(1);
  });
});
