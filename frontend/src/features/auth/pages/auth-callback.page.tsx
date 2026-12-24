import { Link, Navigate } from 'react-router';
import { AlertCircleIcon } from 'lucide-react';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthCallback } from '../hooks/useAuthCallback';

export function AuthCallbackPage() {
  const {
    isConfigured,
    isAuthenticated,
    loading,
    hasCode,
    timedOut,
    nextPath,
    isAccessDenied,
    callbackError,
  } = useAuthCallback();

  if (!isConfigured) {
    return <SupabaseConfigNotice />;
  }

  if (callbackError !== null) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>{isAccessDenied ? 'Login dibatalkan' : 'Gagal masuk'}</CardTitle>
            <CardDescription>Proses masuk belum selesai.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{callbackError}</AlertDescription>
            </Alert>
            <Button asChild className="w-full">
              <Link to="/auth">Kembali ke halaman masuk</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={nextPath} replace />;
  }

  if (!timedOut && (loading || hasCode)) {
    return <AuthLoadingCard />;
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sesi tidak ditemukan</CardTitle>
          <CardDescription>
            Tautan masuk sudah kedaluwarsa atau gagal diproses.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>Silakan masuk lagi untuk melanjutkan ke Artha.</AlertDescription>
          </Alert>
          <Button asChild className="w-full">
            <Link to="/auth">Kembali ke halaman masuk</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
