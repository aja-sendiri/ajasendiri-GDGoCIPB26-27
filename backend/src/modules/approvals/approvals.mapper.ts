import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { nullableTimestampSchema, timestampSchema } from '../../lib/db-helpers.js';
import type { ActionDraftRowDto } from './approvals.dto.js';
import { approvalActionTypeSchema, approvalStatusSchema } from './approvals.request.js';

export const ACTION_DRAFT_COLUMNS =
  'id, user_id, workspace_id, action_type, title, summary, payload, confidence_score, total_amount, status, idempotency_key, duplicate_warning, reviewed_at, executed_at, created_at, updated_at, rejection_reason, execution_error, retry_count, contact_id, context_file_id, session_id, message_id, agent_run_id';

export const actionDraftRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  action_type: approvalActionTypeSchema,
  title: z.string(),
  summary: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()).default({}),
  confidence_score: z.union([z.number(), z.string()]).nullable(),
  total_amount: z.union([z.number(), z.string()]).nullable(),
  status: approvalStatusSchema,
  idempotency_key: z.string(),
  duplicate_warning: z.string().nullable(),
  reviewed_at: nullableTimestampSchema,
  executed_at: nullableTimestampSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
  rejection_reason: z.string().nullable().optional(),
  execution_error: z.string().nullable().optional(),
  retry_count: z.number().int().nonnegative().optional(),
  contact_id: z.string().nullable().optional(),
  context_file_id: z.string().nullable().optional(),
  session_id: z.string().nullable().optional(),
  message_id: z.string().nullable().optional(),
  agent_run_id: z.string().nullable().optional(),
});

const actionDraftRowsSchema = z.array(actionDraftRowSchema);

export function throwSanitizedApprovalsDbError(
  operation: string,
  error: { readonly code?: string | undefined; readonly message: string },
  publicMessage = 'Gagal mengakses data persetujuan. Silakan coba lagi.',
): never {
  console.error(
    JSON.stringify({
      scope: 'approvals_repository',
      operation,
      code: error.code ?? null,
    }),
  );
  throw new AppException(500, publicMessage);
}

export function parseActionDraftRow(raw: unknown): ActionDraftRowDto {
  const parsed = actionDraftRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database row for action_drafts failed validation');
  }
  return parsed.data;
}

export function parseActionDraftRows(raw: unknown): ActionDraftRowDto[] {
  const parsed = actionDraftRowsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Database rows for action_drafts failed validation');
  }
  return parsed.data;
}
