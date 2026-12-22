import {
  CheckSquareIcon,
  CircleCheckIcon,
  ClockIcon,
  FileTextIcon,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { DashboardKpi, DashboardKpiIcon } from '@/features/dashboard/types/dashboard';

export interface DashboardKpiGridProps {
  readonly items: readonly DashboardKpi[];
}

const KPI_ICON_MAP: Record<DashboardKpiIcon, LucideIcon> = {
  'check-square': CheckSquareIcon,
  'file-text': FileTextIcon,
  'circle-check': CircleCheckIcon,
  clock: ClockIcon,
};

export function DashboardKpiGrid({ items }: DashboardKpiGridProps) {
  return (
    <section aria-label="Ringkasan metrik data demo" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = KPI_ICON_MAP[item.icon];
        return (
          <Card key={item.id} size="sm">
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <Badge variant="outline" className="text-[11px]">
                  Contoh
                </Badge>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                <p className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  {item.value}
                </p>
                <p className="text-xs text-muted-foreground">{item.note}</p>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
