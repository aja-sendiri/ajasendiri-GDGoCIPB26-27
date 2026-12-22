import { tool } from 'ai';
import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import type { SqlQueryExecutor } from '../../../jobs/job-queue.dto.js';
import { getJobSqlClient } from '../../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';
import type { ApprovalsRepository } from '../../approvals/approvals.dto.js';
import { approvalStatusSchema } from '../../approvals/approvals.request.js';
import { supabaseApprovalsRepository } from '../../approvals/approvals.service.js';

export const DEFAULT_TOOL_LIMIT = 10;
export const MAX_TOOL_LIMIT = 25;
export const MAX_UNTRUSTED_OUTPUT_CHARS = 4000;

export interface ProductSummaryRow {
  readonly id: string;
  readonly sku: string | null;
  readonly name: string;
  readonly unit: string;
  readonly stock_qty: number;
  readonly min_stock_threshold: number;
  readonly buy_price: number;
  readonly sell_price: number;
}

export interface ContactSummaryRow {
  readonly id: string;
  readonly type: 'supplier' | 'customer';
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly notes: string | null;
}

export interface ProductsReadRepository {
  listByUser(
    userId: string,
    options: {
      readonly query?: string | undefined;
      readonly lowStockOnly?: boolean | undefined;
      readonly limit: number;
    },
  ): Promise<ProductSummaryRow[]>;
}

export interface ContactsReadRepository {
  listByUser(
    userId: string,
    options: {
      readonly type?: 'supplier' | 'customer' | undefined;
      readonly query?: string | undefined;
      readonly limit: number;
    },
  ): Promise<ContactSummaryRow[]>;
  existsForUser(contactId: string, userId: string): Promise<boolean>;
}

export interface ReadToolsRepositories {
  readonly products: ProductsReadRepository;
  readonly contacts: ContactsReadRepository;
  readonly approvals: ApprovalsRepository;
}

const productRowSchema = z.object({
  id: z.string(),
  sku: z.string().nullable(),
  name: z.string(),
  unit: z.string(),
  stock_qty: z.union([z.number(), z.string()]).transform(Number),
  min_stock_threshold: z.union([z.number(), z.string()]).transform(Number),
  buy_price: z.union([z.number(), z.string()]).transform(Number),
  sell_price: z.union([z.number(), z.string()]).transform(Number),
});

const contactRowSchema = z.object({
  id: z.string(),
  type: z.enum(['supplier', 'customer']),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  notes: z.string().nullable(),
});

function escapeUntrustedTag(text: string): string {
  return text.replace(/<\s*(\/?)\s*untrusted_data/gi, '<\\$1untrusted_data');
}

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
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

export function createSupabaseProductsReadRepository(
  sqlExecutorOverride?: SqlQueryExecutor,
): ProductsReadRepository {
  return {
    async listByUser(userId, options) {
      const boundedLimit = Math.min(Math.max(1, options.limit), MAX_TOOL_LIMIT);
      const trimmedQuery = options.query?.trim() ?? '';

      if (options.lowStockOnly === true) {
        const executor = sqlExecutorOverride ?? createBunSqlExecutor(getJobSqlClient());
        const values: unknown[] = [userId];
        const clauses = ['user_id = $1', 'stock_qty <= min_stock_threshold'];

        if (trimmedQuery !== '') {
          values.push(`%${escapeLikePattern(trimmedQuery)}%`);
          clauses.push(`name ilike $${values.length} escape '\\'`);
        }

        values.push(boundedLimit);
        const rows = await executor.query(
          `select id, sku, name, unit, stock_qty, min_stock_threshold, buy_price, sell_price
           from public.products
           where ${clauses.join(' and ')}
           order by name asc
           limit $${values.length}`,
          values,
        );

        const parsed = z.array(productRowSchema).safeParse(rows);
        if (!parsed.success) {
          throw new AppException(500, 'Database rows for products failed validation.');
        }

        return parsed.data;
      }

      const supabase = getSupabaseAdmin();
      let builder = supabase
        .from('products')
        .select('id, sku, name, unit, stock_qty, min_stock_threshold, buy_price, sell_price')
        .eq('user_id', userId)
        .order('name', { ascending: true })
        .limit(boundedLimit);

      if (trimmedQuery !== '') {
        builder = builder.ilike('name', `%${escapeLikePattern(trimmedQuery)}%`);
      }

      const { data, error } = await builder;
      if (error !== null) {
        throw new AppException(500, 'Failed to read products.');
      }

      const parsed = z.array(productRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new AppException(500, 'Database rows for products failed validation.');
      }

      return parsed.data;
    },
  };
}

export function createSupabaseContactsReadRepository(): ContactsReadRepository {
  return {
    async listByUser(userId, options) {
      const supabase = getSupabaseAdmin();
      const boundedLimit = Math.min(Math.max(1, options.limit), MAX_TOOL_LIMIT);
      let builder = supabase
        .from('contacts')
        .select('id, type, name, phone, email, notes')
        .eq('user_id', userId)
        .order('name', { ascending: true })
        .limit(boundedLimit);

      if (options.type !== undefined) {
        builder = builder.eq('type', options.type);
      }
      const trimmedQuery = options.query?.trim() ?? '';
      if (trimmedQuery !== '') {
        builder = builder.ilike('name', `%${escapeLikePattern(trimmedQuery)}%`);
      }

      const { data, error } = await builder;
      if (error !== null) {
        throw new AppException(500, 'Failed to read contacts.');
      }

      const parsed = z.array(contactRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new AppException(500, 'Database rows for contacts failed validation.');
      }

      return parsed.data;
    },

    async existsForUser(contactId, userId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('contacts')
        .select('id')
        .eq('id', contactId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error !== null) {
        throw new AppException(500, 'Failed to verify contact ownership.');
      }

      return data !== null;
    },
  };
}

export function createSupabaseReadToolsRepositories(): ReadToolsRepositories {
  return {
    products: createSupabaseProductsReadRepository(),
    contacts: createSupabaseContactsReadRepository(),
    approvals: supabaseApprovalsRepository,
  };
}

export function createReadTools(
  userId: string,
  repos: ReadToolsRepositories,
  maxOutputChars = MAX_UNTRUSTED_OUTPUT_CHARS,
) {
  const read_products = tool({
    description: 'Membaca daftar produk dan stok milik pengguna saat ini (read-only).',
    inputSchema: readProductsInputSchema,
    execute: async (input) => {
      const rows = await repos.products.listByUser(userId, {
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
    description: 'Membaca daftar kontak pemasok atau pelanggan milik pengguna saat ini (read-only).',
    inputSchema: readContactsInputSchema,
    execute: async (input) => {
      const rows = await repos.contacts.listByUser(userId, {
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
    description: 'Membaca riwayat draf persetujuan milik pengguna saat ini (read-only).',
    inputSchema: readApprovalsHistoryInputSchema,
    execute: async (input) => {
      const rows = await repos.approvals.list(
        input.status !== undefined ? { status: input.status } : {},
        userId,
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
