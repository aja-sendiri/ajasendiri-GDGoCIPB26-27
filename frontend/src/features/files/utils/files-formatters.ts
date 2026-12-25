import type { SemanticStatus } from '@/components/custom/status-badge';
import type { ContextAiStatus, ContextSourceType } from '@/features/chat/types/schema';

export interface FileStatusBadgeConfig {
  readonly status: SemanticStatus;
  readonly label: string;
}

const FILE_STATUS_CONFIG: Record<ContextAiStatus, FileStatusBadgeConfig> = {
  pending: { status: 'pending', label: 'Menunggu' },
  processing: { status: 'executing', label: 'Diproses' },
  completed: { status: 'completed', label: 'Selesai' },
  failed: { status: 'failed', label: 'Gagal' },
};

const SOURCE_TYPE_LABELS: Record<ContextSourceType, string> = {
  xlsx: 'XLSX',
  pdf: 'PDF',
  image: 'Gambar',
  zip: 'ZIP',
  chat_text: 'Teks',
};

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const FULL_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function getFileStatusBadgeConfig(aiStatus: ContextAiStatus): FileStatusBadgeConfig {
  return FILE_STATUS_CONFIG[aiStatus];
}

export function getSourceTypeLabel(sourceType: ContextSourceType): string {
  return SOURCE_TYPE_LABELS[sourceType];
}

export function formatFileRelativeDate(
  isoString: string,
  nowMs: number = Date.now(),
): string {
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) {
    return '-';
  }
  const diffSeconds = Math.floor((nowMs - timestamp) / 1000);
  if (diffSeconds < 60) {
    return 'Baru saja';
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} menit lalu`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return 'Kemarin';
  }
  if (diffDays < 7) {
    return `${diffDays} hari lalu`;
  }
  return SHORT_DATE_FORMATTER.format(new Date(timestamp));
}

export function formatFileFullDateTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return FULL_DATE_TIME_FORMATTER.format(parsed);
}
