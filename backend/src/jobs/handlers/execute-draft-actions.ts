import {
  DraftStateConflictError,
  type ApprovalExecutorTx,
  type ExecutableDraftRow,
} from './execute-approval.dto.js';

export function resolveDraftAmount(draft: ExecutableDraftRow): number {
  if (draft.total_amount === null) {
    return 0;
  }
  const parsed = Number(draft.total_amount);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function extractDraftItems(payload: Record<string, unknown>): Record<string, unknown>[] {
  const rawItems = payload.items;
  if (!Array.isArray(rawItems)) {
    return [];
  }
  return rawItems.filter(
    (item): item is Record<string, unknown> => typeof item === 'object' && item !== null,
  );
}

export async function executePurchaseOrderDraft(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  executedAt: string,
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
    type: 'purchase',
    reference_no: referenceNo,
    total_amount: amount,
    status: 'draft',
    items: extractDraftItems(draft.payload),
  });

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
      transaction_status: 'draft',
      executed_at: executedAt,
    },
  });
  await tx.insertNotification({
    user_id: draft.user_id,
    workspace_id: draft.workspace_id,
    action_draft_id: draft.id,
    channel: 'in_app',
    title: 'Draf PO siap ditindaklanjuti',
    body: `Draf pesanan "${draft.title}" berhasil disimpan sebagai transaksi draf.`,
  });
}

export async function executeInvoiceDraft(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  executedAt: string,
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
    type: 'sale',
    reference_no: referenceNo,
    total_amount: amount,
    status: 'draft',
    items: extractDraftItems(draft.payload),
  });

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
      transaction_status: 'draft',
      executed_at: executedAt,
    },
  });
  await tx.insertNotification({
    user_id: draft.user_id,
    workspace_id: draft.workspace_id,
    action_draft_id: draft.id,
    channel: 'in_app',
    title: 'Draf invoice siap dikirim',
    body: `Draf invoice "${draft.title}" berhasil disimpan sebagai transaksi draf.`,
  });
}

export async function executeFollowupMessage(
  tx: ApprovalExecutorTx,
  draft: ExecutableDraftRow,
  executedAt: string,
): Promise<void> {
  const messagePreview =
    typeof draft.payload.message === 'string' && draft.payload.message.trim() !== ''
      ? draft.payload.message.trim().slice(0, 500)
      : (draft.summary ?? `Tindak lanjut "${draft.title}" siap dikirim secara manual.`);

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
      delivery_mode: 'in_app_outbox',
      executed_at: executedAt,
    },
  });
  await tx.insertNotification({
    user_id: draft.user_id,
    workspace_id: draft.workspace_id,
    action_draft_id: draft.id,
    channel: 'in_app',
    title: 'Draf tindak lanjut siap dikirim',
    body: messagePreview,
  });
}
