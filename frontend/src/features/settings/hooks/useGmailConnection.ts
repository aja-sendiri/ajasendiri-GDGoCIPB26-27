import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  createGmailAuthUrl,
  disconnectGmail,
  getGmailStatus,
  triggerGmailSync,
  updateGmailSettings,
  type UpdateGmailSettingsPayload,
} from '@/features/settings/api/gmail-api';
import type { GmailStatus } from '@/features/settings/types/schema';
import { ApiError } from '@/lib/api-client';

export interface UseGmailConnectionResult {
  readonly status: GmailStatus | null;
  readonly error: string | null;
  readonly busy: boolean;
  readonly syncing: boolean;
  readonly savingSettings: boolean;
  readonly retry: () => void;
  readonly connect: () => void;
  readonly disconnect: () => void;
  readonly updateSettings: (payload: UpdateGmailSettingsPayload) => Promise<void>;
  readonly syncNow: () => Promise<boolean>;
}

export function useGmailConnection(): UseGmailConnectionResult {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getGmailStatus(controller.signal).then(setStatus, (err: unknown) => {
      if (!controller.signal.aborted) {
        setError(err instanceof ApiError ? err.message : 'Status Gmail gagal dimuat.');
      }
    });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((current) => current + 1);
  }, []);

  const connect = useCallback(() => {
    setBusy(true);
    createGmailAuthUrl().then(
      ({ url }) => window.location.assign(url),
      (err: unknown) => {
        toast.error(err instanceof ApiError ? err.message : 'Gagal membuka halaman Google.');
        setBusy(false);
      },
    );
  }, []);

  const disconnect = useCallback(() => {
    setBusy(true);
    disconnectGmail()
      .then(
        (next) => {
          setStatus(next);
          toast.success('Gmail diputuskan');
        },
        (err: unknown) => {
          toast.error(err instanceof ApiError ? err.message : 'Gagal memutuskan Gmail.');
        },
      )
      .finally(() => setBusy(false));
  }, []);

  const updateSettings = useCallback(async (payload: UpdateGmailSettingsPayload) => {
    setSavingSettings(true);
    try {
      const next = await updateGmailSettings(payload);
      setStatus(next);
      toast.success('Pengaturan Gmail disimpan');
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menyimpan pengaturan Gmail.');
    } finally {
      setSavingSettings(false);
    }
  }, []);

  const syncNow = useCallback(async (): Promise<boolean> => {
    setSyncing(true);
    try {
      const result = await triggerGmailSync();
      toast.success(
        result.status === 'already_queued'
          ? 'Sinkronisasi Gmail sedang berjalan'
          : 'Sinkronisasi Gmail dijadwalkan',
        {
          description:
            'Pesan terbaru diproses di latar belakang dan waktu sync diperbarui setelah selesai.',
        },
      );
      setAttempt((current) => current + 1);
      return true;
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menjadwalkan sinkronisasi Gmail.');
      return false;
    } finally {
      setSyncing(false);
    }
  }, []);

  return {
    status,
    error,
    busy,
    syncing,
    savingSettings,
    retry,
    connect,
    disconnect,
    updateSettings,
    syncNow,
  };
}
