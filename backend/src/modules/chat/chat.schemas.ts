import { z } from 'zod';
import { nullableTimestampSchema, timestampSchema } from '../../lib/db-helpers.js';
import { contextSourceTypeSchema } from '../contexts/contexts.request.js';
import { agentModeSchema } from './chat-policies.dto.js';

export const CONVERSATION_COLUMNS =
  'id, user_id, workspace_id, title, status, mode, metadata, created_at, updated_at';
export const MESSAGE_COLUMNS =
  'id, conversation_id, user_id, workspace_id, role, content, parts, metadata, idempotency_key, created_at';
export const AGENT_RUN_COLUMNS =
  'id, conversation_id, user_id, workspace_id, trigger_message_id, assistant_message_id, status, mode, provider, model, steps_used, input_tokens, output_tokens, error_message, idempotency_key, metadata, started_at, completed_at, cancelled_at, created_at, updated_at';
export const TOOL_CALL_COLUMNS =
  'id, run_id, user_id, workspace_id, tool_call_id, tool_name, step_number, status, args, result_summary, error_message, latency_ms, created_at';
export const EVENT_COLUMNS =
  'id, run_id, user_id, workspace_id, seq, event_type, payload, created_at';

export const conversationRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  title: z.string().nullable(),
  status: z.enum(['active', 'archived']),
  mode: agentModeSchema.default('manual'),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const messageRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  role: z.enum(['user', 'assistant', 'system', 'tool']),
  content: z.string(),
  parts: z.array(z.record(z.string(), z.unknown())).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
  idempotency_key: z.string().nullable(),
  created_at: timestampSchema,
});

export const agentRunStatusSchema = z.enum([
  'queued',
  'running',
  'waiting_input',
  'completed',
  'failed',
  'cancelled',
]);

export const agentRunRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  trigger_message_id: z.string().nullable(),
  assistant_message_id: z.string().nullable(),
  status: agentRunStatusSchema,
  mode: agentModeSchema.default('manual'),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  steps_used: z.number().int().nonnegative(),
  input_tokens: z.number().int().nonnegative(),
  output_tokens: z.number().int().nonnegative(),
  error_message: z.string().nullable(),
  idempotency_key: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  started_at: nullableTimestampSchema,
  completed_at: nullableTimestampSchema,
  cancelled_at: nullableTimestampSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const toolCallRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  tool_call_id: z.string(),
  tool_name: z.string(),
  step_number: z.number().int().nonnegative(),
  status: z.enum(['pending', 'completed', 'failed']),
  args: z.record(z.string(), z.unknown()).default({}),
  result_summary: z.record(z.string(), z.unknown()).nullable(),
  error_message: z.string().nullable(),
  latency_ms: z.number().int().nonnegative().nullable(),
  created_at: timestampSchema,
});

export const eventRowSchema = z.object({
  id: z.string(),
  run_id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  seq: z.number().int().positive(),
  event_type: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  created_at: timestampSchema,
});

export const existingRunRowSchema = z.object({
  id: z.string(),
  conversation_id: z.string(),
  trigger_message_id: z.string().nullable(),
  status: agentRunStatusSchema,
});

export const insertedIdRowSchema = z.object({
  id: z.string(),
});

export const countRowSchema = z.object({
  total: z.union([z.number(), z.string()]).transform(Number),
});

export const conversationModeRowSchema = z.object({
  id: z.string(),
  mode: agentModeSchema.default('manual'),
});

export const chatMessageFileLinkRowSchema = z.object({
  message_id: z.string(),
  context_file_id: z.string(),
});

export const contextFileSummaryRowSchema = z.object({
  id: z.string(),
  file_name: z.string(),
  mime_type: z.string().nullable(),
  source_type: contextSourceTypeSchema,
  file_size: z.union([z.number(), z.string()]).nullable(),
});
