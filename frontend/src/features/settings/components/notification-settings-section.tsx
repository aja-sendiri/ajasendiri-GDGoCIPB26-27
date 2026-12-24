import { RefreshCwIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useEmailPreference } from '@/features/settings/hooks/useEmailPreference';

export function NotificationSettingsSection() {
  const { enabled, error, busy, retry, change } = useEmailPreference();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferensi Notifikasi</CardTitle>
        <CardDescription>Atur cara Artha memberi kabar kepada Anda.</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Di dalam aplikasi</span>
            <p className="text-sm text-muted-foreground">
              Hasil persetujuan selalu muncul di halaman Notifikasi.
            </p>
          </div>
          <Badge variant="outline">Selalu aktif</Badge>
        </div>

        {error !== null ? (
          <Alert variant="destructive">
            <AlertTitle>Gagal memuat preferensi email</AlertTitle>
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
        ) : enabled === null ? (
          <div aria-busy="true">
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="notify-email" className="text-sm font-medium">
                Email
              </label>
              <p id="notify-email-description" className="text-sm text-muted-foreground">
                Kirim kabar ke email akun Anda saat email ke pemasok atau pelanggan terkirim.
              </p>
            </div>
            <Switch
              id="notify-email"
              aria-describedby="notify-email-description"
              checked={enabled}
              disabled={busy}
              onCheckedChange={change}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
