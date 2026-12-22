import { ArrowRightIcon, CheckSquareIcon, FolderIcon, MessageSquareIcon, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type {
  DashboardQuickAction,
  DashboardQuickActionIcon,
} from '@/features/dashboard/types/dashboard';
import { cn } from '@/lib/utils';

export interface DashboardQuickActionsProps {
  readonly actions: readonly DashboardQuickAction[];
}

const ACTION_ICON_MAP: Record<DashboardQuickActionIcon, LucideIcon> = {
  'message-square': MessageSquareIcon,
  folder: FolderIcon,
  'check-square': CheckSquareIcon,
};

export function DashboardQuickActions({ actions }: DashboardQuickActionsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Aksi Cepat</CardTitle>
        <CardDescription>
          Pintasan menuju ruang <em>chat</em>, pengelolaan berkas, dan antrean persetujuan.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid items-stretch gap-3 xl:grid-cols-3">
          {actions.map((action) => {
            const Icon = ACTION_ICON_MAP[action.icon];
            const isPrimary = action.primary === true;
            return (
              <Link
                key={action.id}
                to={action.path}
                className={cn(
                  'group flex h-full min-h-11 cursor-pointer items-start justify-between gap-3 rounded-xl border p-4 transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
                  isPrimary
                    ? 'border-primary/25 bg-accent/60 hover:bg-accent'
                    : 'border-border bg-card hover:bg-muted/60',
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      isPrimary
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-foreground',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{action.label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {action.description}
                    </p>
                  </div>
                </div>
                <ArrowRightIcon
                  aria-hidden="true"
                  className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                />
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
