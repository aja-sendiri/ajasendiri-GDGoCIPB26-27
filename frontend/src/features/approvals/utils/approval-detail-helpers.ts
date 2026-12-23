const AUDIT_EVENT_LABELS: Record<string, string> = {
  approval_approved: 'Draf disetujui',
  approval_rejected: 'Draf ditolak',
  approval_retried: 'Eksekusi dijadwalkan ulang',
  approval_executed: 'Aksi berhasil dieksekusi',
  approval_failed: 'Eksekusi gagal',
  email_sent: 'Email terkirim',
  email_skipped: 'Email tidak terkirim',
  email_failed: 'Email gagal terkirim',
  context_file_registered: 'Berkas didaftarkan',
  context_file_uploaded: 'Berkas diunggah',
  context_file_deleted: 'Berkas dihapus',
};

export function getSafeSignedFileUrl(rawUrl: string | null | undefined): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed === '') {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatFileSizeId(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Ukuran tidak diketahui';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatAuditEventLabel(event: string): string {
  return AUDIT_EVENT_LABELS[event] ?? event.replace(/_/g, ' ');
}

export function extractAuditNote(metadata: Record<string, unknown>): string | null {
  const note = metadata.decision_note;
  if (typeof note === 'string' && note.trim() !== '') {
    return note.trim();
  }
  const reason = metadata.reason;
  if (typeof reason === 'string' && reason.trim() !== '') {
    return reason.trim();
  }
  return null;
}
