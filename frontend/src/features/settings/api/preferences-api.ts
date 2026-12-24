import {
  isNotificationPreferences,
  type NotificationPreferences,
} from '@/features/settings/types/schema';
import { apiRequest } from '@/lib/api-client';

export async function getNotificationPreferences(
  signal: AbortSignal,
): Promise<NotificationPreferences> {
  return apiRequest('/api/auth/me', isNotificationPreferences, { signal });
}

export async function updateEmailPreference(
  notifyEmail: boolean,
): Promise<NotificationPreferences> {
  return apiRequest('/api/auth/me', isNotificationPreferences, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notify_email: notifyEmail }),
  });
}
