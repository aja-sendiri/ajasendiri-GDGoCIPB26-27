import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  getNotificationPreferences,
  updateEmailPreference,
} from '@/features/settings/api/preferences-api';
import { ApiError } from '@/lib/api-client';

export interface UseEmailPreferenceResult {
  readonly enabled: boolean | null;
  readonly error: string | null;
  readonly busy: boolean;
  readonly retry: () => void;
  readonly change: (enabled: boolean) => void;
}

export function useEmailPreference(): UseEmailPreferenceResult {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getNotificationPreferences(controller.signal).then(
      ({ notify_email }) => setEnabled(notify_email),
      (err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof ApiError ? err.message : 'Preferensi gagal dimuat.');
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((current) => current + 1);
  }, []);

  const change = (next: boolean) => {
    setBusy(true);
    updateEmailPreference(next)
      .then(
        ({ notify_email }) => {
          setEnabled(notify_email);
          toast.success(
            notify_email ? 'Notifikasi email diaktifkan' : 'Notifikasi email dimatikan',
          );
        },
        (err: unknown) => {
          toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan preferensi.');
        },
      )
      .finally(() => setBusy(false));
  };

  return { enabled, error, busy, retry, change };
}
