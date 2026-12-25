import { hasGmailReadonlyScope } from '../../lib/google-oauth.js';
import type {
  GmailConnectionDto,
  GmailMessageDetailDto,
  GmailMessagesPageDto,
  GmailMessageSummaryDto,
} from './gmail.dto.js';

export interface GmailStatusResource {
  readonly available: boolean;
  readonly email: string | null;
  readonly can_read_inbox: boolean;
  readonly needs_reconnect: boolean;
  readonly granted_scopes: readonly string[];
  readonly attachment_workspace_id: string | null;
  readonly sync_enabled: boolean;
  readonly last_synced_at: string | null;
  readonly last_sync_error: string | null;
}

export interface GmailMessagesListResource {
  readonly items: readonly GmailMessageSummaryDto[];
  readonly meta: {
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
  };
}

export function toGmailStatusResource(
  connection: GmailConnectionDto | null,
  available: boolean,
): GmailStatusResource {
  if (connection === null) {
    return {
      available,
      email: null,
      can_read_inbox: false,
      needs_reconnect: false,
      granted_scopes: [],
      attachment_workspace_id: null,
      sync_enabled: false,
      last_synced_at: null,
      last_sync_error: null,
    };
  }

  const canReadInbox = hasGmailReadonlyScope(connection.granted_scopes);
  return {
    available,
    email: connection.email,
    can_read_inbox: canReadInbox,
    needs_reconnect: connection.needs_reconnect || !canReadInbox,
    granted_scopes: connection.granted_scopes,
    attachment_workspace_id: connection.attachment_workspace_id,
    sync_enabled: connection.sync_enabled,
    last_synced_at: connection.last_synced_at,
    last_sync_error: connection.last_sync_error,
  };
}

export function toGmailMessagesListResource(
  page: GmailMessagesPageDto,
): GmailMessagesListResource {
  return {
    items: page.items.map((item) => ({
      id: item.id,
      gmail_message_id: item.gmail_message_id,
      gmail_thread_id: item.gmail_thread_id,
      sender: item.sender,
      subject: item.subject,
      snippet: item.snippet,
      received_at: item.received_at,
      has_attachments: item.has_attachments,
      created_at: item.created_at,
    })),
    meta: {
      total: page.total,
      limit: page.limit,
      offset: page.offset,
    },
  };
}

export function toGmailMessageDetailResource(
  message: GmailMessageDetailDto,
): GmailMessageDetailDto {
  return {
    id: message.id,
    gmail_message_id: message.gmail_message_id,
    gmail_thread_id: message.gmail_thread_id,
    sender: message.sender,
    subject: message.subject,
    snippet: message.snippet,
    body_text: message.body_text,
    received_at: message.received_at,
    has_attachments: message.has_attachments,
    created_at: message.created_at,
    attachments: message.attachments.map((att) => ({
      id: att.id,
      gmail_attachment_id: att.gmail_attachment_id,
      file_name: att.file_name,
      mime_type: att.mime_type,
      file_size: att.file_size,
      context_file_id: att.context_file_id,
      extraction_status: att.extraction_status,
      created_at: att.created_at,
    })),
  };
}
