import { Badge } from '@/components/ui/badge';
import type { ApprovalRiskLevel } from '../types/schema';
import { RISK_BADGE_CONFIG } from '../utils/approval-formatters';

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
}

export function ConfidenceMeter({ score }: ConfidenceMeterProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const barClassName =
    clamped >= 85
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : clamped >= 60
        ? 'bg-amber-700 dark:bg-amber-400'
        : 'bg-destructive';

  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={`Tingkat keyakinan ${clamped} persen`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full rounded-full transition-all ${barClassName}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        Keyakinan {clamped}%
      </span>
    </div>
  );
}
