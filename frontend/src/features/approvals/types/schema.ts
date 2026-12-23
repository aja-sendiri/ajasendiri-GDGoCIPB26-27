import { z } from 'zod';

export const approvalStatusSchema = z.enum([
  'pending_review',
  'approved',
  'executing',
  'rejected',
  'executed',
  'failed',
]);

export const approvalTabSchema = z.enum([
  'pending_review',
  'approved',
  'executing',
  'executed',
  'failed',
  'rejected',
]);

export const approvalActionTypeSchema = z.enum([
  'record_purchase',
  'record_sale',
  'stock_adjustment',
  'purchase_order_draft',
  'invoice_draft',
  'followup_message',
]);

export const approvalRiskLevelSchema = z.enum(['low', 'medium', 'high']);

export const approvalDetailItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  mono: z.boolean().optional(),
  fullWidth: z.boolean().optional(),
});

export const approvalStatusCountsSchema = z.object({
  pending_review: z.number().int().nonnegative(),
  approved: z.number().int().nonnegative(),
  executing: z.number().int().nonnegative(),
  executed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});

export const approvalsMetaSchema = z.object({
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
  counts: approvalStatusCountsSchema,
});

export const actionDraftSchema = z.object({
  id: z.string(),
  action_type: z.string(),
  action_label: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  confidence_score: z.number().min(0).max(100),
  total_amount: z.number().nullable(),
  details: z.array(approvalDetailItemSchema),
  status: approvalStatusSchema,
  duplicate_warning: z.string().nullable(),
  created_at: z.string(),
  reviewed_at: z.string().nullable().optional(),
  executed_at: z.string().nullable().optional(),
  rejection_reason: z.string().nullable().optional(),
  execution_error: z.string().nullable().optional(),
  retry_count: z.number().int().nonnegative().optional(),
  contact_id: z.string().nullable().optional(),
  context_file_id: z.string().nullable().optional(),
  agent_run_id: z.string().nullable().optional(),
  risk_level: approvalRiskLevelSchema.optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const approvalsResponseSchema = z.object({
  items: z.array(actionDraftSchema),
  meta: approvalsMetaSchema.optional(),
});

export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;
export type ApprovalTab = z.infer<typeof approvalTabSchema>;
export type ApprovalActionType = z.infer<typeof approvalActionTypeSchema>;
export type ApprovalRiskLevel = z.infer<typeof approvalRiskLevelSchema>;
export type ApprovalDetailItem = z.infer<typeof approvalDetailItemSchema>;
export type ApprovalStatusCounts = z.infer<typeof approvalStatusCountsSchema>;
export type ApprovalsMeta = z.infer<typeof approvalsMetaSchema>;
export type ActionDraft = z.infer<typeof actionDraftSchema>;
export type ApprovalsResponse = z.infer<typeof approvalsResponseSchema>;

export function isActionDraft(value: unknown): value is ActionDraft {
  return actionDraftSchema.safeParse(value).success;
}

export function isApprovalsResponse(value: unknown): value is ApprovalsResponse {
  return approvalsResponseSchema.safeParse(value).success;
}
