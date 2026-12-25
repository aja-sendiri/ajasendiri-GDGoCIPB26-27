import type { GmailAttachment } from '@/features/settings/types/schema';

export function formatGmailTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getExtractionStatusLabel(status: GmailAttachment['extraction_status']): string {
  switch (status) {
    case 'extracted':
      return 'Terekstrak';
    case 'pending':
      return 'Menunggu';
    case 'failed':
      return 'Gagal';
    case 'skipped':
      return 'Dilewati';
  }
}

export function getExtractionStatusVariant(
  status: GmailAttachment['extraction_status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'extracted':
      return 'default';
    case 'pending':
      return 'secondary';
    case 'failed':
      return 'destructive';
    case 'skipped':
      return 'outline';
  }
}
