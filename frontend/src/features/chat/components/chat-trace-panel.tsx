import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  SquareIcon,
} from 'lucide-react';
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace';
import { useChatTraceExpansion } from '../hooks/useChatTraceExpansion';
import {
  isActiveRunStatus,
  isWaitingInputStatus,
  type AgentRunStatus,
  type ChatTraceStep,
  type RunReasoningStep,
} from '../types/schema';
import { formatLatencyMs } from '../utils/chat-formatters';
import { getToolStepLabel } from '../utils/chat-part-mapper';

export interface ChatTracePanelProps {
  readonly runStatus: AgentRunStatus | null;
  readonly runId?: string | null;
  readonly steps: readonly ChatTraceStep[];
  readonly reasoningSteps?: readonly RunReasoningStep[];
  readonly wasQueued?: boolean;
}

function getSummaryTitle(
  runStatus: AgentRunStatus | null,
  steps: readonly ChatTraceStep[],
): string {
  if (runStatus === 'failed') {
    return 'Eksekusi agen gagal';
  }
  if (runStatus === 'cancelled') {
    return 'Eksekusi dihentikan';
  }
  if (runStatus === 'waiting_input') {
    return 'Menunggu jawaban Anda';
  }
  const activeStep = [...steps].reverse().find((step) => step.status === 'running');
  if (activeStep !== undefined) {
    return getToolStepLabel(activeStep.toolName, 'running');
  }
  if (runStatus === 'queued') {
    return 'Menunggu antrean agen';
  }
  if (runStatus === 'running') {
    return 'Memproses permintaan';
  }
  const count = steps.length;
  return count === 1 ? '1 langkah selesai' : `${count} langkah selesai`;
}

function StepIcon({
  status,
  runCancelled,
}: {
  readonly status: ChatTraceStep['status'];
  readonly runCancelled: boolean;
}) {
  if (status === 'running') {
    if (runCancelled) {
      return <SquareIcon className="size-3 text-muted-foreground" aria-hidden="true" />;
    }
    return <Loader2Icon className="size-3.5 animate-spin text-primary motion-reduce:animate-none" />;
  }
  if (status === 'failed') {
    return <AlertCircleIcon className="size-3.5 text-destructive" />;
  }
  return <CheckCircle2Icon className="size-3.5 text-primary" />;
}

function formatSafeStepSummary(summary: Record<string, unknown> | null): string | null {
  if (summary === null) {
    return null;
  }
  if (typeof summary.message === 'string' && summary.message.trim() !== '') {
    return summary.message.trim();
  }
  if (typeof summary.count === 'number' && Number.isFinite(summary.count)) {
    return `${summary.count} data ditemukan`;
  }
  if (typeof summary.error === 'string' && summary.error.trim() !== '') {
    return summary.error.trim();
  }
  return null;
}

export function ChatCancelledDivider() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-full items-center gap-3 py-1 text-xs text-muted-foreground"
    >
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      <span className="shrink-0">Anda menghentikan respons ini</span>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
}

export function ChatTracePanel({
  runStatus,
  runId = null,
  steps,
  reasoningSteps = [],
  wasQueued = false,
}: ChatTracePanelProps) {
  const isRunning = isActiveRunStatus(runStatus);
  const isWaitingInput = isWaitingInputStatus(runStatus);
  const isCancelled = runStatus === 'cancelled';
  const { isOpen, setUserExpanded } = useChatTraceExpansion(isRunning, isCancelled, runId);

  if (
    !isRunning &&
    !isWaitingInput &&
    !isCancelled &&
    steps.length === 0 &&
    reasoningSteps.length === 0
  ) {
    return null;
  }

  const summaryTitle = getSummaryTitle(runStatus, steps);
  const lineStatus = isRunning
    ? 'running'
    : runStatus === 'failed'
      ? 'error'
      : undefined;

  return (
    <Trace className="w-full" aria-live="polite">
      <TraceCollapsible open={isOpen} onOpenChange={setUserExpanded}>
        <TraceCollapsibleTrigger className="min-h-11 py-1 md:min-h-7">
          <TraceLine status={lineStatus}>
            <TraceIcon>
              {isRunning ? (
                <Loader2Icon className="size-3.5 animate-spin text-primary motion-reduce:animate-none" />
              ) : isWaitingInput ? (
                <ClockIcon
                  className="size-3.5 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              ) : runStatus === 'failed' ? (
                <AlertCircleIcon className="size-3.5 text-destructive" />
              ) : isCancelled ? (
                <SquareIcon className="size-3 text-muted-foreground" aria-hidden="true" />
              ) : (
                <CheckCircle2Icon className="size-3.5 text-primary" />
              )}
            </TraceIcon>
            <TraceTitle
              className={
                isWaitingInput ? 'text-amber-700 dark:text-amber-300' : undefined
              }
            >
              {summaryTitle}
            </TraceTitle>
            {steps.length > 0 ? (
              <TraceDescription>({steps.length} alat)</TraceDescription>
            ) : null}
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <div className="flex flex-col gap-2 py-1">
            {steps.length === 0 && reasoningSteps.length === 0 ? (
              isCancelled ? (
                <TraceLine className="text-xs text-muted-foreground">
                  <TraceIcon>
                    <SquareIcon className="size-3 text-muted-foreground" aria-hidden="true" />
                  </TraceIcon>
                  <TraceTitle className="text-xs">
                    {wasQueued
                      ? 'Dihentikan saat menunggu antrean agen'
                      : 'Dihentikan saat menyiapkan konteks operasional'}
                  </TraceTitle>
                </TraceLine>
              ) : (
                <TraceLine status="pending">
                  <TraceTitle className="text-xs">
                    Menyiapkan konteks operasional...
                  </TraceTitle>
                </TraceLine>
              )
            ) : (
              <>
                {steps.map((step) => {
                  const durationLabel = formatLatencyMs(step.latencyMs);
                  const stepStatus =
                    step.status === 'running'
                      ? 'running'
                      : step.status === 'failed'
                        ? 'error'
                        : undefined;
                  return (
                    <div key={step.id} className="flex flex-col gap-0.5">
                      <TraceLine status={stepStatus} className="text-xs">
                        <TraceIcon>
                          <StepIcon status={step.status} runCancelled={isCancelled} />
                        </TraceIcon>
                        <TraceTitle>
                          {getToolStepLabel(step.toolName, step.status)}
                        </TraceTitle>
                        {durationLabel !== null ? (
                          <TraceDescription className="text-xs">
                            {durationLabel}
                          </TraceDescription>
                        ) : null}
                      </TraceLine>
                      {step.errorMessage !== null ? (
                        <p className="pl-6 text-xs text-destructive">{step.errorMessage}</p>
                      ) : (() => {
                        const summaryText = formatSafeStepSummary(step.resultSummary);
                        return summaryText !== null ? (
                          <p className="pl-6 text-[11px] text-muted-foreground">{summaryText}</p>
                        ) : null;
                      })()}
                    </div>
                  );
                })}
                {reasoningSteps.length > 0 ? (
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    {reasoningSteps.map((entry) => (
                      <div
                        key={`reasoning-${entry.step_number}`}
                        className="rounded-md border border-border/60 bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground"
                      >
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {entry.text}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
