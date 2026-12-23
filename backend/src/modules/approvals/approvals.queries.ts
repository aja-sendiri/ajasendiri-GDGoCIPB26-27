import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ActionDraftRowDto,
  ApprovalStatus,
  ApprovalStatusCountsDto,
  ApprovalsListWithMetaDto,
  ListApprovalsQueryDto,
} from './approvals.dto.js';
import {
  ACTION_DRAFT_COLUMNS,
  parseActionDraftRows,
  throwSanitizedApprovalsDbError,
} from './approvals.mapper.js';
import { DEFAULT_APPROVALS_LIMIT } from './approvals.request.js';

export const ALL_APPROVAL_STATUSES: readonly ApprovalStatus[] = [
  'pending_review',
  'approved',
  'executing',
  'executed',
  'failed',
  'rejected',
];

export function normalizeSearchQuery(rawQuery: string): string {
  return rawQuery
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeIlikePattern(raw: string): string {
  return raw
    .replace(/\*/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

export function buildApprovalsSearchOrFilter(rawQuery: string): string | null {
  const normalized = normalizeSearchQuery(rawQuery);
  if (normalized === '') {
    return null;
  }
  const escapedSql = escapeIlikePattern(normalized);
  if (escapedSql === '') {
    return null;
  }
  const escapedPostgrest = escapedSql.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `title.ilike."%${escapedPostgrest}%",summary.ilike."%${escapedPostgrest}%"`;
}

export function createEmptyStatusCounts(): ApprovalStatusCountsDto {
  return {
    pending_review: 0,
    approved: 0,
    executing: 0,
    executed: 0,
    failed: 0,
    rejected: 0,
    total: 0,
  };
}

export function computeStatusCounts(
  rows: readonly Pick<ActionDraftRowDto, 'status'>[],
): ApprovalStatusCountsDto {
  const tally: Record<ApprovalStatus, number> = {
    pending_review: 0,
    approved: 0,
    executing: 0,
    executed: 0,
    failed: 0,
    rejected: 0,
  };

  for (const row of rows) {
    tally[row.status] += 1;
  }

  return {
    ...tally,
    total: rows.length,
  };
}

export function filterApprovalRowsInMemory(
  rows: readonly ActionDraftRowDto[],
  query: ListApprovalsQueryDto,
): ActionDraftRowDto[] {
  const searchTerm =
    query.q === undefined ? '' : normalizeSearchQuery(query.q).toLowerCase();
  return rows.filter((row) => {
    if (query.status !== undefined && row.status !== query.status) {
      return false;
    }
    if (query.action_type !== undefined && row.action_type !== query.action_type) {
      return false;
    }
    if (searchTerm !== '') {
      const titleMatch = row.title.toLowerCase().includes(searchTerm);
      const summaryMatch = row.summary !== null && row.summary.toLowerCase().includes(searchTerm);
      if (!titleMatch && !summaryMatch) {
        return false;
      }
    }
    return true;
  });
}

export function resolvePagination(query: ListApprovalsQueryDto): {
  readonly limit: number;
  readonly offset: number;
} {
  const limit = query.limit ?? DEFAULT_APPROVALS_LIMIT;
  const offset = query.offset ?? 0;
  return { limit, offset };
}

export async function countApprovalsByStatusFromSupabase(
  userId: string,
  workspaceId: string,
): Promise<ApprovalStatusCountsDto> {
  const supabase = getSupabaseAdmin();
  const results = await Promise.all(
    ALL_APPROVAL_STATUSES.map(async (status) => {
      const { count, error } = await supabase
        .from('action_drafts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .eq('status', status);

      if (error !== null) {
        throwSanitizedApprovalsDbError('countByStatus', error);
      }

      return [status, count ?? 0] as const;
    }),
  );

  const tally: Record<ApprovalStatus, number> = {
    pending_review: 0,
    approved: 0,
    executing: 0,
    executed: 0,
    failed: 0,
    rejected: 0,
  };
  let total = 0;

  for (const [status, value] of results) {
    tally[status] = value;
    total += value;
  }

  return {
    ...tally,
    total,
  };
}

export async function listApprovalsWithMetaFromSupabase(
  query: ListApprovalsQueryDto,
  userId: string,
  workspaceId: string,
): Promise<ApprovalsListWithMetaDto> {
  const supabase = getSupabaseAdmin();
  const { limit, offset } = resolvePagination(query);

  let builder = supabase
    .from('action_drafts')
    .select(ACTION_DRAFT_COLUMNS, { count: 'exact' })
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });

  if (query.status !== undefined) {
    builder = builder.eq('status', query.status);
  }
  if (query.action_type !== undefined) {
    builder = builder.eq('action_type', query.action_type);
  }
  if (query.q !== undefined) {
    const orFilter = buildApprovalsSearchOrFilter(query.q);
    if (orFilter !== null) {
      builder = builder.or(orFilter);
    }
  }

  const [{ data, count, error }, counts] = await Promise.all([
    builder.range(offset, offset + limit - 1),
    countApprovalsByStatusFromSupabase(userId, workspaceId),
  ]);

  if (error !== null) {
    throwSanitizedApprovalsDbError('listWithMeta', error);
  }

  const rows = parseActionDraftRows(data ?? []);
  return {
    rows,
    meta: {
      total: count ?? rows.length,
      limit,
      offset,
      counts,
    },
  };
}
