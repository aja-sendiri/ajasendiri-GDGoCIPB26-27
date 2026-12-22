import { z } from 'zod';
import { approvalActionTypeSchema, approvalStatusSchema } from '../../modules/approvals/approvals.request.js';
import { getJobSqlClient } from '../job-queue.js';
import { createBunSqlExecutor, sanitizeJobError } from '../postgres-job-queue.js';
import type { JobHandler } from '../worker-runner.js';
import {
  DomainExecutionError,
  DraftStateConflictError,
  type ApprovalExecutorRepository,
  type ApprovalExecutorTx,
  type ExecutableDraftRow,
  type ExecuteApprovalOutcome,
} from './execute-approval.dto.js';
import {
  executeFollowupMessage,
  executeInvoiceDraft,
  executePurchaseOrderDraft,
  extractDraftItems,
  resolveDraftAmount,
} from './execute-draft-actions.js';

const DRAFT_SELECT_COLUMNS =
  'id, user_id, action_type, title, summary, payload, total_amount, contact_id, status';

const executeJobPayloadSchema = z.object({
  draft_id: z.uuid(),
  user_id: z.uuid(),
});

const executableDraftRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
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

const stockItemSchema = z.object({
  product_id: z.uuid('ID produk tidak valid.'),
  qty: z.number().finite().positive().optional(),
  delta_qty: z.number().finite().optional(),
  reason: z.string().trim().max(300).optional(),
});

export function buildExecutorTx(
  txExecutor: { query(text: string, values?: readonly unknown[]): Promise<readonly unknown[]> },
): ApprovalExecutorTx {
  return {
    async upsertTransaction(input) {
      const rows = await txExecutor.query(
        `insert into public.transactions (user_id, action_draft_id, contact_id, type, reference_no, total_amount, status, items)
         values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         on conflict (action_draft_id) do update
           set total_amount = excluded.total_amount,
               status = excluded.status,
               items = excluded.items
         where public.transactions.user_id = $1
         returning id`,
        [
          input.user_id,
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

    async getProductForUser(productId, userId) {
      const rows = await txExecutor.query(
        'select id, name, stock_qty from public.products where id = $1 and user_id = $2 limit 1 for update',
        [productId, userId],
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

    async adjustProductStock(productId, userId, deltaQty) {
      const rows = await txExecutor.query(
        `update public.products
         set stock_qty = stock_qty + $3
         where id = $1
           and user_id = $2
           and ($3 >= 0 or stock_qty + $3 >= 0)
         returning id, name, stock_qty`,
        [productId, userId, deltaQty],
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
        `insert into public.stock_movements (user_id, product_id, transaction_id, delta_qty, reason)
         values ($1, $2, $3, $4, $5)`,
        [input.user_id, input.product_id, input.transaction_id, input.delta_qty, input.reason],
      );
    },

    async markDraftExecuted(draftId, userId, executedAt) {
      const rows = await txExecutor.query(
        `update public.action_drafts
         set status = 'executed',
             executed_at = $3::timestamptz
         where id = $1
           and user_id = $2
           and status = 'executing'
         returning id`,
        [draftId, userId, executedAt],
      );
      return rows.length > 0;
    },

    async insertAuditLog(entry) {
      await txExecutor.query(
        `insert into public.audit_logs (user_id, entity_type, entity_id, event, metadata)
         values ($1, $2, $3, $4, $5::jsonb)`,
        [
          entry.user_id,
          entry.entity_type,
          entry.entity_id,
          entry.event,
          JSON.stringify(entry.metadata),
        ],
      );
    },

    async insertNotification(input) {
      await txExecutor.query(
        `insert into public.notifications (user_id, action_draft_id, channel, title, body)
         values ($1, $2, $3, $4, $5)`,
        [input.user_id, input.action_draft_id, input.channel, input.title, input.body],
      );
    },
  };
}

export function createPostgresApprovalExecutorRepository(): ApprovalExecutorRepository {
  return {
    async findDraft(draftId, userId) {
      const executor = createBunSqlExecutor(getJobSqlClient());
      const rows = await executor.query(
        `select ${DRAFT_SELECT_COLUMNS}
         from public.action_drafts
         where id = $1 and user_id = $2
         limit 1`,
        [draftId, userId],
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

    async claimApprovedDraft(draftId, userId) {
      const executor = createBunSqlExecutor(getJobSqlClient());
      const rows = await executor.query(
        `update public.action_drafts
         set status = 'executing'
         where id = $1
           and user_id = $2
           and status = 'approved'
         returning ${DRAFT_SELECT_COLUMNS}`,
        [draftId, userId],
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

    async releaseDraftClaim(draftId, userId) {
      const executor = createBunSqlExecutor(getJobSqlClient());
      const rows = await executor.query(
        `update public.action_drafts
         set status = 'approved'
         where id = $1
           and user_id = $2
           and status = 'executing'
         returning id`,
        [draftId, userId],
      );
      return rows.length > 0;
    },

    async runInTransaction<T>(fn: (tx: ApprovalExecutorTx) => Promise<T>): Promise<T> {
      const sql = getJobSqlClient();
      return sql.begin(async (tx) => fn(buildExecutorTx(createBunSqlExecutor(tx))));
    },

    async markDraftFailed(draftId, userId, sanitizedError, auditEntry, notification) {
      const sql = getJobSqlClient();
      return sql.begin(async (tx) => {
        const txExecutor = createBunSqlExecutor(tx);
        const rows = await txExecutor.query(
          `update public.action_drafts
           set status = 'failed',
               summary = coalesce(summary, $3)
           where id = $1
             and user_id = $2
             and status = 'executing'
           returning id`,
          [draftId, userId, sanitizedError],
        );

        if (rows.length === 0) {
          return false;
        }

        await txExecutor.query(
          `insert into public.audit_logs (user_id, entity_type, entity_id, event, metadata)
           values ($1, $2, $3, $4, $5::jsonb)`,
          [
            auditEntry.user_id,
            auditEntry.entity_type,
            auditEntry.entity_id,
            auditEntry.event,
            JSON.stringify(auditEntry.metadata),
          ],
        );

        await txExecutor.query(
          `insert into public.notifications (user_id, action_draft_id, channel, title, body)
           values ($1, $2, $3, $4, $5)`,
          [
            notification.user_id,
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

async function applyStockDeltas(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  transactionId: string,
  mode: 'purchase' | 'sale' | 'adjustment',
): Promise<void> {
  const rawItems = extractDraftItems(draft.payload);
  if (mode === 'adjustment' && rawItems.length === 0) {
    throw new DomainExecutionError('Penyesuaian stok memerlukan minimal satu item produk yang valid.');
  }

  const parsedItems: Array<z.infer<typeof stockItemSchema>> = [];
  for (const rawItem of rawItems) {
    if (mode !== 'adjustment' && rawItem.product_id === undefined) {
      continue;
    }

    const parsed = stockItemSchema.safeParse(rawItem);
    if (!parsed.success) {
      throw new DomainExecutionError('Data item produk pada draf tidak valid.');
    }
    parsedItems.push(parsed.data);
  }

  parsedItems.sort((a, b) => a.product_id.localeCompare(b.product_id));

  for (const item of parsedItems) {
    const product = await tx.getProductForUser(item.product_id, draft.user_id);
    if (product === null) {
      throw new DomainExecutionError('Produk yang dirujuk tidak ditemukan atau bukan milik akun Anda.');
    }

    let deltaQty: number;
    if (mode === 'adjustment') {
      if (item.delta_qty === undefined || item.delta_qty === 0) {
        throw new DomainExecutionError('Nilai perubahan stok (delta_qty) tidak boleh nol atau kosong.');
      }
      deltaQty = item.delta_qty;
    } else {
      if (item.qty === undefined || item.qty <= 0) {
        throw new DomainExecutionError('Jumlah item produk harus lebih besar dari nol.');
      }
      deltaQty = mode === 'purchase' ? item.qty : -item.qty;
    }

    if (product.stock_qty + deltaQty < 0) {
      throw new DomainExecutionError(`Stok produk "${product.name}" tidak mencukupi untuk transaksi ini.`);
    }

    const updated = await tx.adjustProductStock(item.product_id, draft.user_id, deltaQty);
    if (updated === null) {
      throw new DomainExecutionError(`Stok produk "${product.name}" tidak mencukupi untuk transaksi ini.`);
    }

    await tx.insertStockMovement({
      user_id: draft.user_id,
      product_id: item.product_id,
      transaction_id: transactionId,
      delta_qty: deltaQty,
      reason: item.reason ?? draft.title,
    });
  }
}

async function executeRecordMutation(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  executedAt: string,
  mode: 'purchase' | 'sale' | 'adjustment',
): Promise<void> {
  const amount = resolveDraftAmount(draft);
  const referenceNo =
    typeof draft.payload.reference_no === 'string' && draft.payload.reference_no.trim() !== ''
      ? draft.payload.reference_no.trim()
      : null;

  const transaction = await tx.upsertTransaction({
    user_id: draft.user_id,
    action_draft_id: draft.id,
    contact_id: draft.contact_id,
    type: mode,
    reference_no: referenceNo,
    total_amount: amount,
    status: mode === 'adjustment' ? 'paid' : 'unpaid',
    items: extractDraftItems(draft.payload),
  });

  await applyStockDeltas(tx, draft, transaction.id, mode);
  const updated = await tx.markDraftExecuted(draft.id, draft.user_id, executedAt);
  if (!updated) {
    throw new DraftStateConflictError();
  }

  await tx.insertAuditLog({
    user_id: draft.user_id,
    entity_type: 'action_draft',
    entity_id: draft.id,
    event: 'approval_executed',
    metadata: {
      action_type: draft.action_type,
      transaction_id: transaction.id,
      executed_at: executedAt,
    },
  });

  const label =
    mode === 'purchase'
      ? 'Pembelian dicatat'
      : mode === 'sale'
        ? 'Penjualan dicatat'
        : 'Stok disesuaikan';
  await tx.insertNotification({
    user_id: draft.user_id,
    action_draft_id: draft.id,
    channel: 'in_app',
    title: label,
    body: `Draf "${draft.title}" berhasil dijalankan.`,
  });
}

async function dispatchByActionType(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  executedAt: string,
): Promise<void> {
  switch (draft.action_type) {
    case 'record_purchase':
      await executeRecordMutation(tx, draft, executedAt, 'purchase');
      return;
    case 'record_sale':
      await executeRecordMutation(tx, draft, executedAt, 'sale');
      return;
    case 'stock_adjustment':
      await executeRecordMutation(tx, draft, executedAt, 'adjustment');
      return;
    case 'purchase_order_draft':
      await executePurchaseOrderDraft(tx, draft, executedAt);
      return;
    case 'invoice_draft':
      await executeInvoiceDraft(tx, draft, executedAt);
      return;
    case 'followup_message':
      await executeFollowupMessage(tx, draft, executedAt);
      return;
    default: {
      const exhaustiveCheck: never = draft.action_type;
      throw new DomainExecutionError(`Tipe aksi tidak dikenali: ${String(exhaustiveCheck)}.`);
    }
  }
}

export async function executeApprovalDraft(
  draftId: string,
  userId: string,
  repo: ApprovalExecutorRepository = createPostgresApprovalExecutorRepository(),
): Promise<ExecuteApprovalOutcome> {
  const existing = await repo.findDraft(draftId, userId);
  if (existing === null) {
    return { status: 'skipped', draftId, reason: 'draft_not_found' };
  }
  if (existing.status === 'executed') {
    return { status: 'noop_already_executed', draftId };
  }

  const claimed = await repo.claimApprovedDraft(draftId, userId);
  if (claimed === null) {
    const latest = await repo.findDraft(draftId, userId);
    if (latest?.status === 'executed') {
      return { status: 'noop_already_executed', draftId };
    }
    return {
      status: 'skipped',
      draftId,
      reason: latest === null ? 'draft_not_found' : `status_${latest.status}`,
    };
  }

  const executedAt = new Date().toISOString();

  try {
    await repo.runInTransaction(async (tx) => {
      await dispatchByActionType(tx, claimed, executedAt);
    });

    return {
      status: 'executed',
      draftId: claimed.id,
      actionType: claimed.action_type,
    };
  } catch (error: unknown) {
    if (error instanceof DraftStateConflictError) {
      return {
        status: 'skipped',
        draftId: claimed.id,
        reason: 'draft_state_changed',
      };
    }

    if (error instanceof DomainExecutionError) {
      const reason = error.message;
      await repo.markDraftFailed(
        claimed.id,
        claimed.user_id,
        reason,
        {
          user_id: claimed.user_id,
          entity_type: 'action_draft',
          entity_id: claimed.id,
          event: 'approval_failed',
          metadata: {
            action_type: claimed.action_type,
            reason,
            detail: reason,
          },
        },
        {
          user_id: claimed.user_id,
          action_draft_id: claimed.id,
          channel: 'in_app',
          title: 'Eksekusi draf gagal',
          body: `Draf "${claimed.title}" gagal dijalankan: ${reason}`,
        },
      );

      return {
        status: 'failed',
        draftId: claimed.id,
        reason,
      };
    }

    const sanitizedDetail = sanitizeJobError(error);
    try {
      await repo.releaseDraftClaim(claimed.id, claimed.user_id);
    } catch {
      void 0;
    }

    throw new Error(sanitizedDetail);
  }
}

export function createExecuteApprovalJobHandler(
  repo?: ApprovalExecutorRepository,
): JobHandler {
  const resolvedRepo = repo ?? createPostgresApprovalExecutorRepository();

  return async ({ job }) => {
    const parsed = executeJobPayloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      throw new Error('Invalid execute_approved_action job payload.');
    }

    await executeApprovalDraft(
      parsed.data.draft_id,
      parsed.data.user_id,
      resolvedRepo,
    );
  };
}
