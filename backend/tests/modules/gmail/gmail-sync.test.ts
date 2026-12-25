import { describe, expect, test } from 'bun:test';
import {
  createContextAttachmentExtractor,
  createSyncGmailJobHandler,
  sanitizeGmailSyncError,
} from '../../../src/jobs/handlers/sync-gmail.js';
import type {
  ExistingGmailAttachmentRecord,
  GmailSyncApiClient,
  SyncGmailConnectionRecord,
  SyncGmailRepository,
  UpsertGmailAttachmentInput,
  UpsertGmailMessageInput,
} from '../../../src/jobs/handlers/sync-gmail.dto.js';
import type { JobRecord } from '../../../src/jobs/job-queue.dto.js';
import {
  parseGmailMessagePayload,
  stripHtmlToPlainText,
} from '../../../src/lib/gmail-api.js';
import {
  GMAIL_READONLY_SCOPE,
  GMAIL_SEND_SCOPE,
  GmailReconnectError,
} from '../../../src/lib/google-oauth.js';
import type { ContextFileRowDto, ContextsRepository } from '../../../src/modules/contexts/contexts.dto.js';
import type {
  GmailConnectionDto,
  GmailMessageDetailDto,
  GmailMessagesRepository,
  GmailRepository,
  GmailSyncQueue,
} from '../../../src/modules/gmail/gmail.dto.js';
import {
  getGmailMessageDetail,
  listGmailMessages,
  triggerGmailSync,
  updateGmailSettings,
} from '../../../src/modules/gmail/gmail.service.js';

const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';
const WS_A = '30000000-0000-4000-8000-000000000001';
const WS_B = '30000000-0000-4000-8000-000000000002';
const MSG_ID_A = '40000000-0000-4000-8000-000000000001';

function makeJob(userId: string): JobRecord {
  return {
    id: 'job-sync-1',
    job_type: 'sync_gmail',
    workspace_id: WS_A,
    payload: { user_id: userId, workspace_id: WS_A },
    idempotency_key: `sync_gmail:${userId}:1`,
    status: 'running',
    attempts: 1,
    max_attempts: 3,
    run_after: '2026-12-25T00:00:00.000Z',
    locked_at: '2026-12-25T00:00:00.000Z',
    locked_until: '2026-12-25T00:01:00.000Z',
    worker_id: 'w-1',
    last_error: null,
    created_at: '2026-12-25T00:00:00.000Z',
    updated_at: '2026-12-25T00:00:00.000Z',
  };
}

function makeConnection(overrides: Partial<GmailConnectionDto> = {}): GmailConnectionDto {
  return {
    email: 'toko@example.com',
    refresh_token_encrypted: 'encrypted',
    granted_scopes: [GMAIL_SEND_SCOPE, GMAIL_READONLY_SCOPE],
    attachment_workspace_id: WS_A,
    sync_enabled: true,
    last_synced_at: null,
    last_history_id: null,
    last_sync_error: null,
    needs_reconnect: false,
    ...overrides,
  };
}

describe('gmail html parser & error sanitizer', () => {
  test('strips scripts, styles, tags, and decodes entities', () => {
    const html =
      '<html><head><style>.x{color:red}</style></head><body><script>alert(1)</script><p>Halo &amp; selamat <b>pagi</b><br>Total: &lt;Rp 100.000&gt;</p></body></html>';
    const text = stripHtmlToPlainText(html);
    expect(text).toBe('Halo & selamat pagi\nTotal: <Rp 100.000>');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('color:red');
  });

  test('parses multipart message detail with attachments and caps body at 20k chars', () => {
    const longHtml = `<p>${'A'.repeat(25_000)}</p>`;
    const parsed = parseGmailMessagePayload({
      id: 'gm-1',
      threadId: 'th-1',
      historyId: '100',
      internalDate: String(Date.UTC(2026, 11, 25, 1, 0, 0)),
      snippet: 'Invoice &amp; PO',
      payload: {
        mimeType: 'multipart/mixed',
        headers: [
          { name: 'From', value: 'Supplier <sup@example.com>' },
          { name: 'Subject', value: 'Invoice #1' },
        ],
        parts: [
          {
            mimeType: 'text/html',
            body: { data: Buffer.from(longHtml).toString('base64url') },
          },
          {
            mimeType: 'application/pdf',
            filename: 'invoice.pdf',
            body: { attachmentId: 'att-1', size: 123 },
          },
        ],
      },
    });
    expect(parsed.bodyText.length).toBe(20_000);
    expect(parsed.snippet).toBe('Invoice & PO');
    expect(parsed.attachments).toEqual([
      {
        gmailAttachmentId: 'att-1',
        fileName: 'invoice.pdf',
        mimeType: 'application/pdf',
        fileSize: 123,
      },
    ]);
  });

  test('sanitizes URLs, tokens, and secrets from last_sync_error', () => {
    const raw =
      'Request failed https://secret.example/x?token=abc Bearer eyJhbGciOiJIUzI1NiJ9.aaa.bbb\nstack trace';
    const sanitized = sanitizeGmailSyncError(new Error(raw));
    expect(sanitized).not.toContain('eyJ');
    expect(sanitized).not.toContain('secret.example');
    expect(sanitized).not.toContain('stack trace');
    expect(sanitizeGmailSyncError(new GmailReconnectError())).toContain('Hubungkan ulang Gmail');
  });
});

describe('gmail settings, sync trigger & message isolation', () => {
  test('validates workspace ownership on PATCH settings', async () => {
    const store = new Map<string, GmailConnectionDto>([[USER_A, makeConnection()]]);
    const repo: GmailRepository = {
      find: async (uid) => store.get(uid) ?? null,
      save: async (uid, conn) => void store.set(uid, conn),
      updateSettings: async (uid, settings) => {
        const cur = store.get(uid);
        if (cur === undefined) return null;
        const next = { ...cur, ...settings };
        store.set(uid, next);
        return next;
      },
      remove: async (uid) => void store.delete(uid),
    };
    const checker = {
      existsForOwner: async (workspaceId: string, userId: string) =>
        workspaceId === WS_A && userId === USER_A,
    };

    await expect(
      updateGmailSettings(USER_A, { attachment_workspace_id: WS_B }, repo, checker),
    ).rejects.toThrow('Workspace tidak ditemukan');

    const updated = await updateGmailSettings(
      USER_A,
      { attachment_workspace_id: WS_A, sync_enabled: true },
      repo,
      checker,
    );
    expect(updated.attachment_workspace_id).toBe(WS_A);
    expect(updated.sync_enabled).toBe(true);
  });

  test('deduplicates sync_gmail job enqueue and blocks reconnect-needed users', async () => {
    let calls = 0;
    const store = new Map<string, GmailConnectionDto>([[USER_A, makeConnection()]]);
    const repo: GmailRepository = {
      find: async (uid) => store.get(uid) ?? null,
      save: async (uid, conn) => void store.set(uid, conn),
      updateSettings: async () => null,
      remove: async () => {},
    };
    const queue: GmailSyncQueue = {
      async enqueueSyncGmail() {
        calls += 1;
        return { job: makeJob(USER_A), alreadyQueued: calls > 1 };
      },
    };

    const first = await triggerGmailSync(USER_A, repo, queue);
    const second = await triggerGmailSync(USER_A, repo, queue);
    expect(first).toEqual({ job_id: 'job-sync-1', status: 'queued' });
    expect(second).toEqual({ job_id: 'job-sync-1', status: 'already_queued' });

    store.set(USER_A, makeConnection({ granted_scopes: [GMAIL_SEND_SCOPE], needs_reconnect: true }));
    await expect(triggerGmailSync(USER_A, repo, queue)).rejects.toThrow('dihubungkan ulang');
  });

  test('isolates list and detail gmail messages per user_id', async () => {
    const records: Array<GmailMessageDetailDto & { user_id: string }> = [
      {
        id: MSG_ID_A,
        user_id: USER_A,
        gmail_message_id: 'gm-a',
        gmail_thread_id: 'th-a',
        sender: 'a@example.com',
        subject: 'Invoice A',
        snippet: 'Detail A',
        body_text: 'Body A',
        received_at: '2026-12-25T00:00:00.000Z',
        has_attachments: false,
        created_at: '2026-12-25T00:00:00.000Z',
        attachments: [],
      },
    ];
    const msgRepo: GmailMessagesRepository = {
      async list(userId, query) {
        const filtered = records.filter((row) => row.user_id === userId);
        return { items: filtered, total: filtered.length, limit: query.limit, offset: query.offset };
      },
      async findById(userId, id) {
        return records.find((row) => row.user_id === userId && row.id === id) ?? null;
      },
    };

    expect((await listGmailMessages(USER_A, { limit: 20, offset: 0 }, msgRepo)).total).toBe(1);
    expect((await listGmailMessages(USER_B, { limit: 20, offset: 0 }, msgRepo)).total).toBe(0);
    await expect(getGmailMessageDetail(USER_B, MSG_ID_A, msgRepo)).rejects.toThrow(
      'Pesan Gmail tidak ditemukan',
    );
  });
});

describe('sync_gmail worker handler & attachment extraction', () => {
  test('validates magic bytes and skips spoofed files while deduplicating valid files', async () => {
    const stored: ContextFileRowDto[] = [];
    const contextsRepo: ContextsRepository = {
      list: async () => stored,
      findById: async (id) => stored.find((item) => item.id === id) ?? null,
      findDuplicateByHash: async (hash) => stored.find((item) => item.content_hash === hash) ?? null,
      create: async (input) => {
        const row: ContextFileRowDto = {
          id: `ctx-${stored.length + 1}`,
          ...input,
          created_at: '2026-12-25T00:00:00.000Z',
          updated_at: '2026-12-25T00:00:00.000Z',
        };
        stored.push(row);
        return row;
      },
      deleteById: async () => false,
      uploadToStorage: async () => {},
      removeFromStorage: async () => {},
      recordAuditLog: async () => {},
    };
    const extractor = createContextAttachmentExtractor(contextsRepo);

    const fakePdf = new TextEncoder().encode('not-a-pdf');
    expect(
      await extractor(
        { gmailAttachmentId: 'a1', fileName: 'spoof.pdf', mimeType: 'application/pdf', fileSize: fakePdf.length },
        fakePdf,
        USER_A,
        WS_A,
      ),
    ).toEqual({ contextFileId: null, status: 'skipped' });

    const validTxt = new TextEncoder().encode('Daftar harga kopi');
    const first = await extractor(
      { gmailAttachmentId: 'a2', fileName: 'harga.txt', mimeType: 'text/plain', fileSize: validTxt.length },
      validTxt,
      USER_A,
      WS_A,
    );
    const second = await extractor(
      { gmailAttachmentId: 'a3', fileName: 'harga-copy.txt', mimeType: 'text/plain', fileSize: validTxt.length },
      validTxt,
      USER_A,
      WS_A,
    );
    expect(first).toEqual({ contextFileId: 'ctx-1', status: 'extracted' });
    expect(second).toEqual({ contextFileId: 'ctx-1', status: 'extracted' });
    expect(stored.length).toBe(1);
  });

  test('marks reconnect required on GmailReconnectError and skips failing attachments safely', async () => {
    const messages: UpsertGmailMessageInput[] = [];
    const attachments: UpsertGmailAttachmentInput[] = [];
    let reconnectMsg: string | null = null;
    let successAt: string | null = null;

    const conn: SyncGmailConnectionRecord = {
      user_id: USER_A,
      email: 'toko@example.com',
      refresh_token_encrypted: 'enc',
      granted_scopes: [GMAIL_SEND_SCOPE, GMAIL_READONLY_SCOPE],
      attachment_workspace_id: WS_A,
      sync_enabled: true,
      last_history_id: null,
      needs_reconnect: false,
    };

    const repo: SyncGmailRepository = {
      findConnection: async () => conn,
      markSyncSuccess: async (_uid, at) => void (successAt = at),
      markSyncError: async () => {},
      markReconnectRequired: async (_uid, msg) => void (reconnectMsg = msg),
      upsertMessage: async (input) => {
        messages.push(input);
        return MSG_ID_A;
      },
      findAttachment: async (): Promise<ExistingGmailAttachmentRecord | null> => null,
      upsertAttachment: async (input) => void attachments.push(input),
      updateProgress: async () => {},
      listEligibleUsers: async () => [],
    };

    const gmail: GmailSyncApiClient = {
      refreshAccessToken: async () => 'access',
      fetchMessageIds: async () => ['gm-1'],
      fetchMessageDetail: async () => ({
        gmailMessageId: 'gm-1',
        gmailThreadId: 'th-1',
        historyId: '42',
        sender: 'sup@example.com',
        subject: 'PO',
        snippet: 'Lampiran',
        bodyText: 'Halo',
        receivedAt: '2026-12-25T00:00:00.000Z',
        attachments: [
          { gmailAttachmentId: 'att-fail', fileName: 'a.pdf', mimeType: 'application/pdf', fileSize: 10 },
        ],
      }),
      fetchAttachmentBytes: async () => {
        throw new Error('attachment download error');
      },
    };

    const handler = createSyncGmailJobHandler({
      repo,
      gmail,
      decryptToken: () => 'plain',
    });
    await handler({ job: makeJob(USER_A), workerId: 'w-1', signal: new AbortController().signal });
    expect(messages.length).toBe(1);
    expect(attachments[0]?.extraction_status).toBe('failed');
    expect(successAt).not.toBeNull();

    const reconnectHandler = createSyncGmailJobHandler({
      repo,
      gmail: {
        ...gmail,
        refreshAccessToken: async () => {
          throw new GmailReconnectError();
        },
      },
      decryptToken: () => 'plain',
    });
    await reconnectHandler({
      job: makeJob(USER_A),
      workerId: 'w-1',
      signal: new AbortController().signal,
    });
    expect(reconnectMsg).toContain('Hubungkan ulang Gmail');
  });

  test('rolls back uploaded storage and keeps original error when create fails', async () => {
    const removed: string[] = [];
    const contextsRepo: ContextsRepository = {
      list: async () => [],
      findById: async () => null,
      findDuplicateByHash: async () => null,
      create: async () => {
        throw new Error('db insert boom');
      },
      deleteById: async () => false,
      uploadToStorage: async () => {},
      removeFromStorage: async (path) => {
        removed.push(path);
        throw new Error('cleanup failure');
      },
      recordAuditLog: async () => {},
    };
    const extractor = createContextAttachmentExtractor(contextsRepo);
    const validTxt = new TextEncoder().encode('Data nota');
    await expect(
      extractor(
        { gmailAttachmentId: 'a-rb', fileName: 'nota.txt', mimeType: 'text/plain', fileSize: validTxt.length },
        validTxt,
        USER_A,
        WS_A,
      ),
    ).rejects.toThrow('db insert boom');
    expect(removed.length).toBe(1);
  });

  test('does not record last_sync_error when aborted by shutdown signal', async () => {
    const syncErrors: string[] = [];
    const controller = new AbortController();
    const conn: SyncGmailConnectionRecord = {
      user_id: USER_A,
      email: 'toko@example.com',
      refresh_token_encrypted: 'enc',
      granted_scopes: [GMAIL_SEND_SCOPE, GMAIL_READONLY_SCOPE],
      attachment_workspace_id: null,
      sync_enabled: true,
      last_history_id: null,
      needs_reconnect: false,
    };
    const repo: SyncGmailRepository = {
      findConnection: async () => conn,
      markSyncSuccess: async () => {},
      markSyncError: async (_uid, msg) => void syncErrors.push(msg),
      markReconnectRequired: async () => {},
      upsertMessage: async () => MSG_ID_A,
      findAttachment: async () => null,
      upsertAttachment: async () => {},
      updateProgress: async () => {},
      listEligibleUsers: async () => [],
    };
    const handler = createSyncGmailJobHandler({
      repo,
      gmail: {
        refreshAccessToken: async () => {
          controller.abort(new Error('shutdown'));
          throw new Error('aborted during refresh');
        },
        fetchMessageIds: async () => [],
        fetchMessageDetail: async () => {
          throw new Error('unreachable');
        },
        fetchAttachmentBytes: async () => new Uint8Array(),
      },
      decryptToken: () => 'plain',
    });

    await expect(
      handler({ job: makeJob(USER_A), workerId: 'w-1', signal: controller.signal }),
    ).rejects.toThrow('aborted during refresh');
    expect(syncErrors).toEqual([]);
  });
});
