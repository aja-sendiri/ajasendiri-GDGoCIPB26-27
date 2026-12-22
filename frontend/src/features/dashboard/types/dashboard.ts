import type { SemanticStatus } from '@/components/custom/status-badge';

export type DashboardKpiIcon = 'check-square' | 'file-text' | 'circle-check' | 'clock';
export type DashboardActivityIcon = 'file-text' | 'triangle-alert' | 'message-square' | 'folder';
export type DashboardQuickActionIcon = 'message-square' | 'folder' | 'check-square';

export interface DashboardKpi {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly note: string;
  readonly icon: DashboardKpiIcon;
}

export interface DashboardDraftPreview {
  readonly id: string;
  readonly title: string;
  readonly actionLabel: string;
  readonly partyName: string;
  readonly amountIdr: number | null;
  readonly confidenceScore: number;
  readonly status: SemanticStatus;
  readonly createdLabel: string;
}

export interface DashboardActivity {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly timeLabel: string;
  readonly icon: DashboardActivityIcon;
}

export interface DashboardQuickAction {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly path: string;
  readonly icon: DashboardQuickActionIcon;
  readonly primary?: boolean;
}
