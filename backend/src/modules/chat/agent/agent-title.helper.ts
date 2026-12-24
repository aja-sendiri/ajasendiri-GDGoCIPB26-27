import { z } from 'zod';
import { getJobSqlClient } from '../../../jobs/job-queue.js';
import type { SqlQueryExecutor } from '../../../jobs/job-queue.dto.js';
import { createBunSqlExecutor } from '../../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../../lib/supabase.js';
import type { ConversationTitleState } from './agent.dto.js';

const conversationTitleRowSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const UPDATE_CONVERSATION_TITLE_SQL = `update public.conversations
set title = $1,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('title_source', $5::text),
    updated_at = now()
where id = $2
  and user_id = $3
  and workspace_id = $4
  and coalesce(metadata->>'title_source', '') not in ('ai', 'manual')
returning title`;

export async function getConversationTitleStateFromSupabase(
  conversationId: string,
  userId: string,
  workspaceId: string,
): Promise<ConversationTitleState | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('conversations')
    .select('id, title, metadata')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (error !== null || data === null) {
    return null;
  }

  const parsed = conversationTitleRowSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function updateConversationTitleInSql(
  executor: SqlQueryExecutor,
  conversationId: string,
  userId: string,
  workspaceId: string,
  title: string,
  titleSource: 'ai',
): Promise<boolean> {
  const rows = await executor.query(UPDATE_CONVERSATION_TITLE_SQL, [
    title,
    conversationId,
    userId,
    workspaceId,
    titleSource,
  ]);
  return rows.length > 0;
}

export async function updateConversationTitleInSupabase(
  conversationId: string,
  userId: string,
  workspaceId: string,
  title: string,
  titleSource: 'ai',
): Promise<boolean> {
  try {
    const executor = createBunSqlExecutor(getJobSqlClient());
    return await updateConversationTitleInSql(
      executor,
      conversationId,
      userId,
      workspaceId,
      title,
      titleSource,
    );
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.name : 'unknown';
    console.warn(
      JSON.stringify({
        scope: 'chat_title',
        operation: 'updateConversationTitle',
        reason,
      }),
    );
    return false;
  }
}
