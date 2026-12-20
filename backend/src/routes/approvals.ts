import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

const listQuerySchema = z.object({
  status: z
    .enum(['pending_review', 'approved', 'rejected', 'executed', 'failed'])
    .optional(),
});

const decisionBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  edited_payload: z.record(z.string(), z.unknown()).optional(),
});

export const approvalsRoutes = new Hono<{ Variables: AppVariables }>();

approvalsRoutes.use('*', requireAuth);

approvalsRoutes.get('/', zValidator('query', listQuerySchema), async (c) => {
  const user = c.get('user');
  const accessToken = c.get('accessToken');
  const { status } = c.req.valid('query');
  const supabase = createSupabaseUserClient(accessToken);

  let query = supabase
    .from('action_drafts')
    .select(
      'id, document_id, contact_id, action_type, title, summary, payload, total_amount, status, idempotency_key, duplicate_warning, reviewed_at, executed_at, created_at, updated_at',
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query;

  if (error) {
    return c.json(
      {
        error: 'DATABASE_ERROR',
        message: error.message,
      },
      500,
    );
  }

  return c.json({
    items: data ?? [],
  });
});

approvalsRoutes.post(
  '/:id/decision',
  zValidator('json', decisionBodySchema),
  async (c) => {
    const user = c.get('user');
    const accessToken = c.get('accessToken');
    const draftId = c.req.param('id');
    const { decision, edited_payload } = c.req.valid('json');
    const supabase = createSupabaseUserClient(accessToken);

    const now = new Date().toISOString();
    const updateFields: Record<string, unknown> = {
      status: decision,
      reviewed_at: now,
    };

    if (edited_payload !== undefined) {
      updateFields.payload = edited_payload;
    }

    // Idempotent transition: hanya izinkan perubahan dari status pending_review
    const { data: updatedDraft, error: updateError } = await supabase
      .from('action_drafts')
      .update(updateFields)
      .eq('id', draftId)
      .eq('user_id', user.id)
      .eq('status', 'pending_review')
      .select()
      .maybeSingle();

    if (updateError) {
      return c.json(
        {
          error: 'DATABASE_ERROR',
          message: updateError.message,
        },
        500,
      );
    }

    if (!updatedDraft) {
      return c.json(
        {
          error: 'CONFLICT_OR_NOT_FOUND',
          message:
            'Draft tidak ditemukan atau sudah diproses sebelumnya (idempotent guard).',
        },
        409,
      );
    }

    const { error: auditError } = await supabase.from('audit_logs').insert({
      user_id: user.id,
      entity_type: 'action_draft',
      entity_id: draftId,
      event: `action_draft.${decision}`,
      metadata: {
        has_edited_payload: edited_payload !== undefined,
      },
    });

    if (auditError) {
      console.error('Failed to write audit_log:', auditError.message);
    }

    return c.json({
      item: updatedDraft,
    });
  },
);
