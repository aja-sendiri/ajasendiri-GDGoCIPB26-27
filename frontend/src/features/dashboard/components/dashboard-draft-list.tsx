import { ArrowRightIcon } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/custom/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatIdrCurrency } from '@/features/dashboard/data/dashboard-mock';
import type { DashboardDraftPreview } from '@/features/dashboard/types/dashboard';

export interface DashboardDraftListProps {
  readonly items: readonly DashboardDraftPreview[];
}

export function DashboardDraftList({ items }: DashboardDraftListProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>Draf Approval Contoh</CardTitle>
        <CardDescription>
          Pratinjau statis alur <em>Human-in-the-Loop</em> sebelum terhubung ke API.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{item.actionLabel}</Badge>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-sm font-medium text-foreground">{item.title}</p>
              <p className="text-xs text-muted-foreground">
                {item.partyName} · {item.createdLabel}
              </p>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-2 text-xs sm:flex-col sm:items-end sm:gap-1">
              <span className="font-mono font-medium text-foreground tabular-nums">
                {item.amountIdr !== null ? formatIdrCurrency(item.amountIdr) : 'Non-nominal'}
              </span>
              <span className="font-mono text-muted-foreground tabular-nums">
                Keyakinan {item.confidenceScore}%
              </span>
            </div>
          </div>
        ))}
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">
        <span className="text-xs text-muted-foreground">Data sintetis untuk pratinjau</span>
        <Button asChild variant="outline" size="sm" className="min-h-11 cursor-pointer sm:min-h-8">
          <Link to="/approvals">
            Tinjau Approval
            <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
