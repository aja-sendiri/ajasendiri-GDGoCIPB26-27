import { InfoIcon } from 'lucide-react';
import { PageHeader } from '@/components/custom/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DashboardActivityFeed } from '@/features/dashboard/components/dashboard-activity-feed';
import { DashboardDraftList } from '@/features/dashboard/components/dashboard-draft-list';
import { DashboardKpiGrid } from '@/features/dashboard/components/dashboard-kpi-grid';
import { DashboardQuickActions } from '@/features/dashboard/components/dashboard-quick-actions';
import {
  DASHBOARD_QUICK_ACTIONS,
  DEMO_DRAFT_PREVIEWS,
  DEMO_KPI_ITEMS,
  DEMO_RECENT_ACTIVITIES,
} from '@/features/dashboard/data/dashboard-mock';

export function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard Artha"
        description="Ringkasan operasional dan antrean tinjauan manusia dalam tampilan statis awal."
        trailing={<Badge variant="secondary">Data Demo</Badge>}
      />

      <Alert>
        <InfoIcon />
        <AlertTitle>Mode pratinjau statis (Data Demo / Contoh)</AlertTitle>
        <AlertDescription>
          Angka, draf, dan aktivitas di halaman ini bersifat sintetis untuk kebutuhan pratinjau
          antarmuka sebelum integrasi <em>backend</em> seluruh menu selesai.
        </AlertDescription>
      </Alert>

      <DashboardKpiGrid items={DEMO_KPI_ITEMS} />

      <DashboardQuickActions actions={DASHBOARD_QUICK_ACTIONS} />

      <div className="grid items-stretch gap-4 lg:grid-cols-2">
        <DashboardDraftList items={DEMO_DRAFT_PREVIEWS} />
        <DashboardActivityFeed items={DEMO_RECENT_ACTIVITIES} />
      </div>
    </div>
  );
}
