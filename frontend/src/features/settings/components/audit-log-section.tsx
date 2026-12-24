import { RefreshCwIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAuditEventLabel, formatTimestampId } from '@/features/approvals';
import { useAuditLogs } from '@/features/settings/hooks/useAuditLogs';
import { useWorkspace } from '@/features/workspaces';

function AuditLogSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-14 w-full rounded-lg" />
    </div>
  );
}

function AuditLogList({ workspaceId }: { readonly workspaceId: string }) {
  const { items, error, retry } = useAuditLogs(workspaceId);

  if (error !== null) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Gagal memuat riwayat</AlertTitle>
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
    );
  }

  if (items === null) {
    return <AuditLogSkeleton />;
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        <p>Belum ada riwayat. Keputusan Anda atas draf Artha akan tercatat di sini.</p>
        <Button asChild variant="outline" className="min-h-11 sm:min-h-9">
          <Link to="/approvals">Buka halaman Approval</Link>
        </Button>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-2">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">{formatAuditEventLabel(item.event)}</span>
            <time dateTime={item.created_at} className="text-xs text-muted-foreground">
              {formatTimestampId(item.created_at)}
            </time>
          </div>
          {item.entity_type === 'action_draft' && item.entity_id !== null ? (
            <Button asChild variant="ghost" className="min-h-11 sm:min-h-9">
              <Link to={`/approvals?draft=${encodeURIComponent(item.entity_id)}`}>Lihat draf</Link>
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function AuditLogSection() {
  const { activeWorkspaceId } = useWorkspace();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <em>Audit Log</em>
        </CardTitle>
        <CardDescription>
          Maksimal 20 aktivitas terbaru di <em>workspace</em> aktif, termasuk keputusan Anda dan hasil
          pengiriman email.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {activeWorkspaceId === null ? (
          <AuditLogSkeleton />
        ) : (
          <AuditLogList key={activeWorkspaceId} workspaceId={activeWorkspaceId} />
        )}
      </CardContent>
    </Card>
  );
}
