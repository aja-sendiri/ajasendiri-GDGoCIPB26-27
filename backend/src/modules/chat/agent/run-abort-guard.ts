import type { AgentRunRepository } from './agent.dto.js';

export interface RunAbortGuardOptions {
  readonly runId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly agentRepo: AgentRunRepository;
  readonly timeoutMs: number;
  readonly cancelPollMs: number;
  readonly externalSignal?: AbortSignal | undefined;
  readonly onBeforeCancel?: (() => Promise<void>) | undefined;
}

export interface RunAbortGuard {
  readonly signal: AbortSignal;
  isCancelledByDb(): boolean;
  isTimedOut(): boolean;
  markCancelledByDb(): void;
  cancelIfRequested(stepsUsed: number): Promise<{ readonly status: 'cancelled'; readonly stepsUsed: number } | null>;
  skipIfExternalAbort(): Promise<{ readonly status: 'skipped'; readonly reason: 'aborted_externally' } | null>;
  cleanup(): void;
}

export function createRunAbortGuard(options: RunAbortGuardOptions): RunAbortGuard {
  const combinedController = new AbortController();
  let cancelledByDb = false;
  let timedOut = false;

  const onExternalAbort = (): void => {
    combinedController.abort(options.externalSignal?.reason);
  };

  if (options.externalSignal !== undefined) {
    if (options.externalSignal.aborted) {
      combinedController.abort(options.externalSignal.reason);
    } else {
      options.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    combinedController.abort(new Error('Agent run timed out.'));
  }, options.timeoutMs);

  let cancelPollBusy = false;
  const cancelPollTimer = setInterval(() => {
    if (cancelPollBusy || combinedController.signal.aborted) {
      return;
    }
    cancelPollBusy = true;
    void options.agentRepo
      .isRunCancelled(options.runId, options.userId, options.workspaceId)
      .then((cancelled) => {
        if (cancelled && !combinedController.signal.aborted) {
          cancelledByDb = true;
          combinedController.abort(new Error('Agent run cancelled by user.'));
        }
      })
      .catch(() => {
        void 0;
      })
      .finally(() => {
        cancelPollBusy = false;
      });
  }, options.cancelPollMs);

  return {
    signal: combinedController.signal,
    isCancelledByDb: () => cancelledByDb,
    isTimedOut: () => timedOut,
    markCancelledByDb(): void {
      cancelledByDb = true;
      combinedController.abort(new Error('Agent run cancelled by user.'));
    },
    async cancelIfRequested(stepsUsed: number) {
      if (
        !cancelledByDb &&
        !(await options.agentRepo.isRunCancelled(
          options.runId,
          options.userId,
          options.workspaceId,
        ))
      ) {
        return null;
      }
      if (options.onBeforeCancel !== undefined) {
        await options.onBeforeCancel();
      }
      const marked = await options.agentRepo.markCancelled(
        options.runId,
        options.userId,
        options.workspaceId,
        stepsUsed,
      );
      if (marked) {
        await options.agentRepo.appendEvent(
          options.runId,
          options.userId,
          options.workspaceId,
          'run_cancelled',
          { steps_used: stepsUsed },
        );
      }
      return { status: 'cancelled', stepsUsed };
    },
    async skipIfExternalAbort() {
      if (options.externalSignal?.aborted !== true || cancelledByDb || timedOut) {
        return null;
      }
      try {
        await options.agentRepo.resetRunToQueued(
          options.runId,
          options.userId,
          options.workspaceId,
        );
      } catch {
        void 0;
      }
      return { status: 'skipped', reason: 'aborted_externally' };
    },
    cleanup(): void {
      clearTimeout(timeoutTimer);
      clearInterval(cancelPollTimer);
      if (options.externalSignal !== undefined) {
        options.externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}
