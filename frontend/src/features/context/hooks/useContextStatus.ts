import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { getContext } from '../api/getContext';
import type { ContextResource } from '../types/schema';

export type ContextStatusState = 'loading' | 'empty' | 'error' | 'success';

export interface UseContextStatusResult {
  readonly status: ContextStatusState;
  readonly data: ContextResource | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly refresh: () => void;
}

interface ContextViewState {
  readonly status: ContextStatusState;
  readonly data: ContextResource | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

const INITIAL_STATE: ContextViewState = {
  status: 'loading',
  data: null,
  errorMessage: null,
  isRefreshing: false,
};

const API_ERROR_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'Tidak dapat terhubung ke layanan Artha. Periksa koneksi atau status server.',
  INVALID_PATH: 'Alamat permintaan layanan tidak valid.',
  INVALID_JSON: 'Respons dari layanan Artha bukan format JSON yang valid.',
  INVALID_ENVELOPE: 'Format respons dari layanan Artha tidak sesuai kontrak API.',
  INVALID_DATA: 'Data konteks dari layanan Artha tidak memenuhi struktur yang diharapkan.',
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function hasEmptyContextFields(resource: ContextResource): boolean {
  return (
    resource.service.trim() === '' ||
    resource.scope.trim() === '' ||
    resource.timestamp.trim() === ''
  );
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const mappedMessage = API_ERROR_MESSAGES[error.code];
    if (mappedMessage !== undefined) {
      return mappedMessage;
    }

    if (error.message.trim() !== '') {
      return error.message;
    }

    return 'Terjadi kesalahan saat mengambil status konteks layanan.';
  }

  return 'Terjadi kesalahan saat memproses respons layanan Artha.';
}

export function useContextStatus(): UseContextStatusResult {
  const [state, setState] = useState<ContextViewState>(INITIAL_STATE);
  const [requestCount, setRequestCount] = useState(0);

  const refresh = useCallback(() => {
    setState((previous) => ({
      status: previous.status === 'success' ? 'success' : 'loading',
      data: previous.status === 'success' ? previous.data : null,
      errorMessage: null,
      isRefreshing: true,
    }));
    setRequestCount((count) => count + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadContext(): Promise<void> {
      try {
        const resource = await getContext(controller.signal);
        if (controller.signal.aborted) {
          return;
        }

        if (hasEmptyContextFields(resource)) {
          setState({
            status: 'empty',
            data: null,
            errorMessage: null,
            isRefreshing: false,
          });
          return;
        }

        setState({
          status: 'success',
          data: resource,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (error: unknown) {
        if (controller.signal.aborted || isAbortError(error)) {
          return;
        }

        setState({
          status: 'error',
          data: null,
          errorMessage: resolveErrorMessage(error),
          isRefreshing: false,
        });
      }
    }

    void loadContext();

    return () => {
      controller.abort();
    };
  }, [requestCount]);

  return {
    status: state.status,
    data: state.data,
    errorMessage: state.errorMessage,
    isRefreshing: state.isRefreshing,
    refresh,
  };
}
