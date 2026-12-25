import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getJobQueue } from '../../jobs/job-queue.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  hasGmailReadonlyScope,
  isGoogleConfigured,
  revokeGoogleToken,
} from '../../lib/google-oauth.js';
import type {
  ConnectGmailDto,
  GmailConnectionDto,
  GmailMessageDetailDto,
  GmailMessagesPageDto,
  GmailMessagesRepository,
  GmailRepository,
  GmailSyncQueue,
  GoogleClient,
  ListGmailMessagesQueryDto,
  UpdateGmailSettingsDto,
  WorkspaceOwnershipChecker,
} from './gmail.dto.js';
import {
  supabaseGmailMessagesRepository,
  supabaseGmailRepository,
  supabaseWorkspaceOwnershipChecker,
} from './gmail.repository.js';

export { supabaseGmailMessagesRepository, supabaseGmailRepository };

const STATE_TTL_MS = 10 * 60 * 1000;
const stateSchema = z.object({ user_id: z.string(), expires_at: z.number() });

const googleClient: GoogleClient = {
  exchangeCode: exchangeGoogleCode,
  revokeToken: revokeGoogleToken,
};

const defaultSyncQueue: GmailSyncQueue = {
  async enqueueSyncGmail(payload) {
    const queue = getJobQueue();
    if (queue.enqueueSyncGmail === undefined) {
      throw new AppException(503, 'Antrean sinkronisasi Gmail belum tersedia.');
    }
    return queue.enqueueSyncGmail(payload);
  },
};

function assertConfigured(): void {
  if (!isGoogleConfigured()) {
    throw new AppException(503, 'Koneksi Gmail belum tersedia di server ini.');
  }
}

function isValidState(state: string, userId: string): boolean {
  try {
    const parsed = stateSchema.parse(JSON.parse(decryptSecret(state)));
    return parsed.user_id === userId && parsed.expires_at > Date.now();
  } catch {
    return false;
  }
}

export function createGmailState(userId: string, expiresAt = Date.now() + STATE_TTL_MS): string {
  return encryptSecret(JSON.stringify({ user_id: userId, expires_at: expiresAt }));
}

export function createGmailAuthUrl(userId: string): string {
  assertConfigured();
  return buildGoogleAuthUrl(createGmailState(userId));
}

export async function getGmailConnection(
  userId: string,
  repo: GmailRepository = supabaseGmailRepository,
): Promise<GmailConnectionDto | null> {
  return repo.find(userId);
}

export async function connectGmail(
  userId: string,
  input: ConnectGmailDto,
  repo: GmailRepository = supabaseGmailRepository,
  google: GoogleClient = googleClient,
): Promise<GmailConnectionDto> {
  assertConfigured();
  if (!isValidState(input.state, userId)) {
    throw new AppException(400, 'Sesi koneksi Gmail tidak valid atau kedaluwarsa. Silakan ulangi.');
  }

  const grant = await google.exchangeCode(input.code);
  if (grant === null) {
    throw new AppException(
      400,
      'Gmail belum terhubung. Ulangi dan pastikan izin mengirim serta membaca kotak masuk dicentang.',
    );
  }

  const existing = await repo.find(userId);
  const canReadInbox = hasGmailReadonlyScope(grant.grantedScopes);
  const sameAccount =
    existing !== null && existing.email.toLowerCase() === grant.email.toLowerCase();
  const connection: GmailConnectionDto = {
    email: grant.email,
    refresh_token_encrypted: encryptSecret(grant.refreshToken),
    granted_scopes: grant.grantedScopes,
    attachment_workspace_id: existing?.attachment_workspace_id ?? null,
    sync_enabled: existing?.sync_enabled ?? false,
    last_synced_at: sameAccount ? existing.last_synced_at : null,
    last_history_id: sameAccount ? existing.last_history_id : null,
    last_sync_error: null,
    needs_reconnect: !canReadInbox,
  };
  await repo.save(userId, connection);
  return connection;
}

export async function disconnectGmail(
  userId: string,
  repo: GmailRepository = supabaseGmailRepository,
  google: GoogleClient = googleClient,
): Promise<void> {
  const connection = await repo.find(userId);
  if (connection === null) return;

  await repo.remove(userId);
  try {
    await google.revokeToken(decryptSecret(connection.refresh_token_encrypted));
  } catch (error: unknown) {
    console.error('Failed to revoke Gmail token:', error instanceof Error ? error.message : error);
  }
}

export async function updateGmailSettings(
  userId: string,
  input: UpdateGmailSettingsDto,
  repo: GmailRepository = supabaseGmailRepository,
  workspaceChecker: WorkspaceOwnershipChecker = supabaseWorkspaceOwnershipChecker,
): Promise<GmailConnectionDto> {
  const existing = await repo.find(userId);
  if (existing === null) {
    throw new AppException(404, 'Koneksi Gmail belum aktif. Hubungkan Gmail terlebih dahulu.');
  }

  if (
    input.attachment_workspace_id !== undefined &&
    input.attachment_workspace_id !== null
  ) {
    const owned = await workspaceChecker.existsForOwner(input.attachment_workspace_id, userId);
    if (!owned) {
      throw new AppException(404, 'Workspace tidak ditemukan.');
    }
  }

  const updated = await repo.updateSettings(userId, input);
  if (updated === null) {
    throw new AppException(404, 'Koneksi Gmail tidak ditemukan.');
  }
  return updated;
}

export async function triggerGmailSync(
  userId: string,
  repo: GmailRepository = supabaseGmailRepository,
  syncQueue: GmailSyncQueue = defaultSyncQueue,
): Promise<{ readonly job_id: string; readonly status: 'queued' | 'already_queued' }> {
  const connection = await repo.find(userId);
  if (connection === null) {
    throw new AppException(404, 'Koneksi Gmail belum aktif. Hubungkan Gmail terlebih dahulu.');
  }

  if (connection.needs_reconnect || !hasGmailReadonlyScope(connection.granted_scopes)) {
    throw new AppException(
      400,
      'Koneksi Gmail perlu dihubungkan ulang agar izin baca kotak masuk aktif.',
    );
  }

  const { job, alreadyQueued } = await syncQueue.enqueueSyncGmail({
    user_id: userId,
    workspace_id: connection.attachment_workspace_id,
  });

  return {
    job_id: job.id,
    status: alreadyQueued ? 'already_queued' : 'queued',
  };
}

export async function listGmailMessages(
  userId: string,
  query: ListGmailMessagesQueryDto,
  messagesRepo: GmailMessagesRepository = supabaseGmailMessagesRepository,
): Promise<GmailMessagesPageDto> {
  return messagesRepo.list(userId, query);
}

export async function getGmailMessageDetail(
  userId: string,
  messageId: string,
  messagesRepo: GmailMessagesRepository = supabaseGmailMessagesRepository,
): Promise<GmailMessageDetailDto> {
  const message = await messagesRepo.findById(userId, messageId);
  if (message === null) {
    throw new AppException(404, 'Pesan Gmail tidak ditemukan.');
  }
  return message;
}
