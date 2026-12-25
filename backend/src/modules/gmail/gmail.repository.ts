import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import { escapeLikePattern } from '../chat/tools/read-tools.repositories.js';
import { supabaseWorkspacesRepository } from '../workspaces/workspaces.repository.js';
import type {
  GmailMessagesRepository,
  GmailRepository,
  WorkspaceOwnershipChecker,
} from './gmail.dto.js';

const CONNECTION_COLUMNS =
  'email, refresh_token_encrypted, granted_scopes, attachment_workspace_id, sync_enabled, last_synced_at, last_history_id, last_sync_error, needs_reconnect';

const MESSAGE_SUMMARY_COLUMNS =
  'id, gmail_message_id, gmail_thread_id, sender, subject, snippet, received_at, has_attachments, created_at';

const MESSAGE_DETAIL_COLUMNS = `${MESSAGE_SUMMARY_COLUMNS}, body_text`;

const ATTACHMENT_COLUMNS =
  'id, gmail_attachment_id, file_name, mime_type, file_size, context_file_id, extraction_status, created_at';

const connectionRowSchema = z.object({
  email: z.string(),
  refresh_token_encrypted: z.string(),
  granted_scopes: z.array(z.string()).default([]),
  attachment_workspace_id: z.string().nullable().default(null),
  sync_enabled: z.boolean().default(false),
  last_synced_at: z.string().nullable().default(null),
  last_history_id: z.string().nullable().default(null),
  last_sync_error: z.string().nullable().default(null),
  needs_reconnect: z.boolean().default(false),
});

const messageSummaryRowSchema = z.object({
  id: z.string(),
  gmail_message_id: z.string(),
  gmail_thread_id: z.string(),
  sender: z.string(),
  subject: z.string(),
  snippet: z.string(),
  received_at: z.string(),
  has_attachments: z.boolean(),
  created_at: z.string(),
});

const messageDetailRowSchema = messageSummaryRowSchema.extend({
  body_text: z.string(),
});

const attachmentRowSchema = z.object({
  id: z.string(),
  gmail_attachment_id: z.string(),
  file_name: z.string(),
  mime_type: z.string(),
  file_size: z.number().int().nonnegative(),
  context_file_id: z.string().nullable(),
  extraction_status: z.enum(['pending', 'extracted', 'skipped', 'failed']),
  created_at: z.string(),
});

function failQuery(action: string, message: string): never {
  console.error(`Failed to ${action}:`, message);
  throw new AppException(500, 'Terjadi kesalahan pada server. Silakan coba lagi.');
}

export const supabaseGmailRepository: GmailRepository = {
  async find(userId) {
    const { data, error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .select(CONNECTION_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle();
    if (error !== null) failQuery('find gmail connection', error.message);
    return data === null ? null : connectionRowSchema.parse(data);
  },

  async save(userId, connection) {
    const { error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .upsert(
        {
          user_id: userId,
          email: connection.email,
          refresh_token_encrypted: connection.refresh_token_encrypted,
          granted_scopes: [...connection.granted_scopes],
          attachment_workspace_id: connection.attachment_workspace_id,
          sync_enabled: connection.sync_enabled,
          last_synced_at: connection.last_synced_at,
          last_history_id: connection.last_history_id,
          last_sync_error: connection.last_sync_error,
          needs_reconnect: connection.needs_reconnect,
        },
        { onConflict: 'user_id' },
      );
    if (error !== null) failQuery('save gmail connection', error.message);
  },

  async updateSettings(userId, settings) {
    const patch: Record<string, unknown> = {};
    if (settings.attachment_workspace_id !== undefined) {
      patch.attachment_workspace_id = settings.attachment_workspace_id;
    }
    if (settings.sync_enabled !== undefined) {
      patch.sync_enabled = settings.sync_enabled;
    }

    const { data, error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .update(patch)
      .eq('user_id', userId)
      .select(CONNECTION_COLUMNS)
      .maybeSingle();
    if (error !== null) failQuery('update gmail settings', error.message);
    return data === null ? null : connectionRowSchema.parse(data);
  },

  async remove(userId) {
    const { error } = await getSupabaseAdmin()
      .from('gmail_connections')
      .delete()
      .eq('user_id', userId);
    if (error !== null) failQuery('remove gmail connection', error.message);
  },
};

function escapePostgrestIlike(value: string): string {
  const safe = value.replace(/[(),]/g, ' ').trim();
  return escapeLikePattern(safe);
}

export const supabaseGmailMessagesRepository: GmailMessagesRepository = {
  async list(userId, query) {
    let builder = getSupabaseAdmin()
      .from('gmail_messages')
      .select(MESSAGE_SUMMARY_COLUMNS, { count: 'exact' })
      .eq('user_id', userId);

    if (query.has_attachments !== undefined) {
      builder = builder.eq('has_attachments', query.has_attachments);
    }

    const trimmedQuery = query.q?.trim() ?? '';
    if (trimmedQuery !== '') {
      const sanitized = escapePostgrestIlike(trimmedQuery);
      if (sanitized !== '') {
        const pattern = `%${sanitized}%`;
        builder = builder.or(
          `subject.ilike.${pattern},sender.ilike.${pattern},snippet.ilike.${pattern}`,
        );
      }
    }

    const { data, error, count } = await builder
      .order('received_at', { ascending: false })
      .order('id', { ascending: false })
      .range(query.offset, query.offset + query.limit - 1);

    if (error !== null) failQuery('list gmail messages', error.message);

    return {
      items: z.array(messageSummaryRowSchema).parse(data ?? []),
      total: count ?? 0,
      limit: query.limit,
      offset: query.offset,
    };
  },

  async findById(userId, messageId) {
    const supabase = getSupabaseAdmin();
    const { data: msgData, error: msgError } = await supabase
      .from('gmail_messages')
      .select(MESSAGE_DETAIL_COLUMNS)
      .eq('user_id', userId)
      .eq('id', messageId)
      .maybeSingle();

    if (msgError !== null) failQuery('find gmail message', msgError.message);
    if (msgData === null) return null;

    const message = messageDetailRowSchema.parse(msgData);
    const { data: attData, error: attError } = await supabase
      .from('gmail_attachments')
      .select(ATTACHMENT_COLUMNS)
      .eq('user_id', userId)
      .eq('message_id', message.id)
      .order('created_at', { ascending: true });

    if (attError !== null) failQuery('list gmail attachments', attError.message);

    return {
      ...message,
      attachments: z.array(attachmentRowSchema).parse(attData ?? []),
    };
  },
};

export const supabaseWorkspaceOwnershipChecker: WorkspaceOwnershipChecker = {
  async existsForOwner(workspaceId, userId) {
    const workspace = await supabaseWorkspacesRepository.findByIdForOwner(workspaceId, userId);
    return workspace !== null;
  },
};
