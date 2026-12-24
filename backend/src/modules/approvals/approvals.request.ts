import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type {
  ApprovalDecisionDto,
  ApprovalIdParamDto,
  CreateApprovalDto,
  ListApprovalsQueryDto,
} from './approvals.dto.js';

export const approvalStatusSchema = z.enum([
  'pending_review',
  'approved',
  'executing',
  'rejected',
  'executed',
  'failed',
]);

export const approvalActionTypeSchema = z.enum([
  'record_purchase',
  'record_sale',
  'stock_adjustment',
  'purchase_order_draft',
  'invoice_draft',
  'followup_message',
]);

const approvalIdParamSchema = z.object({
  id: z.uuid('Parameter "id" must be a valid UUID'),
});

export const DEFAULT_APPROVALS_LIMIT = 50;
export const MAX_APPROVALS_LIMIT = 100;
export const MAX_APPROVALS_OFFSET = 10_000;

const listApprovalsQuerySchema = z.object({
  status: approvalStatusSchema.optional(),
  action_type: approvalActionTypeSchema.optional(),
  q: z.string().trim().max(100, 'Query "q" must be at most 100 characters').optional(),
  limit: z.coerce
    .number('Query "limit" must be a number')
    .int('Query "limit" must be an integer')
    .min(1, 'Query "limit" must be at least 1')
    .max(MAX_APPROVALS_LIMIT, `Query "limit" must be at most ${MAX_APPROVALS_LIMIT}`)
    .default(DEFAULT_APPROVALS_LIMIT),
  offset: z.coerce
    .number('Query "offset" must be a number')
    .int('Query "offset" must be an integer')
    .min(0, 'Query "offset" must be at least 0')
    .max(MAX_APPROVALS_OFFSET, `Query "offset" must be at most ${MAX_APPROVALS_OFFSET}`)
    .default(0),
});

const createApprovalBodySchema = z.object({
  action_type: approvalActionTypeSchema,
  title: z.string().trim().min(1, 'Field "title" is required').max(200),
  summary: z.string().trim().max(1000).nullable().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
  confidence_score: z.number().min(0).max(100).nullable().optional(),
  total_amount: z.number().min(0).nullable().optional(),
  idempotency_key: z.string().trim().min(1, 'Field "idempotency_key" is required').max(200),
  duplicate_warning: z.string().trim().max(500).nullable().optional(),
});

export const MAX_DECISION_NOTE_LENGTH = 500;

export const approvalPermissionScopeSchema = z.enum(['once', 'session', 'always']);

const approvalDecisionBodySchema = z.object({
  decision: z.enum(['approve', 'reject']),
  decision_note: z
    .string()
    .trim()
    .max(
      MAX_DECISION_NOTE_LENGTH,
      `Field "decision_note" must be at most ${MAX_DECISION_NOTE_LENGTH} characters`,
    )
    .nullable()
    .optional(),
  permission_scope: approvalPermissionScopeSchema.optional(),
});

function formatValidationMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  if (firstIssue === undefined) {
    return 'Validation failed';
  }
  return firstIssue.message;
}

async function readJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppException(400, 'Request body must be valid JSON');
  }
}

export function parseApprovalIdParam(c: Context): ApprovalIdParamDto {
  const parsed = approvalIdParamSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

function normalizeOptionalFilter(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'all') {
    return undefined;
  }
  return trimmed;
}

export function parseListApprovalsRequest(c: Context): ListApprovalsQueryDto {
  const rawQuery = c.req.query('q');
  const trimmedQuery = rawQuery === undefined ? undefined : rawQuery.trim();
  const parsed = listApprovalsQuerySchema.safeParse({
    status: normalizeOptionalFilter(c.req.query('status')),
    action_type: normalizeOptionalFilter(c.req.query('action_type')),
    q: trimmedQuery === undefined || trimmedQuery === '' ? undefined : trimmedQuery,
    limit: c.req.query('limit') === undefined || c.req.query('limit')?.trim() === ''
      ? undefined
      : c.req.query('limit')?.trim(),
    offset: c.req.query('offset') === undefined || c.req.query('offset')?.trim() === ''
      ? undefined
      : c.req.query('offset')?.trim(),
  });
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export async function parseCreateApprovalRequest(c: Context): Promise<CreateApprovalDto> {
  const rawBody = await readJsonBody(c);
  const parsed = createApprovalBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }

  return {
    action_type: parsed.data.action_type,
    title: parsed.data.title,
    summary: parsed.data.summary ?? null,
    payload: parsed.data.payload,
    confidence_score: parsed.data.confidence_score ?? null,
    total_amount: parsed.data.total_amount ?? null,
    idempotency_key: parsed.data.idempotency_key,
    duplicate_warning: parsed.data.duplicate_warning ?? null,
  };
}

export async function parseApprovalDecisionRequest(c: Context): Promise<ApprovalDecisionDto> {
  const rawBody = await readJsonBody(c);
  const parsed = approvalDecisionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}
