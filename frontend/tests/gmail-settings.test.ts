import { describe, expect, test } from 'bun:test';
import { buildGmailMessagesQueryString } from '@/features/settings/api/gmail-api';
import {
  formatAttachmentSize,
  getExtractionStatusLabel,
  getExtractionStatusVariant,
} from '@/features/settings/components/gmail-format';
import {
  isGmailMessageDetail,
  isGmailMessagesList,
  isGmailStatus,
  isGmailSyncResponse,
} from '@/features/settings/types/schema';

const WS_ID = '30000000-0000-4000-8000-000000000001';
const MSG_ID = '40000000-0000-4000-8000-000000000001';

describe('gmail settings schemas', () => {
  test('validates GmailStatus with reconnect, readonly, workspace, and sync fields', () => {
    const legacy = {
      available: true,
      email: 'toko@example.com',
    };
    expect(isGmailStatus(legacy)).toBe(true);

    const reconnectStatus = {
      available: true,
      email: 'toko@example.com',
      can_read_inbox: false,
      needs_reconnect: true,
      granted_scopes: ['https://www.googleapis.com/auth/gmail.send'],
      attachment_workspace_id: null,
      sync_enabled: false,
      last_synced_at: null,
      last_sync_error: 'Izin baca kotak masuk belum aktif.',
    };
    expect(isGmailStatus(reconnectStatus)).toBe(true);

    const fullStatus = {
      available: true,
      email: 'toko@example.com',
      can_read_inbox: true,
      needs_reconnect: false,
      granted_scopes: [
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/gmail.readonly',
      ],
      attachment_workspace_id: WS_ID,
      sync_enabled: true,
      last_synced_at: '2026-12-25T01:00:00.000Z',
      last_sync_error: null,
    };
    expect(isGmailStatus(fullStatus)).toBe(true);
    expect(isGmailStatus({ available: 'yes', email: null })).toBe(false);
  });

  test('validates sync response, messages pagination list, and message detail', () => {
    expect(isGmailSyncResponse({ job_id: 'job-1', status: 'queued' })).toBe(true);
    expect(isGmailSyncResponse({ job_id: 'job-1', status: 'already_queued' })).toBe(true);
    expect(isGmailSyncResponse({ job_id: '', status: 'queued' })).toBe(false);

    const summary = {
      id: MSG_ID,
      gmail_message_id: 'gm-1',
      gmail_thread_id: 'th-1',
      sender: 'supplier@example.com',
      subject: 'Invoice Kopi',
      snippet: 'Terlampir invoice bulan ini',
      received_at: '2026-12-25T00:00:00.000Z',
      has_attachments: true,
      created_at: '2026-12-25T00:01:00.000Z',
    };

    expect(
      isGmailMessagesList({
        items: [summary],
        meta: { total: 12, limit: 10, offset: 0 },
      }),
    ).toBe(true);
    expect(
      isGmailMessagesList({
        items: [summary],
        meta: { total: -1, limit: 10, offset: 0 },
      }),
    ).toBe(false);

    expect(
      isGmailMessageDetail({
        ...summary,
        body_text: 'Halo, berikut tagihan kopi.',
        attachments: [
          {
            id: 'att-1',
            gmail_attachment_id: 'ga-1',
            file_name: 'invoice.pdf',
            mime_type: 'application/pdf',
            file_size: 2048,
            context_file_id: 'ctx-1',
            extraction_status: 'extracted',
            created_at: '2026-12-25T00:01:00.000Z',
          },
        ],
      }),
    ).toBe(true);
    expect(isGmailMessageDetail({ ...summary, body_text: 'x', attachments: 'bad' })).toBe(false);
  });
});

describe('gmail query builder and formatters', () => {
  test('builds query string omitting blank q and false attachment filter', () => {
    expect(buildGmailMessagesQueryString({ limit: 10, offset: 20, q: '   ' })).toBe(
      'limit=10&offset=20',
    );
    expect(
      buildGmailMessagesQueryString({
        limit: 10,
        offset: 0,
        q: 'invoice',
        hasAttachments: true,
      }),
    ).toBe('limit=10&offset=0&q=invoice&has_attachments=true');
  });

  test('formats attachment sizes and extraction status labels/variants', () => {
    expect(formatAttachmentSize(512)).toBe('512 B');
    expect(formatAttachmentSize(2048)).toBe('2.0 KB');
    expect(formatAttachmentSize(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(getExtractionStatusLabel('extracted')).toBe('Terekstrak');
    expect(getExtractionStatusVariant('extracted')).toBe('default');
    expect(getExtractionStatusLabel('failed')).toBe('Gagal');
    expect(getExtractionStatusVariant('failed')).toBe('destructive');
  });
});
