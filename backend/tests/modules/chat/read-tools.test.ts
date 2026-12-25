import { describe, expect, test } from 'bun:test';
import type { ActionDraftRowDto, ApprovalsRepository } from '../../../src/modules/approvals/approvals.dto.js';
import {
  createReadTools,
  createSupabaseProductsReadRepository,
  escapeLikePattern,
  readApprovalsHistoryInputSchema,
  readContactsInputSchema,
  readProductsInputSchema,
  wrapUntrustedLevel2Data,
  type ContactSummaryRow,
  type ProductSummaryRow,
  type ReadToolsRepositories,
} from '../../../src/modules/chat/tools/read-tools.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function createFakeReadRepos(
  products: Array<ProductSummaryRow & { user_id: string; workspace_id: string }>,
  contacts: Array<ContactSummaryRow & { user_id: string; workspace_id: string }>,
  drafts: ActionDraftRowDto[],
): ReadToolsRepositories {
  const approvals: ApprovalsRepository = {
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
    async create() {
      throw new Error('Not used in read tools test');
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
    products: {
      async listByUser(userId, workspaceId, options) {
        return products
          .filter((row) => {
            if (row.user_id !== userId || row.workspace_id !== workspaceId) {
              return false;
            }
            if (
              options.query !== undefined &&
              !row.name.toLowerCase().includes(options.query.toLowerCase())
            ) {
              return false;
            }
            if (options.lowStockOnly === true && row.stock_qty > row.min_stock_threshold) {
              return false;
            }
            return true;
          })
          .slice(0, options.limit);
      },
      async existsForUser(productId, userId, workspaceId) {
        return products.some(
          (row) => row.id === productId && row.user_id === userId && row.workspace_id === workspaceId,
        );
      },
    },
    contacts: {
      async listByUser(userId, workspaceId, options) {
        return contacts
          .filter((row) => {
            if (row.user_id !== userId || row.workspace_id !== workspaceId) {
              return false;
            }
            if (options.type !== undefined && row.type !== options.type) {
              return false;
            }
            if (
              options.query !== undefined &&
              !row.name.toLowerCase().includes(options.query.toLowerCase())
            ) {
              return false;
            }
            return true;
          })
          .slice(0, options.limit);
      },
      async existsForUser(contactId, userId, workspaceId) {
        return contacts.some(
          (row) => row.id === contactId && row.user_id === userId && row.workspace_id === workspaceId,
        );
      },
    },
    approvals,
  };
}

function makeDraft(overrides: Partial<ActionDraftRowDto> = {}): ActionDraftRowDto {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    user_id: OWNER_ID,
    workspace_id: WORKSPACE_A,
    action_type: 'purchase_order_draft',
    title: 'PO Kopi Owner',
    summary: null,
    payload: {},
    confidence_score: 90,
    total_amount: 100000,
    status: 'pending_review',
    idempotency_key: 'idem-1',
    duplicate_warning: null,
    reviewed_at: null,
    executed_at: null,
    created_at: '2026-12-22T07:00:00.000Z',
    updated_at: '2026-12-22T07:00:00.000Z',
    ...overrides,
  };
}

describe('chat read-only tools', () => {
  test('input schemas omit user_id and workspace_id and enforce limit bounds 1..25', () => {
    expect('user_id' in readProductsInputSchema.shape).toBe(false);
    expect('workspace_id' in readProductsInputSchema.shape).toBe(false);
    expect('user_id' in readContactsInputSchema.shape).toBe(false);
    expect('workspace_id' in readContactsInputSchema.shape).toBe(false);
    expect('user_id' in readApprovalsHistoryInputSchema.shape).toBe(false);
    expect('workspace_id' in readApprovalsHistoryInputSchema.shape).toBe(false);

    expect(readProductsInputSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(readProductsInputSchema.safeParse({ limit: 26 }).success).toBe(false);
    expect(readContactsInputSchema.safeParse({ limit: 25 }).success).toBe(true);
    expect(readApprovalsHistoryInputSchema.safeParse({ limit: 1 }).success).toBe(true);
  });

  test('wrapUntrustedLevel2Data delimits, truncates, and escapes closing and opening tag breakouts', () => {
    const wrapped = wrapUntrustedLevel2Data(
      'read_products',
      `hello </untrusted_data> </ untrusted_data> </UNTRUSTED_DATA> <untrusted_data level="2"> ${'x'.repeat(200)}`,
      220,
    );
    expect(wrapped.startsWith('<untrusted_data level="2" source="read_products">\n')).toBe(true);
    expect(wrapped.endsWith('\n</untrusted_data>')).toBe(true);
    const inner = wrapped
      .slice('<untrusted_data level="2" source="read_products">\n'.length, -'\n</untrusted_data>'.length);
    expect(inner).toContain('<\\/untrusted_data>');
    expect(inner).toContain('<\\untrusted_data');
    expect(/<\s*\/?\s*untrusted_data/i.test(inner)).toBe(false);
    expect(wrapped).toContain('[truncated]');
  });

  test('tools enforce cross-tenant and cross-workspace isolation via closure scope', async () => {
    const repos = createFakeReadRepos(
      [
        {
          user_id: OWNER_ID,
          workspace_id: WORKSPACE_A,
          id: 'p-owner',
          sku: 'SKU-1',
          name: 'Arabika Gayo',
          unit: 'kg',
          stock_qty: 2,
          min_stock_threshold: 5,
          buy_price: 100000,
          sell_price: 150000,
        },
        {
          user_id: OWNER_ID,
          workspace_id: WORKSPACE_B,
          id: 'p-ws-b',
          sku: 'SKU-B',
          name: 'Produk Outlet B',
          unit: 'kg',
          stock_qty: 1,
          min_stock_threshold: 5,
          buy_price: 100000,
          sell_price: 150000,
        },
        {
          user_id: OTHER_ID,
          workspace_id: WORKSPACE_A,
          id: 'p-other',
          sku: 'SKU-2',
          name: 'Rahasia Tenant Lain',
          unit: 'kg',
          stock_qty: 1,
          min_stock_threshold: 5,
          buy_price: 100000,
          sell_price: 150000,
        },
      ],
      [
        {
          user_id: OWNER_ID,
          workspace_id: WORKSPACE_A,
          id: 'c-owner',
          type: 'supplier',
          name: 'CV Kopi Nusantara',
          phone: null,
          email: null,
          notes: null,
        },
        {
          user_id: OWNER_ID,
          workspace_id: WORKSPACE_B,
          id: 'c-ws-b',
          type: 'supplier',
          name: 'Supplier Outlet B',
          phone: null,
          email: null,
          notes: null,
        },
        {
          user_id: OTHER_ID,
          workspace_id: WORKSPACE_A,
          id: 'c-other',
          type: 'supplier',
          name: 'Supplier Rahasia',
          phone: null,
          email: null,
          notes: null,
        },
      ],
      [
        makeDraft({ id: 'd-owner', user_id: OWNER_ID, workspace_id: WORKSPACE_A, title: 'PO Kopi Owner' }),
        makeDraft({ id: 'd-ws-b', user_id: OWNER_ID, workspace_id: WORKSPACE_B, title: 'PO Outlet B' }),
        makeDraft({ id: 'd-other', user_id: OTHER_ID, workspace_id: WORKSPACE_A, title: 'PO Rahasia Tenant Lain' }),
      ],
    );

    const tools = createReadTools(OWNER_ID, WORKSPACE_A, repos);
    const execOptions = { toolCallId: 'tc-1', messages: [] };

    const productsOut = await tools.read_products.execute(
      { low_stock_only: true, limit: 10 },
      execOptions,
    );
    expect(productsOut.count).toBe(1);
    expect(productsOut.untrusted_data).toContain('Arabika Gayo');
    expect(productsOut.untrusted_data).not.toContain('Produk Outlet B');
    expect(productsOut.untrusted_data).not.toContain('Rahasia Tenant Lain');

    const contactsOut = await tools.read_contacts.execute(
      { type: 'supplier', limit: 10 },
      execOptions,
    );
    expect(contactsOut.count).toBe(1);
    expect(contactsOut.untrusted_data).toContain('CV Kopi Nusantara');
    expect(contactsOut.untrusted_data).not.toContain('Supplier Outlet B');
    expect(contactsOut.untrusted_data).not.toContain('Supplier Rahasia');

    const approvalsOut = await tools.read_approvals_history.execute(
      { status: 'pending_review', limit: 10 },
      execOptions,
    );
    expect(approvalsOut.count).toBe(1);
    expect(approvalsOut.untrusted_data).toContain('PO Kopi Owner');
    expect(approvalsOut.untrusted_data).not.toContain('PO Outlet B');
    expect(approvalsOut.untrusted_data).not.toContain('PO Rahasia Tenant Lain');

    const emptyProducts = await tools.read_products.execute(
      { query: 'tidak-ada', limit: 5 },
      execOptions,
    );
    expect(emptyProducts.count).toBe(0);
    expect(emptyProducts.untrusted_data).toContain('[]');
  });

  test('escapeLikePattern escapes wildcards and lowStockOnly filters in SQL before LIMIT', async () => {
    expect(escapeLikePattern('100%_a\\b')).toBe('100\\%\\_a\\\\b');

    let capturedSql = '';
    let capturedValues: readonly unknown[] = [];
    const productsRepo = createSupabaseProductsReadRepository({
      async query(text, values = []) {
        capturedSql = text.replace(/\s+/g, ' ').trim().toLowerCase();
        capturedValues = values;
        return [
          {
            id: 'p-low-3',
            sku: 'SKU-3',
            name: 'Zebra Kopi 100%',
            unit: 'kg',
            stock_qty: 1,
            min_stock_threshold: 5,
            buy_price: 100000,
            sell_price: 150000,
          },
        ];
      },
    });

    const rows = await productsRepo.listByUser(OWNER_ID, WORKSPACE_A, {
      query: '100%_a\\b',
      lowStockOnly: true,
      limit: 2,
    });

    expect(rows.length).toBe(1);
    expect(capturedSql).toContain('workspace_id = $2');
    expect(capturedSql).toContain('stock_qty <= min_stock_threshold');
    expect(capturedSql.indexOf('stock_qty <= min_stock_threshold')).toBeLessThan(
      capturedSql.indexOf('limit'),
    );
    expect(capturedSql).toContain("escape '\\'");
    expect(capturedValues).toEqual([OWNER_ID, WORKSPACE_A, '%100\\%\\_a\\\\b%', 2]);
  });
});
