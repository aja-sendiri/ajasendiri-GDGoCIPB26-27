import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChatAskUserCard } from '@/features/chat/components/chat-ask-user-card';
import { ChatThread } from '@/features/chat/components/chat-thread';
import { ChatThreadMobile } from '@/features/chat/components/chat-thread-mobile';
import { ChatTracePanel } from '@/features/chat/components/chat-trace-panel';
import {
  clampAskUserActiveIndex,
  isEditableElement,
  isInsideOverlayContainer,
  isInteractiveControl,
  resolveAskUserShortcutAction,
  runGuardedAskUserSubmit,
} from '@/features/chat/components/chat-ask-user-shortcuts';
import { applyRunEventToTraceSteps } from '@/features/chat/hooks/chat-state';
import {
  SKIP_ASK_USER_MESSAGE,
  buildAskUserStateKey,
  executeDismissAskUser,
  executeSkipAskUser,
  isAskUserDismissed,
} from '@/features/chat/hooks/useChatAskUser';
import {
  isActiveRunStatus,
  isWaitingInputStatus,
} from '@/features/chat/types/schema';

describe('ChatAskUserCard compact numbered list rendering', () => {
  test('renders vertical numbered rows with collapsed free-text row and neutral border', () => {
    const html = renderToStaticMarkup(
      createElement(ChatAskUserCard, {
        askUser: {
          question: 'Pilih pemasok utama?',
          context: 'Dua pemasok aktif tersedia.',
          options: [
            { label: 'Koperasi Tani', description: 'Stok stabil' },
            { label: 'CV Sari Jaya', description: 'Harga lebih hemat' },
            { label: 'UD Kopi Nusantara', description: null },
          ],
          allow_free_text: true,
        },
        onAnswer: async () => undefined,
      }),
    );

    expect(html).toContain('Pilih pemasok utama?');
    expect(html).toContain('Dua pemasok aktif tersedia.');
    expect(html).toContain('border-border');
    expect(html).not.toContain('border-primary/25');
    expect(html).not.toContain('flex-wrap');
    expect(html).toContain('flex-col gap-0.5');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('>1<');
    expect(html).toContain('>2<');
    expect(html).toContain('>3<');
    expect(html).toContain('>4<');
    expect(html).toContain('Tulis jawaban sendiri...');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('lucide-circle-help');
    expect(html).toContain('min-h-11');
  });

  test('opens inline input immediately when options are empty and allow_free_text is true', () => {
    const html = renderToStaticMarkup(
      createElement(ChatAskUserCard, {
        askUser: {
          question: 'Tuliskan catatan tambahan?',
          options: [],
          allow_free_text: true,
        },
        onAnswer: async () => undefined,
      }),
    );

    expect(html).toContain('<input');
    expect(html).toContain('Tulis jawaban Anda...');
    expect(html).toContain('aria-label="Kirim jawaban"');
    expect(html).not.toContain('aria-label="Batal menulis jawaban"');
  });

  test('hides free-text row completely when allow_free_text is false', () => {
    const html = renderToStaticMarkup(
      createElement(ChatAskUserCard, {
        askUser: {
          question: 'Pilih mode pengiriman?',
          options: [{ label: 'Reguler' }, { label: 'Instan' }],
          allow_free_text: false,
        },
        onAnswer: async () => undefined,
      }),
    );

    expect(html).toContain('>1<');
    expect(html).toContain('>2<');
    expect(html).not.toContain('>3<');
    expect(html).not.toContain('Tulis jawaban sendiri...');
    expect(html).not.toContain('<input');
  });
});

function makeTarget(props: Record<string, unknown>): EventTarget {
  return Object.assign(new EventTarget(), props);
}

describe('ChatAskUserCard keyboard shortcuts and input isolation', () => {
  test('detects editable controls including contenteditable and textbox descendants', () => {
    expect(isEditableElement(makeTarget({ tagName: 'INPUT' }))).toBe(true);
    expect(isEditableElement(makeTarget({ tagName: 'textarea' }))).toBe(true);
    expect(isEditableElement(makeTarget({ tagName: 'SELECT' }))).toBe(true);
    expect(isEditableElement(makeTarget({ tagName: 'DIV', isContentEditable: true }))).toBe(true);
    expect(
      isEditableElement(
        makeTarget({
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'role' ? 'combobox' : null),
        }),
      ),
    ).toBe(true);
    expect(
      isEditableElement(
        makeTarget({
          tagName: 'SPAN',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('combobox'),
        }),
      ),
    ).toBe(true);
    expect(
      isEditableElement(
        makeTarget({
          tagName: 'SPAN',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('contenteditable'),
        }),
      ),
    ).toBe(true);
    expect(
      isEditableElement(
        makeTarget({
          tagName: 'DIV',
          isContentEditable: false,
          getAttribute: () => null,
          closest: () => null,
        }),
      ),
    ).toBe(false);
    expect(isEditableElement(null)).toBe(false);
  });

  test('detects interactive buttons and links to avoid double Enter activation', () => {
    expect(isInteractiveControl(makeTarget({ tagName: 'BUTTON' }))).toBe(true);
    expect(isInteractiveControl(makeTarget({ tagName: 'A' }))).toBe(true);
    expect(
      isInteractiveControl(
        makeTarget({
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'role' ? 'menuitem' : null),
        }),
      ),
    ).toBe(true);
    expect(isInteractiveControl(makeTarget({ tagName: 'BODY' }))).toBe(false);
    expect(
      isInteractiveControl(
        makeTarget({
          tagName: 'SPAN',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="option"]'),
        }),
      ),
    ).toBe(true);
    expect(
      isInteractiveControl(
        makeTarget({
          tagName: 'SPAN',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="listbox"]'),
        }),
      ),
    ).toBe(true);
    expect(
      isInteractiveControl(
        makeTarget({
          tagName: 'SPAN',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="menu"]'),
        }),
      ),
    ).toBe(true);
    expect(
      isInsideOverlayContainer(
        makeTarget({
          tagName: 'DIV',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="dialog"]'),
        }),
      ),
    ).toBe(true);
    expect(
      isInsideOverlayContainer(
        makeTarget({
          tagName: 'DIV',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="listbox"]'),
        }),
      ),
    ).toBe(true);
    expect(
      isInsideOverlayContainer(
        makeTarget({
          tagName: 'DIV',
          getAttribute: () => null,
          closest: (selector: string) => selector.includes('[role="menu"]'),
        }),
      ),
    ).toBe(true);
  });

  test('maps digits, arrows, Enter, and Escape accurately while ignoring hijacked contexts', () => {
    const base = {
      optionCount: 3,
      allowFreeText: true,
      isFreeTextOpen: false,
      isBusy: false,
      activeIndex: 0,
      isEditableTarget: false,
      isInteractiveTarget: false,
      hasModifier: false,
    };

    expect(resolveAskUserShortcutAction({ ...base, key: '1' })).toEqual({
      type: 'submit_option',
      index: 0,
    });
    expect(resolveAskUserShortcutAction({ ...base, key: '3' })).toEqual({
      type: 'submit_option',
      index: 2,
    });
    expect(resolveAskUserShortcutAction({ ...base, key: '4' })).toEqual({
      type: 'open_free_text',
    });
    expect(
      resolveAskUserShortcutAction({ ...base, allowFreeText: false, key: '4' }),
    ).toEqual({ type: 'ignore' });
    expect(resolveAskUserShortcutAction({ ...base, key: '5' })).toEqual({
      type: 'ignore',
    });

    expect(resolveAskUserShortcutAction({ ...base, key: 'ArrowDown' })).toEqual({
      type: 'move_highlight',
      nextIndex: 1,
    });
    expect(
      resolveAskUserShortcutAction({ ...base, activeIndex: 3, key: 'ArrowDown' }),
    ).toEqual({ type: 'move_highlight', nextIndex: 0 });
    expect(
      resolveAskUserShortcutAction({ ...base, activeIndex: 0, key: 'ArrowUp' }),
    ).toEqual({ type: 'move_highlight', nextIndex: 3 });

    expect(resolveAskUserShortcutAction({ ...base, key: 'Enter' })).toEqual({
      type: 'activate_highlight',
    });
    expect(
      resolveAskUserShortcutAction({ ...base, isInteractiveTarget: true, key: 'Enter' }),
    ).toEqual({ type: 'ignore' });

    expect(
      resolveAskUserShortcutAction({ ...base, isEditableTarget: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isEditableTarget: true, key: 'ArrowDown' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isEditableTarget: true, key: 'Enter' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, hasModifier: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isBusy: true, key: '1' }),
    ).toEqual({ type: 'ignore' });

    expect(
      resolveAskUserShortcutAction({ ...base, isFreeTextOpen: true, key: 'Escape' }),
    ).toEqual({ type: 'close_free_text' });
    expect(
      resolveAskUserShortcutAction({
        ...base,
        optionCount: 0,
        isFreeTextOpen: true,
        key: 'Escape',
      }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isFreeTextOpen: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isFreeTextOpen: false, key: 'Escape' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isInOverlayTarget: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isInOverlayTarget: true, key: 'ArrowDown' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isInOverlayTarget: true, key: 'Enter' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, isComposing: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, key: 'Process' }),
    ).toEqual({ type: 'ignore' });
    expect(
      resolveAskUserShortcutAction({ ...base, defaultPrevented: true, key: '1' }),
    ).toEqual({ type: 'ignore' });
    expect(clampAskUserActiveIndex(9, 3)).toBe(2);
    expect(clampAskUserActiveIndex(-2, 3)).toBe(0);
    expect(clampAskUserActiveIndex(1, 0)).toBe(0);
  });

  test('blocks rapid double submission via synchronous ref guard', async () => {
    const submittingRef = { current: false };
    let callCount = 0;
    let release!: () => void;

    const first = runGuardedAskUserSubmit(submittingRef, false, async () => {
      callCount += 1;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    const second = runGuardedAskUserSubmit(submittingRef, false, async () => {
      callCount += 1;
    });

    expect(callCount).toBe(1);
    expect(await second).toBe(false);
    release();
    expect(await first).toBe(true);
    expect(submittingRef.current).toBe(false);
  });

  test('disables keyboard shortcuts when card is collapsed and renders collapse/dismiss/skip controls', () => {
    const base = {
      optionCount: 3,
      allowFreeText: true,
      isFreeTextOpen: false,
      isCollapsed: true,
      isBusy: false,
      activeIndex: 0,
      isEditableTarget: false,
      isInteractiveTarget: false,
      hasModifier: false,
    };
    expect(resolveAskUserShortcutAction({ ...base, key: '1' })).toEqual({ type: 'ignore' });
    expect(resolveAskUserShortcutAction({ ...base, key: 'ArrowDown' })).toEqual({
      type: 'ignore',
    });
    expect(resolveAskUserShortcutAction({ ...base, key: 'Enter' })).toEqual({
      type: 'ignore',
    });

    const html = renderToStaticMarkup(
      createElement(ChatAskUserCard, {
        askUser: {
          question: 'Pilih pemasok?',
          options: [{ label: 'Koperasi Tani' }],
          allow_free_text: true,
        },
        onAnswer: async () => undefined,
        onDismiss: () => undefined,
        onSkip: async () => undefined,
      }),
    );
    expect(html).toContain('aria-label="Sembunyikan opsi pertanyaan"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="Tutup pertanyaan"');
    expect(html).toContain('grid-rows-[1fr] opacity-100');
    expect(html).toContain('motion-reduce:transition-none');
    expect(html).toContain('Lewati');
    expect(SKIP_ASK_USER_MESSAGE).toContain('Lewati pertanyaan');
  });

  test('handles waiting_input status across schema helpers, chat-state reducer, and ChatTracePanel', () => {
    expect(isActiveRunStatus('waiting_input')).toBe(false);
    expect(isWaitingInputStatus('waiting_input')).toBe(true);
    expect(isWaitingInputStatus('completed')).toBe(false);

    const reduced = applyRunEventToTraceSteps([], {
      seq: 7,
      event_type: 'run_waiting_input',
      payload: {
        ask_user: {
          question: 'Konfirmasi pemasok?',
          options: [{ label: 'Ya' }],
          allow_free_text: true,
        },
      },
      created_at: '2026-12-25T05:45:00.000Z',
    });
    expect(reduced.statusOverride).toBe('waiting_input');
    expect(reduced.askUserRequested?.question).toBe('Konfirmasi pemasok?');

    const keyA = buildAskUserStateKey('c1', 'r1', reduced.askUserRequested!);
    const keyB = buildAskUserStateKey('c1', 'r2', reduced.askUserRequested!);
    expect(keyA).not.toBe(keyB);
    const sameLiveAndFallbackKey = buildAskUserStateKey('c1', 'r1', {
      question: 'Konfirmasi pemasok?',
      options: [{ label: ' Ya ' }],
      allow_free_text: true,
    });
    expect(sameLiveAndFallbackKey).toBe(keyA);

    const traceHtml = renderToStaticMarkup(
      createElement(ChatTracePanel, {
        runStatus: 'waiting_input',
        runId: 'r1',
        steps: [
          {
            id: 'tc-1',
            toolCallId: 'tc-1',
            toolName: 'read_products',
            stepNumber: 1,
            status: 'completed',
            latencyMs: 120,
            errorMessage: null,
            resultSummary: { count: 2 },
          },
        ],
      }),
    );
    expect(traceHtml).toContain('Menunggu jawaban Anda');
    expect(traceHtml).not.toContain('langkah selesai');
    expect(traceHtml).toContain('text-amber-');
  });

  test('executeDismissAskUser cancels waiting_input run, keeps key dismissed, and rolls back on failure', async () => {
    const dismissed = new Set<string>();
    const events: string[] = [];
    const cancelledCalls: Array<{ runId: string; workspaceId: string | null | undefined }> = [];

    await executeDismissAskUser({
      targetKey: 'c1:r1:q:a|b',
      runStatus: 'waiting_input',
      activeRunId: 'r1',
      activeWorkspaceId: 'ws-1',
      addDismissedKey: (k) => {
        dismissed.add(k);
        events.push('add');
      },
      removeDismissedKey: (k) => {
        dismissed.delete(k);
        events.push('remove');
      },
      onClearLiveAskUser: () => {
        events.push('clear_live');
      },
      onRunStatusOverride: (s) => {
        events.push(`status:${s}`);
      },
      cancelRunFn: async (params) => {
        cancelledCalls.push(params);
        return {
          id: 'r1',
          conversation_id: 'c1',
          trigger_message_id: null,
          assistant_message_id: null,
          status: 'cancelled',
          mode: 'manual',
          steps_used: 1,
          input_tokens: 0,
          output_tokens: 0,
          error_message: null,
          started_at: null,
          completed_at: null,
          cancelled_at: '2026-12-25T05:50:00.000Z',
          created_at: '2026-12-25T05:45:00.000Z',
          updated_at: '2026-12-25T05:50:00.000Z',
        };
      },
    });
    expect(cancelledCalls).toEqual([{ runId: 'r1', workspaceId: 'ws-1' }]);
    expect(dismissed.has('c1:r1:q:a|b')).toBe(true);
    expect(events).toEqual(['add', 'clear_live', 'status:cancelled']);

    const failDismissed = new Set<string>();
    const failEvents: string[] = [];
    await expect(
      executeDismissAskUser({
        targetKey: 'c1:r2:q:a',
        runStatus: 'waiting_input',
        activeRunId: 'r2',
        activeWorkspaceId: 'ws-1',
        addDismissedKey: (k) => {
          failDismissed.add(k);
          failEvents.push('add');
        },
        removeDismissedKey: (k) => {
          failDismissed.delete(k);
          failEvents.push('remove');
        },
        onClearLiveAskUser: () => {
          failEvents.push('clear_live');
        },
        onRunStatusOverride: (s) => {
          failEvents.push(`status:${s}`);
        },
        cancelRunFn: async () => {
          throw new Error('Server sibuk');
        },
      }),
    ).rejects.toThrow('Server sibuk');
    expect(failDismissed.has('c1:r2:q:a')).toBe(false);
    expect(failEvents).toEqual(['add', 'remove']);
  });

  test('ChatThread and ChatThreadMobile render Menunggu jawaban Anda even with 0 steps and 0 reasoning', () => {
    const props = {
      workspaceId: 'ws-1',
      messages: [
        {
          id: 'u1',
          conversation_id: 'c1',
          role: 'user' as const,
          content: 'Bantu cek stok',
          parts: [],
          created_at: '2026-12-25T05:45:00.000Z',
        },
      ],
      loading: false,
      error: null,
      onRetry: () => undefined,
      onRetryStream: () => undefined,
      runStatus: 'waiting_input' as const,
      runId: 'r-wait',
      traceSteps: [],
      reasoningSteps: [],
      latestDrafts: [],
      streamError: null,
      onDraftDecision: () => undefined,
    };

    const desktopHtml = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(ChatThread, props)),
    );
    expect(desktopHtml).toContain('Menunggu jawaban Anda');
    expect(desktopHtml).not.toContain('langkah selesai');

    const mobileHtml = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(ChatThreadMobile, props)),
    );
    expect(mobileHtml).toContain('Menunggu jawaban Anda');
    expect(mobileHtml).not.toContain('langkah selesai');
  });

  test('executeSkipAskUser dismisses optimistically by key and messageId across runId change and rolls back on error', async () => {
    const dismissedKeys = new Set<string>();
    const dismissedMsgIds = new Set<string>();
    let liveCleared = false;
    let activeRunId = 'run-wait';

    await executeSkipAskUser({
      targetKey: 'conv-1:run-wait:pilih?:a|b',
      targetMessageId: 'msg-ask-1',
      addDismissedKey: (k) => { dismissedKeys.add(k); },
      removeDismissedKey: (k) => { dismissedKeys.delete(k); },
      addDismissedMessageId: (id) => { dismissedMsgIds.add(id); },
      removeDismissedMessageId: (id) => { dismissedMsgIds.delete(id); },
      onClearLiveAskUser: () => { liveCleared = true; },
      onSendAnswer: async () => {
        activeRunId = 'run-skip';
      },
    });

    expect(liveCleared).toBe(true);
    expect(activeRunId).toBe('run-skip');
    expect(
      isAskUserDismissed(
        dismissedKeys,
        dismissedMsgIds,
        'conv-1:run-skip:pilih?:a|b',
        'msg-ask-1',
      ),
    ).toBe(true);

    const failKeys = new Set<string>();
    const failMsgIds = new Set<string>();
    await expect(
      executeSkipAskUser({
        targetKey: 'conv-1:run-wait:pilih?:a',
        targetMessageId: 'msg-ask-2',
        addDismissedKey: (k) => { failKeys.add(k); },
        removeDismissedKey: (k) => { failKeys.delete(k); },
        addDismissedMessageId: (id) => { failMsgIds.add(id); },
        removeDismissedMessageId: (id) => { failMsgIds.delete(id); },
        onClearLiveAskUser: () => undefined,
        onSendAnswer: async () => {
          throw new Error('Gagal mengirim skip');
        },
      }),
    ).rejects.toThrow('Gagal mengirim skip');
    expect(failKeys.size).toBe(0);
    expect(failMsgIds.size).toBe(0);
  });

  test('ChatThread and ChatThreadMobile render Eksekusi dihentikan when cancelled with 0 steps on assistant message', () => {
    const props = {
      workspaceId: 'ws-1',
      messages: [
        {
          id: 'a1',
          conversation_id: 'c1',
          role: 'assistant' as const,
          content: 'Pilih salah satu opsi?',
          parts: [],
          created_at: '2026-12-25T05:50:00.000Z',
        },
      ],
      loading: false,
      error: null,
      onRetry: () => undefined,
      onRetryStream: () => undefined,
      runStatus: 'cancelled' as const,
      runId: 'r-cancel',
      traceSteps: [],
      reasoningSteps: [],
      latestDrafts: [],
      streamError: null,
      onDraftDecision: () => undefined,
    };

    const desktopHtml = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(ChatThread, props)),
    );
    expect(desktopHtml).toContain('Eksekusi dihentikan');
    expect(desktopHtml).toContain('Anda menghentikan respons ini');

    const mobileHtml = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(ChatThreadMobile, props)),
    );
    expect(mobileHtml).toContain('Eksekusi dihentikan');
    expect(mobileHtml).toContain('Anda menghentikan respons ini');
  });
});
