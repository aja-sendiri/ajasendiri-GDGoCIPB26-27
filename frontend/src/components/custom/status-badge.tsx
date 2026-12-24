import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export type SemanticStatus =
  | 'pending'
  | 'approved'
  | 'executing'
  | 'rejected'
  | 'completed'
  | 'failed'
  | 'active';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'warning' | 'outline';

interface StatusConfig {
  readonly label: string;
  readonly variant: BadgeVariant;
}

const STATUS_CONFIG: Record<SemanticStatus, StatusConfig> = {
  pending: { label: 'Menunggu', variant: 'warning' },
  approved: { label: 'Disetujui', variant: 'default' },
  executing: { label: 'Dieksekusi', variant: 'secondary' },
  rejected: { label: 'Ditolak', variant: 'destructive' },
  completed: { label: 'Selesai', variant: 'secondary' },
  failed: { label: 'Gagal', variant: 'destructive' },
  active: { label: 'Aktif', variant: 'secondary' },
};

export interface StatusBadgeProps {
  readonly status: SemanticStatus;
  readonly label?: string;
  readonly icon?: LucideIcon;
  readonly iconClassName?: string;
}

export function StatusBadge({ status, label, icon: Icon, iconClassName }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  return (
    <Badge variant={config.variant}>
      {Icon !== undefined && <Icon data-icon="inline-start" className={iconClassName} />}
      {label ?? config.label}
    </Badge>
  );
}
