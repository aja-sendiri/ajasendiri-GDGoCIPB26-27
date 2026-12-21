import { z } from 'zod';

export const approvalStatusSchema = z.enum([
  'pending_review',
  'approved',
  'rejected',
  'executed',
  'failed',
]);

export const approvalTabSchema = z.enum([
  'pending_review',
  'approved',
  'rejected',
  'executed',
]);

export const approvalDetailItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  mono: z.boolean().optional(),
  fullWidth: z.boolean().optional(),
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
});

export const approvalsResponseSchema = z.object({
  items: z.array(actionDraftSchema),
});

export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;
export type ApprovalTab = z.infer<typeof approvalTabSchema>;
export type ApprovalDetailItem = z.infer<typeof approvalDetailItemSchema>;
export type ActionDraft = z.infer<typeof actionDraftSchema>;
export type ApprovalsResponse = z.infer<typeof approvalsResponseSchema>;

export function isActionDraft(value: unknown): value is ActionDraft {
  return actionDraftSchema.safeParse(value).success;
}

export function isApprovalsResponse(value: unknown): value is ApprovalsResponse {
  return approvalsResponseSchema.safeParse(value).success;
}
