import { z } from 'zod';
import { approvalActionTypeSchema, approvalStatusSchema } from '../../modules/approvals/approvals.request.js';
import { getJobSqlClient } from '../job-queue.js';
import { createBunSqlExecutor, createPostgresJobQueue } from '../postgres-job-queue.js';
import type {
  ApprovalExecutorRepository,
  ApprovalExecutorTx,
} from './execute-approval.dto.js';

const DRAFT_SELECT_COLUMNS =
  'id, user_id, workspace_id, action_type, title, summary, payload, total_amount, contact_id, status';

const executableDraftRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  action_type: approvalActionTypeSchema,
  title: z.string(),
  summary: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()).default({}),
  total_amount: z.union([z.number(), z.string()]).nullable(),
  contact_id: z.string().nullable(),
  status: approvalStatusSchema,
});

const productRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  stock_qty: z.union([z.number(), z.string()]).transform(Number),
});

const idRowSchema = z.object({
  id: z.string(),
});

export function buildExecutorTx(
  txExecutor: { query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]> },
): ApprovalExecutorTx {
  return {
    async claimApprovedDraft(draftId, userId, workspaceId) {
      const rows = await txExecutor.query(
        `update public.action_drafts
         set status = 'executing'
         where id = $1
           and user_id = $2
           and workspace_id = $3
           and status = 'approved'
         returning ${DRAFT_SELECT_COLUMNS}`,
        [draftId, userId, workspaceId],
      );
      if (rows[0] === undefined) {
        return null;
      }
      const parsed = executableDraftRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new Error('Claimed action draft row failed validation.');
      }
      return parsed.data;
    },

    async upsertTransaction(input) {
      const rows = await txExecutor.query(
        `insert into public.transactions (user_id, workspace_id, action_draft_id, contact_id, type, reference_no, total_amount, status, items)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         on conflict (action_draft_id) do update
           set total_amount = excluded.total_amount,
               status = excluded.status,
               items = excluded.items
         where public.transactions.user_id = $1
           and public.transactions.workspace_id = $2
         returning id`,
        [
          input.user_id,
          input.workspace_id,
          input.action_draft_id,
          input.contact_id,
          input.type,
          input.reference_no,
          input.total_amount,
          input.status,
          JSON.stringify(input.items),
        ],
      );
      const parsed = idRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new Error('Failed to upsert transaction row.');
      }
      return parsed.data;
    },

    async getProductForUser(productId, userId, workspaceId) {
      const rows = await txExecutor.query(
        `select id, name, stock_qty
         from public.products
         where id = $1
           and user_id = $2
           and workspace_id = $3
         limit 1
         for update`,
        [productId, userId, workspaceId],
      );
      if (rows[0] === undefined) {
        return null;
      }
      const parsed = productRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new Error('Product row failed validation.');
      }
      return parsed.data;
    },

    async adjustProductStock(productId, userId, workspaceId, deltaQty) {
      const rows = await txExecutor.query(
        `update public.products
         set stock_qty = stock_qty + $4
         where id = $1
           and user_id = $2
           and workspace_id = $3
           and ($4 >= 0 or stock_qty + $4 >= 0)
         returning id, name, stock_qty`,
        [productId, userId, workspaceId, deltaQty],
      );
      if (rows[0] === undefined) {
        return null;
      }
      const parsed = productRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new Error('Updated product row failed validation.');
      }
      return parsed.data;
    },

    async insertStockMovement(input) {
      await txExecutor.query(
        `insert into public.stock_movements (user_id, workspace_id, product_id, transaction_id, delta_qty, reason)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          input.user_id,
          input.workspace_id,
          input.product_id,
          input.transaction_id,
          input.delta_qty,
          input.reason,
        ],
      );
    },

    async markDraftExecuted(draftId, userId, workspaceId, executedAt) {
      const rows = await txExecutor.query(
        `update public.action_drafts
         set status = 'executed',
             executed_at = $4::timestamptz,
             execution_error = null
         where id = $1
           and user_id = $2
           and workspace_id = $3
           and status = 'executing'
         returning id`,
        [draftId, userId, workspaceId, executedAt],
      );
      return rows.length > 0;
    },

    async insertAuditLog(entry) {
      await txExecutor.query(
        `insert into public.audit_logs (user_id, workspace_id, entity_type, entity_id, event, metadata)
         values ($1, $2, $3, $4, $5, $6::jsonb)`,
        [
          entry.user_id,
          entry.workspace_id,
          entry.entity_type,
          entry.entity_id,
          entry.event,
          JSON.stringify(entry.metadata),
        ],
      );
    },

    async insertNotification(input) {
      await txExecutor.query(
        `insert into public.notifications (user_id, workspace_id, action_draft_id, channel, title, body)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          input.user_id,
          input.workspace_id,
          input.action_draft_id,
          input.channel,
          input.title,
          input.body,
        ],
      );
    },

    async enqueueContactEmail(draft) {
      await createPostgresJobQueue(txExecutor).enqueueSendEmail({
        draft_id: draft.id,
        user_id: draft.user_id,
        workspace_id: draft.workspace_id,
      });
    },
  };
}

export function createPostgresApprovalExecutorRepository(): ApprovalExecutorRepository {
  return {
    async findDraft(draftId, userId, workspaceId) {
      const executor = createBunSqlExecutor(getJobSqlClient());
      const rows = await executor.query(
        `select ${DRAFT_SELECT_COLUMNS}
         from public.action_drafts
         where id = $1
           and user_id = $2
           and workspace_id = $3
         limit 1`,
        [draftId, userId, workspaceId],
      );
      if (rows[0] === undefined) {
        return null;
      }
      const parsed = executableDraftRowSchema.safeParse(rows[0]);
      if (!parsed.success) {
        throw new Error('Action draft row failed validation.');
      }
      return parsed.data;
    },

    async runInTransaction<T>(fn: (tx: ApprovalExecutorTx) => Promise<T>): Promise<T> {
      const sql = getJobSqlClient();
      return sql.begin(async (tx) => fn(buildExecutorTx(createBunSqlExecutor(tx))));
    },

    async markDraftFailed(
      draftId,
      userId,
      workspaceId,
      sanitizedError,
      auditEntry,
      notification,
    ) {
      const sql = getJobSqlClient();
      return sql.begin(async (tx) => {
        const txExecutor = createBunSqlExecutor(tx);
        const rows = await txExecutor.query(
          `update public.action_drafts
           set status = 'failed',
               execution_error = left($4, 1000)
           where id = $1
             and user_id = $2
             and workspace_id = $3
             and status in ('approved', 'executing')
           returning id`,
          [draftId, userId, workspaceId, sanitizedError],
        );

        if (rows.length === 0) {
          return false;
        }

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

        await txExecutor.query(
          `insert into public.notifications (user_id, workspace_id, action_draft_id, channel, title, body)
           values ($1, $2, $3, $4, $5, $6)`,
          [
            notification.user_id,
            notification.workspace_id,
            notification.action_draft_id,
            notification.channel,
            notification.title,
            notification.body,
          ],
        );

        return rows.length > 0;
      });
    },
  };
}
