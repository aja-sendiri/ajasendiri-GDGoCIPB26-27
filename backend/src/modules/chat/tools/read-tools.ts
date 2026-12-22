import { tool } from 'ai';
import { z } from 'zod';
import { approvalStatusSchema } from '../../approvals/approvals.request.js';
import {
  MAX_TOOL_LIMIT,
  createSupabaseContactsReadRepository,
  createSupabaseProductsReadRepository,
  createSupabaseReadToolsRepositories,
  escapeLikePattern,
  type ContactSummaryRow,
  type ContactsReadRepository,
  type ProductSummaryRow,
  type ProductsReadRepository,
  type ReadToolsRepositories,
} from './read-tools.repositories.js';

export const DEFAULT_TOOL_LIMIT = 10;
export const MAX_UNTRUSTED_OUTPUT_CHARS = 4000;

export {
  MAX_TOOL_LIMIT,
  createSupabaseContactsReadRepository,
  createSupabaseProductsReadRepository,
  createSupabaseReadToolsRepositories,
  escapeLikePattern,
  type ContactSummaryRow,
  type ContactsReadRepository,
  type ProductSummaryRow,
  type ProductsReadRepository,
  type ReadToolsRepositories,
};

function escapeUntrustedTag(text: string): string {
  return text.replace(/<\s*(\/?)\s*untrusted_data/gi, '<\\$1untrusted_data');
}

export function wrapUntrustedLevel2Data(
  source: string,
  data: unknown,
  maxChars = MAX_UNTRUSTED_OUTPUT_CHARS,
): string {
  const safeSource = /^[a-z0-9_:-]{1,40}$/i.test(source) ? source : 'tool_output';
  const serialized = typeof data === 'string' ? data : JSON.stringify(data);
  const safeLimit = Math.max(100, Math.trunc(maxChars));
  const bounded =
    serialized.length > safeLimit
      ? `${serialized.slice(0, safeLimit - 14)}...[truncated]`
      : serialized;
  const escaped = escapeUntrustedTag(bounded);
  return `<untrusted_data level="2" source="${safeSource}">\n${escaped}\n</untrusted_data>`;
}

export const readProductsInputSchema = z.object({
  query: z.string().trim().max(100).optional(),
  low_stock_only: z.boolean().optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_LIMIT).default(DEFAULT_TOOL_LIMIT),
});

export const readContactsInputSchema = z.object({
  type: z.enum(['supplier', 'customer']).optional(),
  query: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_LIMIT).default(DEFAULT_TOOL_LIMIT),
});

export const readApprovalsHistoryInputSchema = z.object({
  status: approvalStatusSchema.optional(),
  limit: z.number().int().min(1).max(MAX_TOOL_LIMIT).default(DEFAULT_TOOL_LIMIT),
});

export function createReadTools(
  userId: string,
  workspaceId: string,
  repos: ReadToolsRepositories,
  maxOutputChars = MAX_UNTRUSTED_OUTPUT_CHARS,
) {
  const read_products = tool({
    description: 'Membaca daftar produk dan stok milik workspace aktif (read-only).',
    inputSchema: readProductsInputSchema,
    execute: async (input) => {
      const rows = await repos.products.listByUser(userId, workspaceId, {
        query: input.query,
        lowStockOnly: input.low_stock_only,
        limit: input.limit,
      });

      const items = rows.slice(0, input.limit).map((row) => ({
        id: row.id,
        sku: row.sku,
        name: row.name,
        unit: row.unit,
        stock_qty: row.stock_qty,
        min_stock_threshold: row.min_stock_threshold,
        buy_price: row.buy_price,
        sell_price: row.sell_price,
      }));

      return {
        count: items.length,
        untrusted_data: wrapUntrustedLevel2Data('read_products', items, maxOutputChars),
      };
    },
  });

  const read_contacts = tool({
    description: 'Membaca daftar kontak pemasok atau pelanggan milik workspace aktif (read-only).',
    inputSchema: readContactsInputSchema,
    execute: async (input) => {
      const rows = await repos.contacts.listByUser(userId, workspaceId, {
        type: input.type,
        query: input.query,
        limit: input.limit,
      });

      const items = rows.slice(0, input.limit).map((row) => ({
        id: row.id,
        type: row.type,
        name: row.name,
        phone: row.phone,
        email: row.email,
        notes: row.notes,
      }));

      return {
        count: items.length,
        untrusted_data: wrapUntrustedLevel2Data('read_contacts', items, maxOutputChars),
      };
    },
  });

  const read_approvals_history = tool({
    description: 'Membaca riwayat draf persetujuan milik workspace aktif (read-only).',
    inputSchema: readApprovalsHistoryInputSchema,
    execute: async (input) => {
      const rows = await repos.approvals.list(
        input.status !== undefined ? { status: input.status } : {},
        userId,
        workspaceId,
      );

      const items = rows.slice(0, input.limit).map((row) => ({
        id: row.id,
        action_type: row.action_type,
        title: row.title,
        status: row.status,
        total_amount: row.total_amount,
        confidence_score: row.confidence_score,
        created_at: row.created_at,
      }));

      return {
        count: items.length,
        untrusted_data: wrapUntrustedLevel2Data('read_approvals_history', items, maxOutputChars),
      };
    },
  });

  return {
    read_products,
    read_contacts,
    read_approvals_history,
  };
}
