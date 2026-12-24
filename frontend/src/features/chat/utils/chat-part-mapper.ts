import {
  extractDraftIdFromSummary,
  type ChatDraftSummary,
  type ChatTraceStep,
  type ToolCallResource,
} from '../types/schema';

interface ToolLabelEntry {
  readonly running: string;
  readonly completed: string;
  readonly failed: string;
}

const TOOL_LABELS: Record<string, ToolLabelEntry> = {
  read_products: {
    running: 'Memeriksa daftar produk & stok',
    completed: 'Daftar produk diperiksa',
    failed: 'Gagal memeriksa daftar produk',
  },
  read_contacts: {
    running: 'Memeriksa data kontak pemasok & pelanggan',
    completed: 'Data kontak diperiksa',
    failed: 'Gagal memeriksa data kontak',
  },
  read_approvals_history: {
    running: 'Meninjau riwayat draf persetujuan',
    completed: 'Riwayat persetujuan diperiksa',
    failed: 'Gagal meninjau riwayat persetujuan',
  },
  create_action_draft: {
    running: 'Menyusun draf aksi persetujuan',
    completed: 'Draf aksi dibuat',
    failed: 'Gagal membuat draf aksi',
  },
  read_file_context: {
    running: 'Membaca berkas lampiran konteks',
    completed: 'Berkas lampiran dibaca',
    failed: 'Gagal membaca berkas lampiran',
  },
  ask_user: {
    running: 'Menyiapkan pertanyaan klarifikasi',
    completed: 'Menunggu jawaban Anda',
    failed: 'Gagal menyiapkan pertanyaan',
  },
};

export function getToolStepLabel(
  toolName: string,
  status: ChatTraceStep['status'],
): string {
  const entry = TOOL_LABELS[toolName];
  if (entry !== undefined) {
    return entry[status];
  }
  if (status === 'running') {
    return `Menjalankan ${toolName}`;
  }
  if (status === 'failed') {
    return `Gagal menjalankan ${toolName}`;
  }
  return `${toolName} selesai`;
}

export function mapToolCallToTraceStep(toolCall: ToolCallResource): ChatTraceStep {
  const status: ChatTraceStep['status'] =
    toolCall.status === 'pending'
      ? 'running'
      : toolCall.status === 'failed'
        ? 'failed'
        : 'completed';

  return {
    id: toolCall.id,
    toolCallId: toolCall.tool_call_id,
    toolName: toolCall.tool_name,
    stepNumber: toolCall.step_number,
    status,
    latencyMs: toolCall.latency_ms,
    errorMessage: toolCall.error_message,
    resultSummary: toolCall.result_summary,
  };
}

function readOptionalString(
  record: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (record === null || record === undefined) {
    return null;
  }
  const value = record[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function extractDraftSummaries(
  steps: readonly ChatTraceStep[],
): readonly ChatDraftSummary[] {
  const drafts: ChatDraftSummary[] = [];
  const seenIds = new Set<string>();

  for (const step of steps) {
    if (step.toolName !== 'create_action_draft' || step.status !== 'completed') {
      continue;
    }
    const draftId = extractDraftIdFromSummary(step.resultSummary);
    if (draftId === null || seenIds.has(draftId)) {
      continue;
    }
    seenIds.add(draftId);
    drafts.push({
      draftId,
      actionType: readOptionalString(step.resultSummary, 'action_type'),
      title: readOptionalString(step.resultSummary, 'title'),
      summary: readOptionalString(step.resultSummary, 'summary'),
      status: readOptionalString(step.resultSummary, 'status'),
      duplicateWarning: readOptionalString(step.resultSummary, 'duplicate_warning'),
      autoApproved: step.resultSummary?.auto_approved === true,
    });
  }

  return drafts;
}

export function formatActionTypeLabel(actionType: string | null): string {
  switch (actionType) {
    case 'record_purchase':
      return 'Pencatatan Pembelian';
    case 'record_sale':
      return 'Pencatatan Penjualan';
    case 'stock_adjustment':
      return 'Penyesuaian Stok';
    case 'purchase_order_draft':
      return 'Draf Pesanan Pembelian';
    case 'invoice_draft':
      return 'Draf Faktur';
    case 'followup_message':
      return 'Pesan Tindak Lanjut';
    default:
      return 'Draf Aksi HITL';
  }
}
