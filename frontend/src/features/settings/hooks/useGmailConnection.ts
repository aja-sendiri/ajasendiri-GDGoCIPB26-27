import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  createGmailAuthUrl,
  disconnectGmail,
  getGmailStatus,
} from '@/features/settings/api/gmail-api';
import type { GmailStatus } from '@/features/settings/types/schema';
import { ApiError } from '@/lib/api-client';

export interface UseGmailConnectionResult {
  readonly status: GmailStatus | null;
  readonly error: string | null;
  readonly busy: boolean;
  readonly retry: () => void;
  readonly connect: () => void;
  readonly disconnect: () => void;
}

export function useGmailConnection(): UseGmailConnectionResult {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  const connect = () => {
    setBusy(true);
    createGmailAuthUrl().then(
      ({ url }) => window.location.assign(url),
      (err: unknown) => {
        toast.error(err instanceof ApiError ? err.message : 'Gagal membuka halaman Google.');
        setBusy(false);
      },
    );
  };

  const disconnect = () => {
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
  };

  return { status, error, busy, retry, connect, disconnect };
}
