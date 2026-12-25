import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import type { SqlQueryExecutor } from '../../../jobs/job-queue.dto.js';
import { getJobSqlClient } from '../../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';
import type { ApprovalsRepository } from '../../approvals/approvals.dto.js';
import { supabaseApprovalsRepository } from '../../approvals/approvals.service.js';

export const MAX_TOOL_LIMIT = 25;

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
    workspaceId: string,
    options: {
      readonly query?: string | undefined;
      readonly lowStockOnly?: boolean | undefined;
      readonly limit: number;
    },
  ): Promise<ProductSummaryRow[]>;
  existsForUser(productId: string, userId: string, workspaceId: string): Promise<boolean>;
}

export interface ContactsReadRepository {
  listByUser(
    userId: string,
    workspaceId: string,
    options: {
      readonly type?: 'supplier' | 'customer' | undefined;
      readonly query?: string | undefined;
      readonly limit: number;
    },
  ): Promise<ContactSummaryRow[]>;
  existsForUser(contactId: string, userId: string, workspaceId: string): Promise<boolean>;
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

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function createSupabaseProductsReadRepository(
  sqlExecutorOverride?: SqlQueryExecutor,
): ProductsReadRepository {
  return {
    async listByUser(userId, workspaceId, options) {
      const boundedLimit = Math.min(Math.max(1, options.limit), MAX_TOOL_LIMIT);
      const trimmedQuery = options.query?.trim() ?? '';

      if (options.lowStockOnly === true) {
        const executor = sqlExecutorOverride ?? createBunSqlExecutor(getJobSqlClient());
        const values: unknown[] = [userId, workspaceId];
        const clauses = [
          'user_id = $1',
          'workspace_id = $2',
          'stock_qty <= min_stock_threshold',
        ];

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
        .eq('workspace_id', workspaceId)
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

    async existsForUser(productId, userId, workspaceId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('products')
        .select('id')
        .eq('id', productId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error !== null) {
        throw new AppException(500, 'Failed to verify product ownership.');
      }

      return data !== null;
    },
  };
}

export function createSupabaseContactsReadRepository(): ContactsReadRepository {
  return {
    async listByUser(userId, workspaceId, options) {
      const supabase = getSupabaseAdmin();
      const boundedLimit = Math.min(Math.max(1, options.limit), MAX_TOOL_LIMIT);
      let builder = supabase
        .from('contacts')
        .select('id, type, name, phone, email, notes')
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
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

    async existsForUser(contactId, userId, workspaceId) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('contacts')
        .select('id')
        .eq('id', contactId)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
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
