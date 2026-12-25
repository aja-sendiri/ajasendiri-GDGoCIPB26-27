import { describe, expect, test } from 'bun:test';
import {
  AGENT_RUN_STATUSES,
  agentRunResourceSchema,
  agentRunStatusSchema,
  chatMessageResourceSchema,
  conversationDetailResourceSchema,
  conversationResourceSchema,
  conversationsListResourceSchema,
  enqueueMessageResourceSchema,
  extractDraftIdFromSummary,
  isActiveRunStatus,
  isAgentRunResource,
  isConversationDetailResource,
  isConversationResource,
  isConversationsListResource,
  isEnqueueMessageResource,
  isRunDetailResource,
  runDetailResourceSchema,
  runEventSsePayloadSchema,
  sseDonePayloadSchema,
  sseReconnectPayloadSchema,
  toolCallResourceSchema,
  type ChatTraceStep,
  type RunEventSsePayload,
  type ToolCallResource,
} from '@/features/chat/types/schema';
import { parseSseChunk } from '@/features/chat/api/streamRunEvents';
import {
  applyRunEventToTraceSteps,
  appendOptimisticUserMessage,
  filterConversationsByQuery,
  upsertConversation,
} from '@/features/chat/hooks/chat-state';
import {
  extractDraftSummaries,
  formatActionTypeLabel,
  getToolStepLabel,
  mapToolCallToTraceStep,
} from '@/features/chat/utils/chat-part-mapper';

const SAMPLE_CONV_ID = '11111111-1111-4111-8111-111111111111';
const SAMPLE_MSG_ID = '22222222-2222-4222-8222-222222222222';
const SAMPLE_RUN_ID = '33333333-3333-4333-8333-333333333333';
const SAMPLE_DRAFT_ID = '44444444-4444-4444-8444-444444444444';
const SAMPLE_TIME = '2026-12-23T10:00:00.000Z';

const sampleConversation = {
  id: SAMPLE_CONV_ID,
  title: 'Cek stok kopi',
  status: 'active' as const,
  created_at: SAMPLE_TIME,
  updated_at: SAMPLE_TIME,
};

const sampleMessage = {
  id: SAMPLE_MSG_ID,
  conversation_id: SAMPLE_CONV_ID,
  role: 'user' as const,
  content: 'Halo Artha',
  parts: [{ type: 'text', text: 'Halo Artha' }],
  created_at: SAMPLE_TIME,
};

const sampleRun = {
  id: SAMPLE_RUN_ID,
  conversation_id: SAMPLE_CONV_ID,
  trigger_message_id: SAMPLE_MSG_ID,
  assistant_message_id: null,
  status: 'running' as const,
  steps_used: 1,
  input_tokens: 120,
  output_tokens: 45,
  error_message: null,
  started_at: SAMPLE_TIME,
  completed_at: null,
  cancelled_at: null,
  created_at: SAMPLE_TIME,
  updated_at: SAMPLE_TIME,
};

const sampleToolCall: ToolCallResource = {
  id: 'tc-row-1',
  tool_call_id: 'call-1',
  tool_name: 'read_products',
  step_number: 1,
  status: 'completed',
  result_summary: { count: 12 },
  error_message: null,
  latency_ms: 340,
  created_at: SAMPLE_TIME,
};

describe('chat Zod schemas and type guards', () => {
  test('validates all agent run statuses and active status helper', () => {
    expect(AGENT_RUN_STATUSES).toEqual([
      'queued',
      'running',
      'waiting_input',
      'completed',
      'failed',
      'cancelled',
    ]);
    for (const status of AGENT_RUN_STATUSES) {
      expect(agentRunStatusSchema.safeParse(status).success).toBe(true);
    }
    expect(agentRunStatusSchema.safeParse('unknown').success).toBe(false);

    expect(isActiveRunStatus('queued')).toBe(true);
    expect(isActiveRunStatus('running')).toBe(true);
    expect(isActiveRunStatus('waiting_input')).toBe(false);
    expect(isActiveRunStatus('completed')).toBe(false);
    expect(isActiveRunStatus('failed')).toBe(false);
    expect(isActiveRunStatus('cancelled')).toBe(false);
    expect(isActiveRunStatus(null)).toBe(false);
    expect(isActiveRunStatus(undefined)).toBe(false);
  });

  test('validates conversation, list, message, run, tool call, detail, and enqueue schemas', () => {
    expect(conversationResourceSchema.safeParse(sampleConversation).success).toBe(true);
    expect(isConversationResource(sampleConversation)).toBe(true);
    expect(isConversationResource({ ...sampleConversation, id: '' })).toBe(false);
    expect(isConversationResource({ ...sampleConversation, status: 'deleted' })).toBe(false);

    const listPayload = { items: [sampleConversation] };
    expect(conversationsListResourceSchema.safeParse(listPayload).success).toBe(true);
    expect(isConversationsListResource(listPayload)).toBe(true);
    expect(isConversationsListResource({ items: 'bad' })).toBe(false);

    expect(chatMessageResourceSchema.safeParse(sampleMessage).success).toBe(true);
    expect(
      chatMessageResourceSchema.safeParse({ ...sampleMessage, role: 'moderator' }).success,
    ).toBe(false);

    expect(agentRunResourceSchema.safeParse(sampleRun).success).toBe(true);
    expect(isAgentRunResource(sampleRun)).toBe(true);
    expect(isAgentRunResource({ ...sampleRun, steps_used: -1 })).toBe(false);
    expect(isAgentRunResource({ ...sampleRun, input_tokens: 1.5 })).toBe(false);

    expect(toolCallResourceSchema.safeParse(sampleToolCall).success).toBe(true);
    expect(
      toolCallResourceSchema.safeParse({ ...sampleToolCall, status: 'running' }).success,
    ).toBe(false);

    const detailPayload = {
      conversation: sampleConversation,
      messages: [sampleMessage],
      latest_run: sampleRun,
    };
    expect(conversationDetailResourceSchema.safeParse(detailPayload).success).toBe(true);
    expect(isConversationDetailResource(detailPayload)).toBe(true);
    expect(
      isConversationDetailResource({ ...detailPayload, latest_run: null }),
    ).toBe(true);

    const runDetailPayload = { run: sampleRun, tool_calls: [sampleToolCall] };
    expect(runDetailResourceSchema.safeParse(runDetailPayload).success).toBe(true);
    expect(isRunDetailResource(runDetailPayload)).toBe(true);
    expect(isRunDetailResource({ run: sampleRun })).toBe(false);

    const enqueuePayload = {
      conversation_id: SAMPLE_CONV_ID,
      message_id: SAMPLE_MSG_ID,
      run_id: SAMPLE_RUN_ID,
      status: 'queued' as const,
    };
    expect(enqueueMessageResourceSchema.safeParse(enqueuePayload).success).toBe(true);
    expect(isEnqueueMessageResource(enqueuePayload)).toBe(true);
    expect(isEnqueueMessageResource({ ...enqueuePayload, run_id: '' })).toBe(false);
  });

  test('validates SSE event, reconnect, and done payload schemas', () => {
    expect(
      runEventSsePayloadSchema.safeParse({
        seq: 0,
        event_type: 'run_started',
        payload: {},
        created_at: SAMPLE_TIME,
      }).success,
    ).toBe(true);
    expect(
      runEventSsePayloadSchema.safeParse({
        seq: -1,
        event_type: 'run_started',
        payload: {},
        created_at: SAMPLE_TIME,
      }).success,
    ).toBe(false);
    expect(sseReconnectPayloadSchema.safeParse({ last_seq: 5 }).success).toBe(true);
    expect(sseReconnectPayloadSchema.safeParse({ last_seq: '5' }).success).toBe(false);
    expect(
      sseDonePayloadSchema.safeParse({ status: 'completed', last_seq: 10 }).success,
    ).toBe(true);
    expect(
      sseDonePayloadSchema.safeParse({ status: 'invalid', last_seq: 10 }).success,
    ).toBe(false);
  });

  test('extractDraftIdFromSummary accepts valid UUIDs and rejects invalid values', () => {
    expect(extractDraftIdFromSummary({ draft_id: SAMPLE_DRAFT_ID })).toBe(SAMPLE_DRAFT_ID);
    expect(extractDraftIdFromSummary({ draft_id: `  ${SAMPLE_DRAFT_ID}  ` })).toBe(
      SAMPLE_DRAFT_ID,
    );
    expect(extractDraftIdFromSummary({ draft_id: 'not-a-uuid' })).toBeNull();
    expect(extractDraftIdFromSummary({ draft_id: 12345 })).toBeNull();
    expect(extractDraftIdFromSummary({})).toBeNull();
    expect(extractDraftIdFromSummary(null)).toBeNull();
    expect(extractDraftIdFromSummary(undefined)).toBeNull();
  });
});

describe('SSE chunk parsing', () => {
  test('parses split chunks, keep-alive comments, reconnect, and done events', () => {
    const chunk1 = ': keep-alive\r\n\r\nid: 1\r\nevent: message\r\ndata: {"seq":1,"event_type":"run_';
    const firstPass = parseSseChunk(chunk1);
    expect(firstPass.blocks).toEqual([]);
    expect(firstPass.remainder).toContain('id: 1');

    const chunk2 =
      `${firstPass.remainder}started","payload":{},"created_at":"${SAMPLE_TIME}"}\r\n\r\n` +
      'event: reconnect\ndata: {"last_seq":1}\n\n' +
      'event: done\ndata: {"status":"completed","last_seq":2}\n\n';
    const secondPass = parseSseChunk(chunk2);
    expect(secondPass.remainder).toBe('');
    expect(secondPass.blocks).toHaveLength(3);
    expect(secondPass.blocks[0]).toEqual({
      id: '1',
      event: 'message',
      data: `{"seq":1,"event_type":"run_started","payload":{},"created_at":"${SAMPLE_TIME}"}`,
    });
    expect(secondPass.blocks[1]).toEqual({
      id: null,
      event: 'reconnect',
      data: '{"last_seq":1}',
    });
    expect(secondPass.blocks[2]).toEqual({
      id: null,
      event: 'done',
      data: '{"status":"completed","last_seq":2}',
    });
  });

  test('ignores empty blocks, comments-only blocks, and joins multi-line data', () => {
    const raw =
      '\n\n: heartbeat\n\nevent: note\n\ndata: line-1\ndata: line-2\n\n';
    const result = parseSseChunk(raw);
    expect(result.remainder).toBe('');
    expect(result.blocks).toEqual([
      {
        id: null,
        event: 'message',
        data: 'line-1\nline-2',
      },
    ]);
  });
});

describe('tool mapping, labels, and run event reducer', () => {
  test('returns Indonesian labels for known tools and safe fallbacks for unknown tools', () => {
    expect(getToolStepLabel('read_products', 'running')).toBe(
      'Memeriksa daftar produk & stok',
    );
    expect(getToolStepLabel('read_products', 'completed')).toBe('Daftar produk diperiksa');
    expect(getToolStepLabel('read_products', 'failed')).toBe(
      'Gagal memeriksa daftar produk',
    );
    expect(getToolStepLabel('read_contacts', 'running')).toBe(
      'Memeriksa data kontak pemasok & pelanggan',
    );
    expect(getToolStepLabel('read_approvals_history', 'completed')).toBe(
      'Riwayat persetujuan diperiksa',
    );
    expect(getToolStepLabel('create_action_draft', 'completed')).toBe('Draf aksi dibuat');
    expect(getToolStepLabel('custom_tool', 'running')).toBe('Menjalankan custom_tool');
    expect(getToolStepLabel('custom_tool', 'failed')).toBe('Gagal menjalankan custom_tool');
    expect(getToolStepLabel('custom_tool', 'completed')).toBe('custom_tool selesai');
  });

  test('maps tool calls to trace steps and extracts deduplicated draft summaries', () => {
    expect(mapToolCallToTraceStep({ ...sampleToolCall, status: 'pending' }).status).toBe(
      'running',
    );
    expect(mapToolCallToTraceStep(sampleToolCall)).toEqual({
      id: 'tc-row-1',
      toolCallId: 'call-1',
      toolName: 'read_products',
      stepNumber: 1,
      status: 'completed',
      latencyMs: 340,
      errorMessage: null,
      resultSummary: { count: 12 },
    });
    expect(mapToolCallToTraceStep({ ...sampleToolCall, status: 'failed' }).status).toBe(
      'failed',
    );

    const draftStep: ChatTraceStep = {
      id: 's1',
      toolCallId: 'call-draft-1',
      toolName: 'create_action_draft',
      stepNumber: 2,
      status: 'completed',
      latencyMs: 500,
      errorMessage: null,
      resultSummary: {
        draft_id: SAMPLE_DRAFT_ID,
        action_type: 'purchase_order_draft',
        title: 'PO Biji Kopi',
        summary: 'Pesan 10 kg biji kopi',
      },
    };
    const duplicateDraftStep: ChatTraceStep = {
      ...draftStep,
      id: 's2',
      toolCallId: 'call-draft-2',
    };
    const failedDraftStep: ChatTraceStep = {
      ...draftStep,
      id: 's3',
      toolCallId: 'call-draft-3',
      status: 'failed',
    };

    expect(extractDraftSummaries([draftStep, duplicateDraftStep, failedDraftStep])).toEqual([
      {
        draftId: SAMPLE_DRAFT_ID,
        actionType: 'purchase_order_draft',
        title: 'PO Biji Kopi',
        summary: 'Pesan 10 kg biji kopi',
        status: null,
        duplicateWarning: null,
        autoApproved: false,
      },
    ]);

    expect(formatActionTypeLabel('record_purchase')).toBe('Pencatatan Pembelian');
    expect(formatActionTypeLabel('record_sale')).toBe('Pencatatan Penjualan');
    expect(formatActionTypeLabel('stock_adjustment')).toBe('Penyesuaian Stok');
    expect(formatActionTypeLabel('purchase_order_draft')).toBe('Draf Pesanan Pembelian');
    expect(formatActionTypeLabel('invoice_draft')).toBe('Draf Faktur');
    expect(formatActionTypeLabel('followup_message')).toBe('Pesan Tindak Lanjut');
    expect(formatActionTypeLabel('unknown')).toBe('Draf Aksi HITL');
    expect(formatActionTypeLabel(null)).toBe('Draf Aksi HITL');
  });

  test('reduces lifecycle and tool call run events accurately', () => {
    const started = applyRunEventToTraceSteps([], {
      seq: 1,
      event_type: 'run_started',
      payload: {},
      created_at: SAMPLE_TIME,
    });
    expect(started).toEqual({
      steps: [],
      statusOverride: 'running',
      draftIdCreated: null,
      askUserRequested: null,
      conversationUpdatedTitle: null,
      reasoningStep: null,
    });

    const toolStartEvent: RunEventSsePayload = {
      seq: 2,
      event_type: 'tool_call_started',
      payload: {
        tool_call_id: 'call-1',
        tool_name: 'create_action_draft',
        step_number: 1,
      },
      created_at: SAMPLE_TIME,
    };
    const afterToolStart = applyRunEventToTraceSteps(started.steps, toolStartEvent);
    expect(afterToolStart.steps).toHaveLength(1);
    expect(afterToolStart.steps[0]?.status).toBe('running');
    expect(afterToolStart.draftIdCreated).toBeNull();

    const afterToolComplete = applyRunEventToTraceSteps(afterToolStart.steps, {
      seq: 3,
      event_type: 'tool_call_completed',
      payload: {
        tool_call_id: 'call-1',
        tool_name: 'create_action_draft',
        step_number: 1,
        latency_ms: 420,
        result_summary: { draft_id: SAMPLE_DRAFT_ID },
      },
      created_at: SAMPLE_TIME,
    });
    expect(afterToolComplete.steps).toHaveLength(1);
    expect(afterToolComplete.steps[0]?.status).toBe('completed');
    expect(afterToolComplete.steps[0]?.latencyMs).toBe(420);
    expect(afterToolComplete.draftIdCreated).toBe(SAMPLE_DRAFT_ID);

    const afterToolFail = applyRunEventToTraceSteps(afterToolComplete.steps, {
      seq: 4,
      event_type: 'tool_call_failed',
      payload: {
        tool_call_id: 'call-2',
        tool_name: 'create_action_draft',
        error_message: 'Gagal validasi',
        result_summary: { draft_id: SAMPLE_DRAFT_ID },
      },
      created_at: SAMPLE_TIME,
    });
    expect(afterToolFail.steps).toHaveLength(2);
    expect(afterToolFail.steps[1]?.status).toBe('failed');
    expect(afterToolFail.steps[1]?.errorMessage).toBe('Gagal validasi');
    expect(afterToolFail.draftIdCreated).toBeNull();

    expect(
      applyRunEventToTraceSteps(afterToolFail.steps, {
        seq: 5,
        event_type: 'run_completed',
        payload: {},
        created_at: SAMPLE_TIME,
      }).statusOverride,
    ).toBe('completed');
    expect(
      applyRunEventToTraceSteps(afterToolFail.steps, {
        seq: 6,
        event_type: 'run_failed',
        payload: {},
        created_at: SAMPLE_TIME,
      }).statusOverride,
    ).toBe('failed');
    expect(
      applyRunEventToTraceSteps(afterToolFail.steps, {
        seq: 7,
        event_type: 'run_cancelled',
        payload: {},
        created_at: SAMPLE_TIME,
      }).statusOverride,
    ).toBe('cancelled');
    expect(
      applyRunEventToTraceSteps(afterToolFail.steps, {
        seq: 8,
        event_type: 'custom_ping',
        payload: {},
        created_at: SAMPLE_TIME,
      }),
    ).toEqual({
      steps: afterToolFail.steps,
      statusOverride: null,
      draftIdCreated: null,
      askUserRequested: null,
      conversationUpdatedTitle: null,
      reasoningStep: null,
    });
  });

  test('manages optimistic messages, conversation upsert sorting, and search filtering', () => {
    const appended = appendOptimisticUserMessage([], SAMPLE_CONV_ID, SAMPLE_MSG_ID, 'Tes');
    expect(appended).toHaveLength(1);
    expect(appended[0]?.parts).toEqual([{ type: 'text', text: 'Tes' }]);
    const deduplicated = appendOptimisticUserMessage(
      appended,
      SAMPLE_CONV_ID,
      SAMPLE_MSG_ID,
      'Tes ulang',
    );
    expect(deduplicated).toHaveLength(1);

    const older = {
      ...sampleConversation,
      id: 'older-1',
      title: 'Laporan gula',
      updated_at: '2026-12-20T10:00:00.000Z',
    };
    const untitled = {
      ...sampleConversation,
      id: 'untitled-1',
      title: null,
      updated_at: '2026-12-22T10:00:00.000Z',
    };
    const sorted = upsertConversation([older, untitled], sampleConversation);
    expect(sorted.map((item) => item.id)).toEqual([
      SAMPLE_CONV_ID,
      'untitled-1',
      'older-1',
    ]);

    expect(filterConversationsByQuery(sorted, '  ')).toHaveLength(3);
    expect(filterConversationsByQuery(sorted, 'KOPI').map((c) => c.id)).toEqual([
      SAMPLE_CONV_ID,
    ]);
    expect(filterConversationsByQuery(sorted, 'baru').map((c) => c.id)).toEqual([
      'untitled-1',
    ]);
  });
});
