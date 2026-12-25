import type { ParsedGmailAttachment, ParsedGmailMessage } from '../../lib/gmail-api.js';

export type GmailAttachmentExtractionStatus = 'pending' | 'extracted' | 'skipped' | 'failed';

export interface SyncGmailConnectionRecord {
  readonly user_id: string;
  readonly email: string;
  readonly refresh_token_encrypted: string;
  readonly granted_scopes: readonly string[];
  readonly attachment_workspace_id: string | null;
  readonly sync_enabled: boolean;
  readonly last_history_id: string | null;
  readonly needs_reconnect: boolean;
}

export interface UpsertGmailMessageInput {
  readonly user_id: string;
  readonly gmail_message_id: string;
  readonly gmail_thread_id: string;
  readonly sender: string;
  readonly subject: string;
  readonly snippet: string;
  readonly body_text: string;
  readonly received_at: string;
  readonly has_attachments: boolean;
}

export interface ExistingGmailAttachmentRecord {
  readonly id: string;
  readonly context_file_id: string | null;
  readonly extraction_status: GmailAttachmentExtractionStatus;
}

export interface UpsertGmailAttachmentInput {
  readonly user_id: string;
  readonly message_id: string;
  readonly gmail_attachment_id: string;
  readonly file_name: string;
  readonly mime_type: string;
  readonly file_size: number;
  readonly context_file_id: string | null;
  readonly extraction_status: GmailAttachmentExtractionStatus;
}

export interface SyncEligibleUser {
  readonly user_id: string;
  readonly attachment_workspace_id: string | null;
}

export interface SyncGmailRepository {
  findConnection(userId: string): Promise<SyncGmailConnectionRecord | null>;
  markSyncSuccess(userId: string, syncedAtIso: string, lastHistoryId: string | null): Promise<void>;
  markSyncError(userId: string, errorMessage: string): Promise<void>;
  markReconnectRequired(userId: string, errorMessage: string): Promise<void>;
  upsertMessage(input: UpsertGmailMessageInput): Promise<string>;
  findAttachment(
    userId: string,
    messageId: string,
    gmailAttachmentId: string,
  ): Promise<ExistingGmailAttachmentRecord | null>;
  upsertAttachment(input: UpsertGmailAttachmentInput): Promise<void>;
  updateProgress(jobId: string, workerId: string, progress: number): Promise<void>;
  listEligibleUsers(staleBeforeIso: string): Promise<SyncEligibleUser[]>;
}

export interface GmailSyncApiClient {
  refreshAccessToken(refreshToken: string): Promise<string>;
  fetchMessageIds(accessToken: string, maxResults?: number, query?: string): Promise<string[]>;
  fetchMessageDetail(accessToken: string, messageId: string): Promise<ParsedGmailMessage>;
  fetchAttachmentBytes(
    accessToken: string,
    messageId: string,
    attachmentId: string,
  ): Promise<Uint8Array>;
}

export interface ExtractedAttachmentMeta {
  readonly contextFileId: string | null;
  readonly status: GmailAttachmentExtractionStatus;
}

export type AttachmentExtractor = (
  attachment: ParsedGmailAttachment,
  bytes: Uint8Array,
  userId: string,
  workspaceId: string,
) => Promise<ExtractedAttachmentMeta>;
