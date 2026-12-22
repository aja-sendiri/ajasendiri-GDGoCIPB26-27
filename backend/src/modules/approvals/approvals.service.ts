import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import type {
  ActionDraftRowDto,
  ApprovalDecisionDto,
  ApprovalStatus,
  ApprovalsRepository,
  AuditLogInputDto,
  CreateApprovalDto,
  ListApprovalsQueryDto,
} from './approvals.dto.js';
import { approvalActionTypeSchema, approvalStatusSchema } from './approvals.request.js';

const ACTION_DRAFT_COLUMNS =
  'id, user_id, action_type, title, summary, payload, confidence_score, total_amount, status, idempotency_key, duplicate_warning, reviewed_at, executed_at, created_at, updated_at';

const actionDraftRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  action_type: approvalActionTypeSchema,
  title: z.string(),
  summary: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()).default({}),
  confidence_score: z.union([z.number(), z.string()]).nullable(),
  total_amount: z.union([z.number(), z.string()]).nullable(),
  status: approvalStatusSchema,
  idempotency_key: z.string(),
  duplicate_warning: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  executed_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  contact_id: z.string().nullable().optional(),
  session_id: z.string().nullable().optional(),
  message_id: z.string().nullable().optional(),
  agent_run_id: z.string().nullable().optional(),
});

const actionDraftRowsSchema = z.array(actionDraftRowSchema);

function parseRow(raw: unknown): ActionDraftRowDto {
  const parsed = actionDraftRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for action_drafts failed validation');
  }
  return parsed.data;
}

function parseRows(raw: unknown): ActionDraftRowDto[] {
  const parsed = actionDraftRowsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database rows for action_drafts failed validation');
  }
  return parsed.data;
}

function isUniqueViolation(error: { readonly code?: string }): boolean {
  return error.code === '23505';
}

export const supabaseApprovalsRepository: ApprovalsRepository = {
  async list(query: ListApprovalsQueryDto, userId: string): Promise<ActionDraftRowDto[]> {
    const supabase = getSupabaseAdmin();
    let builder = supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (query.status !== undefined) {
      builder = builder.eq('status', query.status);
    }

    const { data, error } = await builder;
    if (error !== null) {
      throw new AppException(500, error.message);
    }

    return parseRows(data ?? []);
  },

  async findById(id: string, userId: string): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseRow(data);
  },

  async findByIdempotencyKey(
    idempotencyKey: string,
    userId: string,
  ): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .select(ACTION_DRAFT_COLUMNS)
      .eq('idempotency_key', idempotencyKey)
      .eq('user_id', userId)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseRow(data);
  },

  async create(input: CreateApprovalDto, userId: string): Promise<ActionDraftRowDto> {
    const supabase = getSupabaseAdmin();
    const insertRow: Record<string, unknown> = {
      user_id: userId,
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
      throw new AppException(500, error.message);
    }

    return parseRow(data);
  },

  async transitionStatus(
    id: string,
    expectedStatus: ApprovalStatus,
    nextStatus: ApprovalStatus,
    reviewedAt: string,
    userId: string,
  ): Promise<ActionDraftRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .update({ status: nextStatus, reviewed_at: reviewedAt })
      .eq('id', id)
      .eq('status', expectedStatus)
      .eq('user_id', userId)
      .select(ACTION_DRAFT_COLUMNS)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, error.message);
    }

    if (data === null) {
      return null;
    }

    return parseRow(data);
  },

  async deleteById(id: string, userId: string): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('action_drafts')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');

    if (error !== null) {
      throw new AppException(500, error.message);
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

export async function listApprovals(
  query: ListApprovalsQueryDto,
  userId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto[]> {
  return repo.list(query, userId);
}

export async function findApprovalById(
  id: string,
  userId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto> {
  const row = await repo.findById(id, userId);
  if (row === null) {
    throw new AppException(404, 'Approval draft not found');
  }
  return row;
}

export async function createApproval(
  input: CreateApprovalDto,
  userId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto> {
  return repo.create(input, userId);
}

export async function decideApproval(
  id: string,
  input: ApprovalDecisionDto,
  userId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<ActionDraftRowDto> {
  const nextStatus: ApprovalStatus = input.decision === 'approve' ? 'approved' : 'rejected';
  const reviewedAt = new Date().toISOString();

  const updated = await repo.transitionStatus(id, 'pending_review', nextStatus, reviewedAt, userId);
  if (updated === null) {
    const existing = await repo.findById(id, userId);
    if (existing === null) {
      throw new AppException(404, 'Approval draft not found');
    }
    throw new AppException(
      409,
      `Approval draft cannot be decided from status "${existing.status}"`,
    );
  }

  await repo.recordAuditLog({
    user_id: updated.user_id,
    entity_type: 'action_draft',
    entity_id: updated.id,
    event: `approval_${nextStatus}`,
    metadata: {
      decision: input.decision,
      previous_status: 'pending_review',
      next_status: nextStatus,
      reviewed_at: reviewedAt,
    },
  });

  return updated;
}

export async function deleteApproval(
  id: string,
  userId: string,
  repo: ApprovalsRepository = supabaseApprovalsRepository,
): Promise<void> {
  const deleted = await repo.deleteById(id, userId);
  if (!deleted) {
    throw new AppException(404, 'Approval draft not found');
  }
}
