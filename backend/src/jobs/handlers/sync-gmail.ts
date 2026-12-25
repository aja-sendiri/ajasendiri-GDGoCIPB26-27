import { z } from 'zod';
import { decryptSecret } from '../../lib/crypto.js';
import {
  fetchGmailAttachmentBytes,
  fetchGmailMessageDetail,
  fetchGmailMessageIds,
  type ParsedGmailAttachment,
} from '../../lib/gmail-api.js';
import {
  GmailReconnectError,
  hasGmailReadonlyScope,
  refreshAccessToken,
} from '../../lib/google-oauth.js';
import type { ContextsRepository } from '../../modules/contexts/contexts.dto.js';
import {
  assertFileSignature,
  parseContextLocally,
} from '../../modules/contexts/contexts.parser.js';
import { supabaseContextsRepository } from '../../modules/contexts/contexts.repository.js';
import {
  inferSourceType,
  MAX_UPLOAD_BYTES,
  resolveStoredMimeType,
} from '../../modules/contexts/contexts.request.js';
import {
  buildContextStoragePath,
  computeSha256Hex,
} from '../../modules/contexts/contexts.service.js';
import { sanitizeJobError } from '../postgres-job-queue.js';
import type { JobHandler } from '../worker-runner.js';
import type {
  AttachmentExtractor,
  ExtractedAttachmentMeta,
  GmailSyncApiClient,
  SyncGmailRepository,
} from './sync-gmail.dto.js';
import { createSupabaseSyncGmailRepository } from './sync-gmail.repository.js';

const MAX_SYNC_MESSAGES = 25;
const MAX_ERROR_CHARS = 200;
const RECONNECT_SCOPE_MESSAGE =
  'Izin baca kotak masuk Gmail belum aktif. Hubungkan ulang Gmail di halaman Pengaturan.';

const payloadSchema = z.object({
  user_id: z.uuid(),
  workspace_id: z.uuid().nullable().optional(),
});

const defaultGmailSyncClient: GmailSyncApiClient = {
  refreshAccessToken,
  fetchMessageIds: fetchGmailMessageIds,
  fetchMessageDetail: fetchGmailMessageDetail,
  fetchAttachmentBytes: fetchGmailAttachmentBytes,
};

export function sanitizeGmailSyncError(error: unknown): string {
  if (error instanceof GmailReconnectError) {
    return error.message;
  }
  return sanitizeJobError(error, MAX_ERROR_CHARS);
}

export function createContextAttachmentExtractor(
  contextsRepo: ContextsRepository = supabaseContextsRepository,
): AttachmentExtractor {
  return async (
    attachment: ParsedGmailAttachment,
    bytes: Uint8Array,
    userId: string,
    workspaceId: string,
  ): Promise<ExtractedAttachmentMeta> => {
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) {
      return { contextFileId: null, status: 'skipped' };
    }

    let sourceType;
    try {
      sourceType = inferSourceType(attachment.fileName, attachment.mimeType);
      assertFileSignature(sourceType, attachment.fileName, bytes);
    } catch {
      return { contextFileId: null, status: 'skipped' };
    }

    const mimeType = resolveStoredMimeType(sourceType, attachment.fileName, attachment.mimeType);
    const contentHash = await computeSha256Hex(bytes);
    const duplicate = await contextsRepo.findDuplicateByHash(contentHash, userId, workspaceId);
    if (duplicate !== null) {
      return { contextFileId: duplicate.id, status: 'extracted' };
    }

    const storagePath = buildContextStoragePath(userId, workspaceId, attachment.fileName);
    await contextsRepo.uploadToStorage(storagePath, bytes, mimeType);

    try {
      const parsed = await parseContextLocally({
        sourceType,
        fileName: attachment.fileName,
        mimeType,
        bytes,
      });
      const row = await contextsRepo.create({
        user_id: userId,
        workspace_id: workspaceId,
        file_name: attachment.fileName,
        source_type: sourceType,
        storage_path: storagePath,
        mime_type: mimeType,
        file_size: bytes.byteLength,
        content_hash: contentHash,
        ai_status: parsed.aiStatus,
        ai_extracted_json: parsed.extractedJson,
        ai_confidence: parsed.confidence,
        error_message: parsed.errorMessage,
      });
      return { contextFileId: row.id, status: 'extracted' };
    } catch (error: unknown) {
      await contextsRepo.removeFromStorage(storagePath).catch(() => undefined);
      throw error;
    }
  };
}

function pickNewerHistoryId(current: string | null, next: string | null): string | null {
  if (next === null) return current;
  if (current === null) return next;
  try {
    return BigInt(next) > BigInt(current) ? next : current;
  } catch {
    return current;
  }
}

export interface SyncGmailDependencies {
  readonly repo?: SyncGmailRepository | undefined;
  readonly gmail?: GmailSyncApiClient | undefined;
  readonly extractAttachment?: AttachmentExtractor | undefined;
  readonly decryptToken?: ((encrypted: string) => string) | undefined;
  readonly maxMessages?: number | undefined;
  readonly now?: (() => Date) | undefined;
}

export function createSyncGmailJobHandler(deps: SyncGmailDependencies = {}): JobHandler {
  const repo = deps.repo ?? createSupabaseSyncGmailRepository();
  const gmail = deps.gmail ?? defaultGmailSyncClient;
  const extractAttachment = deps.extractAttachment ?? createContextAttachmentExtractor();
  const decryptToken = deps.decryptToken ?? decryptSecret;
  const maxMessages = deps.maxMessages ?? MAX_SYNC_MESSAGES;
  const now = deps.now ?? (() => new Date());

  return async ({ job, workerId, signal }) => {
    const parsed = payloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      throw new Error('Invalid sync_gmail job payload.');
    }

    const userId = parsed.data.user_id;
    const connection = await repo.findConnection(userId);
    if (connection === null) {
      return;
    }

    if (!hasGmailReadonlyScope(connection.granted_scopes)) {
      await repo.markReconnectRequired(userId, RECONNECT_SCOPE_MESSAGE);
      return;
    }

    await repo.updateProgress(job.id, workerId, 15);
    signal.throwIfAborted();

    let accessToken: string;
    try {
      accessToken = await gmail.refreshAccessToken(
        decryptToken(connection.refresh_token_encrypted),
      );
    } catch (error: unknown) {
      if (error instanceof GmailReconnectError) {
        await repo.markReconnectRequired(userId, error.message);
        return;
      }
      if (signal.aborted) {
        throw error;
      }
      await repo.markSyncError(userId, sanitizeGmailSyncError(error));
      throw error;
    }

    let messageIds: string[];
    let latestHistoryId = connection.last_history_id;
    try {
      messageIds = await gmail.fetchMessageIds(accessToken, maxMessages);
      for (let index = 0; index < messageIds.length; index += 1) {
        signal.throwIfAborted();
        const messageId = messageIds[index];
        if (messageId === undefined) continue;

        const detail = await gmail.fetchMessageDetail(accessToken, messageId);
        latestHistoryId = pickNewerHistoryId(latestHistoryId, detail.historyId);

        const storedMessageId = await repo.upsertMessage({
          user_id: userId,
          gmail_message_id: detail.gmailMessageId,
          gmail_thread_id: detail.gmailThreadId,
          sender: detail.sender,
          subject: detail.subject,
          snippet: detail.snippet,
          body_text: detail.bodyText,
          received_at: detail.receivedAt,
          has_attachments: detail.attachments.length > 0,
        });

        for (const attachment of detail.attachments) {
          const existing = await repo.findAttachment(
            userId,
            storedMessageId,
            attachment.gmailAttachmentId,
          );
          if (
            existing !== null &&
            existing.extraction_status === 'extracted' &&
            existing.context_file_id !== null
          ) {
            continue;
          }

          let outcome: ExtractedAttachmentMeta = { contextFileId: null, status: 'skipped' };
          if (
            connection.attachment_workspace_id !== null &&
            attachment.fileSize <= MAX_UPLOAD_BYTES
          ) {
            try {
              const bytes = await gmail.fetchAttachmentBytes(
                accessToken,
                detail.gmailMessageId,
                attachment.gmailAttachmentId,
              );
              outcome = await extractAttachment(
                attachment,
                bytes,
                userId,
                connection.attachment_workspace_id,
              );
            } catch (error: unknown) {
              if (error instanceof GmailReconnectError) {
                throw error;
              }
              outcome = { contextFileId: null, status: 'failed' };
            }
          }

          await repo.upsertAttachment({
            user_id: userId,
            message_id: storedMessageId,
            gmail_attachment_id: attachment.gmailAttachmentId,
            file_name: attachment.fileName,
            mime_type: attachment.mimeType,
            file_size: attachment.fileSize,
            context_file_id: outcome.contextFileId,
            extraction_status: outcome.status,
          });
        }

        const progress = Math.min(95, 20 + Math.round(((index + 1) / messageIds.length) * 75));
        await repo.updateProgress(job.id, workerId, progress);
      }

      await repo.markSyncSuccess(userId, now().toISOString(), latestHistoryId);
    } catch (error: unknown) {
      if (error instanceof GmailReconnectError) {
        await repo.markReconnectRequired(userId, error.message);
        return;
      }
      if (signal.aborted) {
        throw error;
      }
      await repo.markSyncError(userId, sanitizeGmailSyncError(error));
      throw error;
    }
  };
}
