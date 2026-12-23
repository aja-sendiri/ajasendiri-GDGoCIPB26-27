import { normalizeUuidParam } from '@/lib/url-state';
import type { NotificationChannel } from '@/features/notifications/types/schema';

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: 'Dalam aplikasi',
  email: 'Email',
  both: 'Aplikasi & email',
};

export function formatUnreadBadge(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  const normalized = Math.trunc(count);
  if (normalized <= 0) {
    return null;
  }
  return normalized >= 10 ? '9+' : String(normalized);
}

export function buildNotificationBellAriaLabel(unreadCount: number): string {
  const safeCount = Number.isFinite(unreadCount) ? Math.max(0, Math.trunc(unreadCount)) : 0;
  if (safeCount === 0) {
    return 'Notifikasi';
  }
  return `Notifikasi, ${safeCount} belum dibaca`;
}

export function getNotificationChannelLabel(channel: NotificationChannel): string {
  return CHANNEL_LABELS[channel];
}

export function resolveNotificationDraftPath(actionDraftId: string | null): string | null {
  const normalized = normalizeUuidParam(actionDraftId);
  if (normalized === null) {
    return null;
  }
  return `/approvals?draft=${encodeURIComponent(normalized)}`;
}

export function formatNotificationRelativeTime(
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
