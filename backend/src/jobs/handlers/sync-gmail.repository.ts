import { z } from 'zod';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import { getJobSqlClient } from '../job-queue.js';
import { createBunSqlExecutor, createPostgresJobQueue } from '../postgres-job-queue.js';
import type {
  ExistingGmailAttachmentRecord,
  SyncEligibleUser,
  SyncGmailConnectionRecord,
  SyncGmailRepository,
} from './sync-gmail.dto.js';

const connectionRowSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  refresh_token_encrypted: z.string(),
  granted_scopes: z.array(z.string()).default([]),
  attachment_workspace_id: z.string().nullable().default(null),
  sync_enabled: z.boolean().default(false),
  last_history_id: z.string().nullable().default(null),
  needs_reconnect: z.boolean().default(false),
});

const attachmentRowSchema = z.object({
  id: z.string(),
  context_file_id: z.string().nullable(),
  extraction_status: z.enum(['pending', 'extracted', 'skipped', 'failed']),
});

const idRowSchema = z.object({ id: z.string() });

const eligibleUserRowSchema = z.object({
  user_id: z.string(),
  attachment_workspace_id: z.string().nullable(),
});

export function createSupabaseSyncGmailRepository(): SyncGmailRepository {
  return {
    async findConnection(userId): Promise<SyncGmailConnectionRecord | null> {
      const { data, error } = await getSupabaseAdmin()
        .from('gmail_connections')
        .select(
          'user_id, email, refresh_token_encrypted, granted_scopes, attachment_workspace_id, sync_enabled, last_history_id, needs_reconnect',
        )
        .eq('user_id', userId)
        .maybeSingle();
      if (error !== null) throw new Error(error.message);
      return data === null ? null : connectionRowSchema.parse(data);
    },

    async markSyncSuccess(userId, syncedAtIso, lastHistoryId): Promise<void> {
      const { error } = await getSupabaseAdmin()
        .from('gmail_connections')
        .update({
          last_synced_at: syncedAtIso,
          last_history_id: lastHistoryId,
          last_sync_error: null,
          needs_reconnect: false,
        })
        .eq('user_id', userId);
      if (error !== null) throw new Error(error.message);
    },

    async markSyncError(userId, errorMessage): Promise<void> {
      const { error } = await getSupabaseAdmin()
        .from('gmail_connections')
        .update({ last_sync_error: errorMessage })
        .eq('user_id', userId);
      if (error !== null) throw new Error(error.message);
    },

    async markReconnectRequired(userId, errorMessage): Promise<void> {
      const { error } = await getSupabaseAdmin()
        .from('gmail_connections')
        .update({ needs_reconnect: true, last_sync_error: errorMessage })
        .eq('user_id', userId);
      if (error !== null) throw new Error(error.message);
    },

    async upsertMessage(input): Promise<string> {
      const { data, error } = await getSupabaseAdmin()
        .from('gmail_messages')
        .upsert(input, { onConflict: 'user_id,gmail_message_id' })
        .select('id')
        .single();
      if (error !== null) throw new Error(error.message);
      return idRowSchema.parse(data).id;
    },

    async findAttachment(
      userId,
      messageId,
      gmailAttachmentId,
    ): Promise<ExistingGmailAttachmentRecord | null> {
      const { data, error } = await getSupabaseAdmin()
        .from('gmail_attachments')
        .select('id, context_file_id, extraction_status')
        .eq('user_id', userId)
        .eq('message_id', messageId)
        .eq('gmail_attachment_id', gmailAttachmentId)
        .maybeSingle();
      if (error !== null) throw new Error(error.message);
      return data === null ? null : attachmentRowSchema.parse(data);
    },

    async upsertAttachment(input): Promise<void> {
      const { error } = await getSupabaseAdmin()
        .from('gmail_attachments')
        .upsert(input, { onConflict: 'message_id,gmail_attachment_id' });
      if (error !== null) throw new Error(error.message);
    },

    async updateProgress(jobId, workerId, progress): Promise<void> {
      await createPostgresJobQueue(createBunSqlExecutor(getJobSqlClient())).updateProgress(
        jobId,
        workerId,
        progress,
      );
    },

    async listEligibleUsers(staleBeforeIso): Promise<SyncEligibleUser[]> {
      const executor = createBunSqlExecutor(getJobSqlClient());
      const rows = await executor.query(
        `select gc.user_id, gc.attachment_workspace_id
         from public.gmail_connections gc
         where gc.sync_enabled = true
           and gc.needs_reconnect = false
           and (gc.last_synced_at is null or gc.last_synced_at <= $1::timestamptz)
           and not exists (
             select 1
             from public.job_queue jq
             where jq.user_id = gc.user_id
               and jq.job_type = 'sync_gmail'
               and jq.status in ('queued', 'running', 'retrying')
           )
         order by gc.last_synced_at asc nulls first
         limit 50`,
        [staleBeforeIso],
      );
      return z.array(eligibleUserRowSchema).parse(rows);
    },
  };
}
