import {
  CheckSquareIcon,
  CircleCheckIcon,
  ClockIcon,
  FileTextIcon,
  type LucideIcon,
} from 'lucide-react';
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
    <section
      aria-label="Ringkasan metrik data demo"
      className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {items.map((item) => {
        const Icon = KPI_ICON_MAP[item.icon];
        return (
          <Card key={item.id} size="sm" className="h-full">
            <CardContent className="flex h-full flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                  <p className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums xl:text-3xl">
                    {item.value}
                  </p>
                </div>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{item.note}</p>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
