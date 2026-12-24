import {
  FileTextIcon,
  FolderIcon,
  MessageSquareIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type {
  DashboardActivity,
  DashboardActivityIcon,
} from '@/features/dashboard/types/dashboard';

export interface DashboardActivityFeedProps {
  readonly items: readonly DashboardActivity[];
}

const ACTIVITY_ICON_MAP: Record<DashboardActivityIcon, LucideIcon> = {
  'file-text': FileTextIcon,
  'triangle-alert': TriangleAlertIcon,
  'message-square': MessageSquareIcon,
  folder: FolderIcon,
};

export function DashboardActivityFeed({ items }: DashboardActivityFeedProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>Aktivitas AI &amp; Berkas Terbaru</CardTitle>
        <CardDescription>
          Jejak pemrosesan dokumen dan draf operasional harian dalam mode contoh.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {items.map((item) => {
          const Icon = ACTIVITY_ICON_MAP[item.icon];
          return (
            <div
              key={item.id}
              className="flex items-start gap-3 rounded-lg border border-border bg-card p-3.5"
            >
              <span
                className={
                  item.icon === 'triangle-alert'
                    ? 'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-terracotta-soft text-terracotta'
                    : 'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground'
                }
              >
                <Icon className="size-4" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <Badge variant="secondary">{item.category}</Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {item.timeLabel}
                </span>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
