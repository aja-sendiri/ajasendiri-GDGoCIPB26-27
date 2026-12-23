import { AppException } from '../../exceptions/app-exception.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import { getJobQueue, getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import { isUniqueViolation } from '../../lib/db-helpers.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ActionDraftRowDto,
  ApprovalStatus,
  ApprovalsRepository,
  AuditLogInputDto,
  CreateApprovalDto,
  ListApprovalsQueryDto,
} from './approvals.dto.js';
import {
  ACTION_DRAFT_COLUMNS,
  parseActionDraftRow,
  parseActionDraftRows,
  throwSanitizedApprovalsDbError,
} from './approvals.mapper.js';
import {
  buildApprovalsSearchOrFilter,
  countApprovalsByStatusFromSupabase,
  listApprovalsWithMetaFromSupabase,
} from './approvals.queries.js';

export { throwSanitizedApprovalsDbError } from './approvals.mapper.js';

export const supabaseApprovalsRepository: ApprovalsRepository = {
  async list(
    query: ListApprovalsQueryDto,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto[]> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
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

    const { data, error } = await builder;
    if (error !== null) {
      throwSanitizedApprovalsDbError('list', error);
    }

    return parseActionDraftRows(data ?? []);
  },

  listWithMeta: listApprovalsWithMetaFromSupabase,

  countByStatus: countApprovalsByStatusFromSupabase,

  async findById(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('findById', error);
    }

    return data === null ? null : parseActionDraftRow(data);
  },

  async findByIdempotencyKey(
    idempotencyKey: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
      .eq('idempotency_key', idempotencyKey)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('findByIdempotencyKey', error);
    }

    return data === null ? null : parseActionDraftRow(data);
  },

  async contactExists(
    contactId: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('contacts')
      .select('id')
      .eq('id', contactId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('contactExists', error);
    }
    return data !== null;
  },

  async contextFileExists(
    contextFileId: string,
    userId: string,
    workspaceId: string,
  ): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('context_files')
      .select('id')
      .eq('id', contextFileId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('contextFileExists', error);
    }
    return data !== null;
  },

  async create(
    input: CreateApprovalDto,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto> {
    const supabase = getSupabaseAdmin();
    const insertRow: Record<string, unknown> = {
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
    };

    if (input.contact_id !== undefined) {
      insertRow.contact_id = input.contact_id;
    }
    if (input.context_file_id !== undefined) {
      insertRow.context_file_id = input.context_file_id;
    }
    if (input.session_id !== undefined) {
      insertRow.session_id = input.session_id;
    }
    if (input.message_id !== undefined) {
      insertRow.message_id = input.message_id;
    }
    if (input.agent_run_id !== undefined) {
      insertRow.agent_run_id = input.agent_run_id;
    }

    const { data, error } = await supabase
      .from('action_drafts')
      .insert(insertRow)
      .select(ACTION_DRAFT_COLUMNS)
      .single();

    if (error !== null) {
      if (isUniqueViolation(error)) {
        throw new AppException(409, 'Duplicate approval draft (idempotency_key already exists)');
      }
      throwSanitizedApprovalsDbError('create', error);
    }

    return parseActionDraftRow(data);
  },

  async transitionStatus(
    id: string,
    expectedStatus: ApprovalStatus,
    nextStatus: ApprovalStatus,
    reviewedAt: string,
    userId: string,
    workspaceId: string,
  ): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .update({ status: nextStatus, reviewed_at: reviewedAt })
      .eq('id', id)
      .eq('status', expectedStatus)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .select(ACTION_DRAFT_COLUMNS)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('transitionStatus', error);
    }

    return data === null ? null : parseActionDraftRow(data);
  },

  async decideWithOutbox(
    id: string,
    nextStatus: 'approved' | 'rejected',
    reviewedAt: string,
    userId: string,
    workspaceId: string,
    auditEntry: AuditLogInputDto,
    jobQueue?: JobQueue,
  ): Promise<ActionDraftRowDto | null> {
    const sql = getJobSqlClient();
    const queue = jobQueue ?? getJobQueue();

    return sql.begin(async (tx) => {
      const txExecutor = createBunSqlExecutor(tx);
      const updatedRows = await txExecutor.query(
        `update public.action_drafts
         set status = $1,
             reviewed_at = $2::timestamptz
         where id = $3
           and user_id = $4
           and workspace_id = $5
           and status = 'pending_review'
         returning ${ACTION_DRAFT_COLUMNS}`,
        [nextStatus, reviewedAt, id, userId, workspaceId],
      );

      if (updatedRows[0] === undefined) {
        return null;
      }

      const updated = parseActionDraftRow(updatedRows[0]);

      await txExecutor.query(
        `insert into public.audit_logs (user_id, workspace_id, entity_type, entity_id, event, metadata)
         values ($1, $2, $3, $4, $5, $6::jsonb)`,
        [
          auditEntry.user_id,
          auditEntry.workspace_id,
          auditEntry.entity_type,
          auditEntry.entity_id,
          auditEntry.event,
          JSON.stringify(auditEntry.metadata),
        ],
      );

      if (nextStatus === 'approved') {
        await queue.enqueueApprovedAction(
          {
            draft_id: updated.id,
            user_id: updated.user_id,
            workspace_id: updated.workspace_id,
          },
          {
            tx: txExecutor,
            idempotencyKey: `exec:${updated.id}`,
          },
        );
      }

      return updated;
    });
  },

  async deleteById(id: string, userId: string, workspaceId: string): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .select('id');

    if (error !== null) {
      throwSanitizedApprovalsDbError('deleteById', error);
    }

    return Array.isArray(data) && data.length > 0;
  },

  async recordAuditLog(entry: AuditLogInputDto): Promise<void> {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('audit_logs').insert(entry);
    if (error !== null) {
      console.error('Failed to write audit log:', error.message);
    }
  },
};
