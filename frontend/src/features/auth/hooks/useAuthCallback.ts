import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { useAuth } from '@/context/auth-context';
import { getSafeRedirectPath } from '@/lib/auth-redirect';

const CALLBACK_TIMEOUT_MS = 4000;

export interface UseAuthCallbackResult {
  readonly isConfigured: boolean;
  readonly isAuthenticated: boolean;
  readonly loading: boolean;
  readonly hasCode: boolean;
  readonly timedOut: boolean;
  readonly nextPath: string;
  readonly isAccessDenied: boolean;
  readonly callbackError: string | null;
}

export function useAuthCallback(): UseAuthCallbackResult {
  const { user, loading, isConfigured } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [timedOut, setTimedOut] = useState(false);

  const hashParams = useMemo(
    () => new URLSearchParams(location.hash.replace(/^#/, '')),
    [location.hash],
  );

  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/');
  const hasCode = searchParams.get('code') !== null;

  const errorCode = searchParams.get('error') ?? hashParams.get('error');
  const errorDescription =
    searchParams.get('error_description') ?? hashParams.get('error_description');

  const isAccessDenied = errorCode === 'access_denied';
  const callbackError =
    errorCode !== null || errorDescription !== null
      ? isAccessDenied
        ? 'Login dengan Google dibatalkan. Silakan pilih cara masuk lain atau coba lagi.'
        : errorDescription !== null && errorDescription.trim() !== ''
          ? errorDescription
          : 'Proses masuk dibatalkan atau gagal.'
      : null;

  useEffect(() => {
    if (!isConfigured || callbackError !== null || user !== null || !hasCode) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setTimedOut(true);
    }, CALLBACK_TIMEOUT_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isConfigured, callbackError, user, hasCode]);

  return {
    isConfigured,
    isAuthenticated: user !== null,
    loading,
    hasCode,
    timedOut,
    nextPath,
    isAccessDenied,
    callbackError,
  };
}
