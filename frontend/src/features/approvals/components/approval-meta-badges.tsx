import { Badge } from '@/components/ui/badge';
import type { ApprovalRiskLevel } from '@/features/approvals/types/schema';
import { RISK_BADGE_CONFIG } from '@/features/approvals/utils/approval-formatters';

export interface RiskLevelBadgeProps {
  readonly riskLevel: ApprovalRiskLevel;
}

export function RiskLevelBadge({ riskLevel }: RiskLevelBadgeProps) {
  const config = RISK_BADGE_CONFIG[riskLevel];
  return (
    <Badge variant="outline" className={config.className}>
      {config.label}
    </Badge>
  );
}

export interface ConfidenceMeterProps {
  readonly score: number;
  readonly compact?: boolean | undefined;
}

export function ConfidenceMeter({ score, compact = false }: ConfidenceMeterProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const barClassName =
    clamped >= 85
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : clamped >= 60
        ? 'bg-amber-700 dark:bg-amber-400'
        : 'bg-destructive';

  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <div
        role="progressbar"
        aria-label={`Tingkat keyakinan ${clamped} persen`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className={
          compact
            ? 'h-1.5 w-10 overflow-hidden rounded-full bg-muted'
            : 'h-1.5 w-16 overflow-hidden rounded-full bg-muted'
        }
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ease-in-out motion-reduce:transition-none ${barClassName}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {compact ? `${clamped}%` : `Keyakinan ${clamped}%`}
      </span>
    </div>
  );
}
