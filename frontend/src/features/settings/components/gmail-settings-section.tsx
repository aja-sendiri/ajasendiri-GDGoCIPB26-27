import { AlertTriangleIcon, MailIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useGmailConnection } from '@/features/settings/hooks/useGmailConnection';
import { useGmailMessages } from '@/features/settings/hooks/useGmailMessages';
import { useWorkspace } from '@/features/workspaces';
import { formatGmailTimestamp } from './gmail-format';
import { GmailInboxSection } from './gmail-inbox-section';

const NO_WORKSPACE_VALUE = '__none__';

export function GmailSettingsSection() {
  const {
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
  } = useGmailConnection();
  const { workspaces } = useWorkspace();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const connected = status !== null && status.email !== null;
  const canReadInbox = connected && status.can_read_inbox && !status.needs_reconnect;
  const messages = useGmailMessages(canReadInbox);

  const selectedWorkspaceValue = status?.attachment_workspace_id ?? NO_WORKSPACE_VALUE;
  const selectedWorkspaceName =
    workspaces.find((ws) => ws.id === status?.attachment_workspace_id)?.name ??
    'Jangan ekstrak lampiran';

  function handleWorkspaceChange(value: string): void {
    const nextWorkspaceId = value === NO_WORKSPACE_VALUE ? null : value;
    void updateSettings({ attachment_workspace_id: nextWorkspaceId });
  }

  function handleSyncEnabledChange(checked: boolean): void {
    void updateSettings({ sync_enabled: checked });
  }

  async function handleSyncClick(): Promise<void> {
    const queued = await syncNow();
    if (queued) {
      messages.refresh();
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Email Usaha</CardTitle>
          <CardDescription>
            Hubungkan Gmail agar email pesanan, tagihan, dan tindak lanjut yang Anda setujui dikirim
            dari alamat Anda sendiri, serta menyinkronkan kotak masuk (hanya-baca) dan mengekstrak
            lampiran ke <em>workspace</em> pilihan Anda.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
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
            <>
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

              {connected && status.needs_reconnect ? (
                <Alert variant="destructive">
                  <AlertTriangleIcon className="size-4" aria-hidden="true" />
                  <AlertTitle>Perlu hubungkan ulang Gmail</AlertTitle>
                  <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      Koneksi Gmail lama perlu dihubungkan ulang agar fitur baca kotak masuk aktif.
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || !status.available}
                      onClick={connect}
                      className="min-h-11 shrink-0 sm:min-h-8"
                    >
                      Hubungkan ulang Gmail
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}

              {connected ? (
                <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-0.5">
                      <label
                        className={
                          savingSettings || status.needs_reconnect
                            ? 'flex min-h-11 cursor-not-allowed items-center justify-between gap-3 text-sm font-medium text-foreground sm:min-h-9 sm:justify-start'
                            : 'flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium text-foreground sm:min-h-9 sm:justify-start'
                        }
                      >
                        <span>Sync otomatis tiap 10 menit</span>
                        <Switch
                          checked={status.sync_enabled}
                          disabled={savingSettings || status.needs_reconnect}
                          onCheckedChange={handleSyncEnabledChange}
                          aria-label="Aktifkan sync otomatis Gmail tiap 10 menit"
                        />
                      </label>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {status.last_synced_at !== null
                          ? `Terakhir disinkronkan: ${formatGmailTimestamp(status.last_synced_at)}`
                          : 'Belum pernah disinkronkan.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={syncing || status.needs_reconnect}
                      onClick={() => void handleSyncClick()}
                      className="min-h-11 shrink-0 sm:min-h-9"
                    >
                      <RefreshCwIcon className="size-4" />
                      <span>{syncing ? 'Menjadwalkan...' : 'Sync sekarang'}</span>
                    </Button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        <em>Workspace</em> tujuan lampiran
                      </span>
                      <p className="text-xs text-muted-foreground">
                        Lampiran email yang didukung akan diekstrak ke daftar berkas konteks di{' '}
                        <em>workspace</em> ini.
                      </p>
                    </div>
                    <Select
                      value={selectedWorkspaceValue}
                      disabled={savingSettings || status.needs_reconnect}
                      onValueChange={handleWorkspaceChange}
                    >
                      <SelectTrigger
                        aria-label="Pilih workspace tujuan lampiran Gmail"
                        className="min-h-11 w-full bg-background data-[size=default]:h-11 sm:min-h-9 sm:w-64 sm:data-[size=default]:h-9"
                      >
                        <SelectValue placeholder="Jangan ekstrak lampiran">
                          {selectedWorkspaceName}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent position="popper" align="end">
                        <SelectItem value={NO_WORKSPACE_VALUE} className="min-h-10 sm:min-h-8">
                          Jangan ekstrak lampiran
                        </SelectItem>
                        {workspaces.map((ws) => (
                          <SelectItem key={ws.id} value={ws.id} className="min-h-10 sm:min-h-8">
                            {ws.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {status.last_sync_error !== null ? (
                    <Alert variant="destructive">
                      <AlertTitle>Sinkronisasi terakhir gagal</AlertTitle>
                      <AlertDescription className="break-words">
                        {status.last_sync_error}
                      </AlertDescription>
                    </Alert>
                  ) : null}
                </div>
              ) : null}

              {canReadInbox ? <GmailInboxSection messages={messages} /> : null}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Putuskan Gmail?"
        description="Email berikutnya akan dikirim dari alamat Artha dan sinkronisasi kotak masuk berhenti. Anda bisa menghubungkan Gmail lagi kapan saja."
        confirmLabel="Putuskan"
        variant="destructive"
        onConfirm={disconnect}
      />
    </>
  );
}
