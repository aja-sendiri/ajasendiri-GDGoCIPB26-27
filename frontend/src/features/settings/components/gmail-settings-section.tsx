import { MailIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useGmailConnection } from '@/features/settings/hooks/useGmailConnection';

export function GmailSettingsSection() {
  const { status, error, busy, retry, connect, disconnect } = useGmailConnection();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const connected = status !== null && status.email !== null;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Email Usaha</CardTitle>
          <CardDescription>
            Hubungkan Gmail agar email pesanan, tagihan, dan tindak lanjut yang Anda setujui dikirim
            dari alamat Anda sendiri. Artha hanya meminta izin mengirim email, tidak membaca kotak
            masuk Anda.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {error !== null ? (
            <Alert variant="destructive">
              <AlertTitle>Gagal memuat status Gmail</AlertTitle>
              <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={retry}
                  className="min-h-11 sm:min-h-8"
                >
                  <RefreshCwIcon className="size-4" />
                  <span>Muat ulang</span>
                </Button>
              </AlertDescription>
            </Alert>
          ) : status === null ? (
            <div aria-busy="true">
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <MailIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">Gmail</span>
                    <Badge variant={connected ? 'default' : 'outline'}>
                      {connected ? 'Terhubung' : 'Belum terhubung'}
                    </Badge>
                  </div>
                  <p className="text-sm break-words text-muted-foreground">
                    {connected
                      ? status.email
                      : status.available
                        ? 'Email saat ini dikirim dari alamat Artha.'
                        : 'Koneksi Gmail belum tersedia di server ini. Email dikirim dari alamat Artha.'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant={connected ? 'outline' : 'default'}
                  disabled={busy || !status.available}
                  onClick={connect}
                  className="min-h-11 sm:min-h-9"
                >
                  {connected ? 'Hubungkan ulang' : 'Hubungkan Gmail'}
                </Button>
                {connected ? (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setConfirmOpen(true)}
                    className="min-h-11 sm:min-h-9"
                  >
                    Putuskan
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Putuskan Gmail?"
        description="Email berikutnya akan dikirim dari alamat Artha. Anda bisa menghubungkan Gmail lagi kapan saja."
        confirmLabel="Putuskan"
        variant="destructive"
        onConfirm={disconnect}
      />
    </>
  );
}
