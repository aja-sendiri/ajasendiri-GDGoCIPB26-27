import type { GmailAttachmentExtractionStatus } from '../../jobs/handlers/sync-gmail.dto.js';
import type { EnqueueSyncGmailResult, SyncGmailJobPayload } from '../../jobs/job-queue.dto.js';
import type { GoogleGrant } from '../../lib/google-oauth.js';

export interface GmailConnectionDto {
  readonly email: string;
  readonly refresh_token_encrypted: string;
  readonly granted_scopes: readonly string[];
  readonly attachment_workspace_id: string | null;
  readonly sync_enabled: boolean;
  readonly last_synced_at: string | null;
  readonly last_history_id: string | null;
  readonly last_sync_error: string | null;
  readonly needs_reconnect: boolean;
}

export interface ConnectGmailDto {
  readonly code: string;
  readonly state: string;
}

export interface UpdateGmailSettingsDto {
  readonly attachment_workspace_id?: string | null | undefined;
  readonly sync_enabled?: boolean | undefined;
}

export interface ListGmailMessagesQueryDto {
  readonly limit: number;
  readonly offset: number;
  readonly q?: string | undefined;
  readonly has_attachments?: boolean | undefined;
}

export interface GmailAttachmentDto {
  readonly id: string;
  readonly gmail_attachment_id: string;
  readonly file_name: string;
  readonly mime_type: string;
  readonly file_size: number;
  readonly context_file_id: string | null;
  readonly extraction_status: GmailAttachmentExtractionStatus;
  readonly created_at: string;
}

export interface GmailMessageSummaryDto {
  readonly id: string;
  readonly gmail_message_id: string;
  readonly gmail_thread_id: string;
  readonly sender: string;
  readonly subject: string;
  readonly snippet: string;
  readonly received_at: string;
  readonly has_attachments: boolean;
  readonly created_at: string;
}

export interface GmailMessageDetailDto extends GmailMessageSummaryDto {
  readonly body_text: string;
  readonly attachments: readonly GmailAttachmentDto[];
}

export interface GmailMessagesPageDto {
  readonly items: readonly GmailMessageSummaryDto[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface GmailRepository {
  find(userId: string): Promise<GmailConnectionDto | null>;
  save(userId: string, connection: GmailConnectionDto): Promise<void>;
  updateSettings(
    userId: string,
    settings: UpdateGmailSettingsDto,
  ): Promise<GmailConnectionDto | null>;
  remove(userId: string): Promise<void>;
}

export interface GmailMessagesRepository {
  list(userId: string, query: ListGmailMessagesQueryDto): Promise<GmailMessagesPageDto>;
  findById(userId: string, messageId: string): Promise<GmailMessageDetailDto | null>;
}

export interface GmailSyncQueue {
  enqueueSyncGmail(payload: SyncGmailJobPayload): Promise<EnqueueSyncGmailResult>;
}

export interface WorkspaceOwnershipChecker {
  existsForOwner(workspaceId: string, userId: string): Promise<boolean>;
}

export interface GoogleClient {
  exchangeCode(code: string): Promise<GoogleGrant | null>;
  revokeToken(refreshToken: string): Promise<void>;
}
