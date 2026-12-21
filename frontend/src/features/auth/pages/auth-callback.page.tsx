import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { AlertCircleIcon } from 'lucide-react';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/auth-context';
import { getSafeRedirectPath } from '@/lib/auth-redirect';

const CALLBACK_TIMEOUT_MS = 4000;

export function AuthCallbackPage() {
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

  const callbackError =
    errorCode !== null || errorDescription !== null
      ? errorDescription !== null && errorDescription.trim() !== ''
        ? errorDescription
        : 'Authentication was cancelled or failed.'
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

  if (!isConfigured) {
    return <SupabaseConfigNotice />;
  }

  if (callbackError !== null) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Authentication failed</CardTitle>
            <CardDescription>We could not complete your sign-in request.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{callbackError}</AlertDescription>
            </Alert>
            <Button asChild className="w-full">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user !== null) {
    return <Navigate to={nextPath} replace />;
  }

  if (!timedOut && (loading || hasCode)) {
    return (
      <AuthLoadingCard
        title="Verifying authentication"
        description="Finishing your session, please wait a moment."
      />
    );
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Session not found</CardTitle>
          <CardDescription>
            The authentication link has expired or could not be processed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>Please sign in again to continue to Artha.</AlertDescription>
          </Alert>
          <Button asChild className="w-full">
            <Link to="/auth">Back to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
