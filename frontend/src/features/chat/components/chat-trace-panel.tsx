import { useState } from 'react';
import { AlertCircleIcon, CheckCircle2Icon, Loader2Icon } from 'lucide-react';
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
import {
  isActiveRunStatus,
  type AgentRunStatus,
  type ChatTraceStep,
} from '../types/schema';
import { formatLatencyMs } from '../utils/chat-formatters';
import { getToolStepLabel } from '../utils/chat-part-mapper';

export interface ChatTracePanelProps {
  readonly runStatus: AgentRunStatus | null;
  readonly steps: readonly ChatTraceStep[];
}

function getSummaryTitle(
  runStatus: AgentRunStatus | null,
  steps: readonly ChatTraceStep[],
): string {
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
  if (runStatus === 'failed') {
    return 'Eksekusi agen gagal';
  }
  if (runStatus === 'cancelled') {
    return 'Eksekusi dihentikan';
  }
  const count = steps.length;
  return count === 1 ? '1 langkah selesai' : `${count} langkah selesai`;
}

function StepIcon({ status }: { readonly status: ChatTraceStep['status'] }) {
  if (status === 'running') {
    return <Loader2Icon className="size-3.5 animate-spin text-primary motion-reduce:animate-none" />;
  }
  if (status === 'failed') {
    return <AlertCircleIcon className="size-3.5 text-destructive" />;
  }
  return <CheckCircle2Icon className="size-3.5 text-primary" />;
}

export function ChatTracePanel({ runStatus, steps }: ChatTracePanelProps) {
  const isRunning = isActiveRunStatus(runStatus);
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [prevRunning, setPrevRunning] = useState<boolean>(isRunning);

  if (prevRunning !== isRunning) {
    setPrevRunning(isRunning);
    setUserExpanded(null);
  }

  if (!isRunning && steps.length === 0) {
    return null;
  }

  const isOpen = userExpanded !== null ? userExpanded : isRunning;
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
              ) : runStatus === 'failed' ? (
                <AlertCircleIcon className="size-3.5 text-destructive" />
              ) : (
                <CheckCircle2Icon className="size-3.5 text-primary" />
              )}
            </TraceIcon>
            <TraceTitle>{summaryTitle}</TraceTitle>
            {steps.length > 0 ? (
              <TraceDescription>({steps.length} alat)</TraceDescription>
            ) : null}
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <div className="flex flex-col gap-2 py-1">
            {steps.length === 0 ? (
              <TraceLine status="pending">
                <TraceTitle className="text-xs">
                  Menyiapkan konteks operasional...
                </TraceTitle>
              </TraceLine>
            ) : (
              steps.map((step) => {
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
                        <StepIcon status={step.status} />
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
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
