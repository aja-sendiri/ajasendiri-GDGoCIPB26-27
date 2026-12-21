import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export type SemanticStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'failed'
  | 'active';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

interface StatusConfig {
  readonly label: string;
  readonly variant: BadgeVariant;
}

const STATUS_CONFIG: Record<SemanticStatus, StatusConfig> = {
  pending: { label: 'Menunggu', variant: 'outline' },
  approved: { label: 'Disetujui', variant: 'default' },
  rejected: { label: 'Ditolak', variant: 'destructive' },
  completed: { label: 'Selesai', variant: 'secondary' },
  failed: { label: 'Gagal', variant: 'destructive' },
  active: { label: 'Aktif', variant: 'secondary' },
};

export interface StatusBadgeProps {
  readonly status: SemanticStatus;
  readonly label?: string;
  readonly icon?: LucideIcon;
}

export function StatusBadge({ status, label, icon: Icon }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  return (
    <Badge variant={config.variant}>
      {Icon !== undefined && <Icon data-icon="inline-start" />}
      {label ?? config.label}
    </Badge>
  );
}
