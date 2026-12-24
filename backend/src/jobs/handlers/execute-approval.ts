import { z } from 'zod';
import { sanitizeJobError } from '../postgres-job-queue.js';
import type { JobHandler } from '../worker-runner.js';
import {
  DomainExecutionError,
  DraftStateConflictError,
  type ApprovalExecutorRepository,
  type ApprovalExecutorTx,
  type ExecutableDraftRow,
  type ExecuteApprovalOutcome,
} from './execute-approval.dto.js';
import { createPostgresApprovalExecutorRepository } from './execute-approval.repository.js';
import {
  executeFollowupMessage,
  executeInvoiceDraft,
  executePurchaseOrderDraft,
  extractDraftItems,
  resolveDraftAmount,
} from './execute-draft-actions.js';

const executeJobPayloadSchema = z.object({
  draft_id: z.uuid(),
  user_id: z.uuid(),
  workspace_id: z.uuid(),
});

const stockItemSchema = z.object({
  product_id: z.uuid('ID produk tidak valid.'),
  qty: z.number().finite().positive().optional(),
  delta_qty: z.number().finite().optional(),
  reason: z.string().trim().max(300).optional(),
});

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
    const product = await tx.getProductForUser(
      item.product_id,
      draft.user_id,
      draft.workspace_id,
    );
    if (product === null) {
      throw new DomainExecutionError(
        'Produk yang dirujuk tidak ditemukan pada workspace ini.',
      );
    }

    let deltaQty: number;
    if (mode === 'adjustment') {
      if (item.delta_qty === undefined || item.delta_qty === 0) {
        throw new DomainExecutionError(
          'Nilai perubahan stok (delta_qty) tidak boleh nol atau kosong.',
        );
      }
      deltaQty = item.delta_qty;
    } else {
      if (item.qty === undefined || item.qty <= 0) {
        throw new DomainExecutionError('Jumlah item produk harus lebih besar dari nol.');
      }
      deltaQty = mode === 'purchase' ? item.qty : -item.qty;
    }

    if (product.stock_qty + deltaQty < 0) {
      throw new DomainExecutionError(
        `Stok produk "${product.name}" tidak mencukupi untuk transaksi ini.`,
      );
    }

    const updated = await tx.adjustProductStock(
      item.product_id,
      draft.user_id,
      draft.workspace_id,
      deltaQty,
    );
    if (updated === null) {
      throw new DomainExecutionError(
        `Stok produk "${product.name}" tidak mencukupi untuk transaksi ini.`,
      );
    }

    await tx.insertStockMovement({
      user_id: draft.user_id,
      workspace_id: draft.workspace_id,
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
    workspace_id: draft.workspace_id,
    action_draft_id: draft.id,
    contact_id: draft.contact_id,
    type: mode,
    reference_no: referenceNo,
    total_amount: amount,
    status: mode === 'adjustment' ? 'paid' : 'unpaid',
    items: extractDraftItems(draft.payload),
  });

  await applyStockDeltas(tx, draft, transaction.id, mode);
  const updated = await tx.markDraftExecuted(
    draft.id,
    draft.user_id,
    draft.workspace_id,
    executedAt,
  );
  if (!updated) {
    throw new DraftStateConflictError();
  }

  await tx.insertAuditLog({
    user_id: draft.user_id,
    workspace_id: draft.workspace_id,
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
    workspace_id: draft.workspace_id,
    action_draft_id: draft.id,
    channel: 'in_app',
    title: label,
    body: `Draf "${draft.title}" berhasil dijalankan.`,
  });
}

function isEmailFollowup(channel: unknown): boolean {
  return typeof channel !== 'string' || ['', 'email'].includes(channel.trim().toLowerCase());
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
      await tx.enqueueContactEmail(draft);
      return;
    case 'invoice_draft':
      await executeInvoiceDraft(tx, draft, executedAt);
      await tx.enqueueContactEmail(draft);
      return;
    case 'followup_message':
      await executeFollowupMessage(tx, draft, executedAt);
      if (isEmailFollowup(draft.payload.channel)) {
        await tx.enqueueContactEmail(draft);
      }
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
  workspaceId: string,
  repo: ApprovalExecutorRepository = createPostgresApprovalExecutorRepository(),
): Promise<ExecuteApprovalOutcome> {
  const existing = await repo.findDraft(draftId, userId, workspaceId);
  if (existing === null) {
    return { status: 'skipped', draftId, reason: 'draft_not_found' };
  }
  if (existing.workspace_id !== workspaceId) {
    return { status: 'skipped', draftId, reason: 'workspace_mismatch' };
  }
  if (existing.status === 'executed') {
    return { status: 'noop_already_executed', draftId };
  }
  if (existing.status !== 'approved') {
    return { status: 'skipped', draftId, reason: `status_${existing.status}` };
  }

  const executedAt = new Date().toISOString();
  let claimedDraft: ExecutableDraftRow | null = null;

  try {
    const claimedOutcome = await repo.runInTransaction<ExecuteApprovalOutcome>(async (tx) => {
      const claimed = await tx.claimApprovedDraft(draftId, userId, workspaceId);
      if (claimed === null || claimed.workspace_id !== workspaceId) {
        return { status: 'skipped', draftId, reason: 'draft_not_claimable' };
      }

      claimedDraft = claimed;
      await dispatchByActionType(tx, claimed, executedAt);
      return {
        status: 'executed',
        draftId: claimed.id,
        actionType: claimed.action_type,
      };
    });

    if (claimedOutcome.status === 'skipped') {
      const latest = await repo.findDraft(draftId, userId, workspaceId);
      if (latest?.status === 'executed') {
        return { status: 'noop_already_executed', draftId };
      }
      return {
        status: 'skipped',
        draftId,
        reason: latest === null ? 'draft_not_found' : `status_${latest.status}`,
      };
    }

    return claimedOutcome;
  } catch (error: unknown) {
    if (error instanceof DraftStateConflictError) {
      return {
        status: 'skipped',
        draftId,
        reason: 'draft_state_changed',
      };
    }

    if (error instanceof DomainExecutionError) {
      const targetDraft = claimedDraft ?? existing;
      const reason = error.message;
      await repo.markDraftFailed(
        targetDraft.id,
        targetDraft.user_id,
        targetDraft.workspace_id,
        reason,
        {
          user_id: targetDraft.user_id,
          workspace_id: targetDraft.workspace_id,
          entity_type: 'action_draft',
          entity_id: targetDraft.id,
          event: 'approval_failed',
          metadata: {
            action_type: targetDraft.action_type,
            reason,
            detail: reason,
          },
        },
        {
          user_id: targetDraft.user_id,
          workspace_id: targetDraft.workspace_id,
          action_draft_id: targetDraft.id,
          channel: 'in_app',
          title: 'Eksekusi draf gagal',
          body: `Draf "${targetDraft.title}" gagal dijalankan: ${reason}`,
        },
      );

      return {
        status: 'failed',
        draftId: targetDraft.id,
        reason,
      };
    }

    throw new Error(sanitizeJobError(error));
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
      parsed.data.workspace_id,
      resolvedRepo,
    );
  };
}
