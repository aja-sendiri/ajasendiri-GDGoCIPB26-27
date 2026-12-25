import { z } from 'zod';
import { GmailReconnectError } from './google-oauth.js';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GMAIL_TIMEOUT_MS = 15_000;
const MAX_BODY_CHARS = 20_000;
const MAX_SNIPPET_CHARS = 500;
const MAX_HEADER_CHARS = 500;
const MAX_PART_DEPTH = 10;
const DEFAULT_MAX_RESULTS = 25;
const MAX_RESULTS_CAP = 50;

const messageListSchema = z.object({
  messages: z.array(z.object({ id: z.string().min(1) })).optional(),
});

const headerSchema = z.object({
  name: z.string(),
  value: z.string(),
});

interface GmailMessagePartInput {
  readonly mimeType?: string | undefined;
  readonly filename?: string | undefined;
  readonly headers?: readonly { readonly name: string; readonly value: string }[] | undefined;
  readonly body?: { readonly attachmentId?: string | undefined; readonly data?: string | undefined; readonly size?: number | undefined } | undefined;
  readonly parts?: readonly GmailMessagePartInput[] | undefined;
}

const messagePartSchema: z.ZodType<GmailMessagePartInput> = z.lazy(() =>
  z.object({
    mimeType: z.string().optional(),
    filename: z.string().optional(),
    headers: z.array(headerSchema).optional(),
    body: z
      .object({
        attachmentId: z.string().optional(),
        data: z.string().optional(),
        size: z.number().int().nonnegative().optional(),
      })
      .optional(),
    parts: z.array(messagePartSchema).optional(),
  }),
);

const messageDetailSchema = z.object({
  id: z.string().min(1),
  threadId: z.string().optional(),
  historyId: z.string().optional(),
  internalDate: z.string().optional(),
  snippet: z.string().optional(),
  payload: messagePartSchema.optional(),
});

const attachmentResponseSchema = z.object({
  data: z.string(),
  size: z.number().int().nonnegative().optional(),
});

export interface ParsedGmailAttachment {
  readonly gmailAttachmentId: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSize: number;
}

export interface ParsedGmailMessage {
  readonly gmailMessageId: string;
  readonly gmailThreadId: string;
  readonly historyId: string | null;
  readonly sender: string;
  readonly subject: string;
  readonly snippet: string;
  readonly bodyText: string;
  readonly receivedAt: string;
  readonly attachments: readonly ParsedGmailAttachment[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

export function stripHtmlToPlainText(html: string, maxChars = MAX_BODY_CHARS): string {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const withoutDangerousBlocks = withoutComments
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript\s*>/gi, ' ')
    .replace(/<head\b[\s\S]*?<\/head\s*>/gi, ' ');
  const withLineBreaks = withoutDangerousBlocks
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|tr|li|h[1-6]|blockquote)>/gi, '\n');
  const withoutTags = withLineBreaks.replace(/<[^>]*>/g, '');
  const decoded = decodeHtmlEntities(withoutTags);
  const normalized = decoded
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return normalized.slice(0, Math.max(0, maxChars));
}

function normalizePlainText(text: string, maxChars = MAX_BODY_CHARS): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, Math.max(0, maxChars));
}

function decodeBase64Url(encoded: string): string {
  return Buffer.from(encoded, 'base64url').toString('utf8');
}

function readHeader(
  headers: readonly { readonly name: string; readonly value: string }[] | undefined,
  name: string,
): string {
  if (headers === undefined) return '';
  const target = name.toLowerCase();
  const found = headers.find((header) => header.name.toLowerCase() === target);
  return (found?.value ?? '').trim().slice(0, MAX_HEADER_CHARS);
}

function resolveReceivedAt(internalDate: string | undefined, dateHeader: string): string {
  if (internalDate !== undefined && /^\d+$/.test(internalDate)) {
    const ms = Number(internalDate);
    if (Number.isFinite(ms)) {
      const parsed = new Date(ms);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
  }
  if (dateHeader !== '') {
    const parsed = new Date(dateHeader);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function collectParts(
  part: GmailMessagePartInput | undefined,
  plainTexts: string[],
  htmlTexts: string[],
  attachments: ParsedGmailAttachment[],
  depth = 0,
): void {
  if (part === undefined || depth > MAX_PART_DEPTH) return;

  const mimeType = (part.mimeType ?? '').toLowerCase();
  const filename = (part.filename ?? '').trim();
  const attachmentId = part.body?.attachmentId?.trim() ?? '';

  if (filename !== '' && attachmentId !== '') {
    attachments.push({
      gmailAttachmentId: attachmentId,
      fileName: filename.slice(0, 255),
      mimeType: (mimeType || 'application/octet-stream').slice(0, 150),
      fileSize: part.body?.size ?? 0,
    });
  } else if (part.body?.data !== undefined && part.body.data !== '') {
    if (mimeType === 'text/plain' || mimeType === '') {
      plainTexts.push(decodeBase64Url(part.body.data));
    } else if (mimeType === 'text/html') {
      htmlTexts.push(decodeBase64Url(part.body.data));
    }
  }

  if (part.parts !== undefined) {
    for (const child of part.parts) {
      collectParts(child, plainTexts, htmlTexts, attachments, depth + 1);
    }
  }
}

export function parseGmailMessagePayload(raw: unknown): ParsedGmailMessage {
  const detail = messageDetailSchema.parse(raw);
  const plainTexts: string[] = [];
  const htmlTexts: string[] = [];
  const attachments: ParsedGmailAttachment[] = [];

  collectParts(detail.payload, plainTexts, htmlTexts, attachments);

  const plainBody = normalizePlainText(plainTexts.join('\n\n'));
  const bodyText =
    plainBody !== ''
      ? plainBody
      : stripHtmlToPlainText(htmlTexts.join('\n'));

  const headers = detail.payload?.headers;
  const sender = readHeader(headers, 'From');
  const subject = readHeader(headers, 'Subject');
  const dateHeader = readHeader(headers, 'Date');
  const snippet = decodeHtmlEntities(detail.snippet ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SNIPPET_CHARS);

  return {
    gmailMessageId: detail.id,
    gmailThreadId: detail.threadId ?? '',
    historyId: detail.historyId ?? null,
    sender,
    subject,
    snippet,
    bodyText,
    receivedAt: resolveReceivedAt(detail.internalDate, dateHeader),
    attachments,
  };
}

async function fetchGmailJson(url: string, accessToken: string): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(GMAIL_TIMEOUT_MS),
  });

  if (response.status === 401) {
    throw new GmailReconnectError();
  }
  if (response.status === 403) {
    const text = await response.text().catch(() => '');
    if (
      text.includes('insufficientPermissions') ||
      text.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')
    ) {
      throw new GmailReconnectError();
    }
    throw new Error('Gmail API access denied with status 403.');
  }
  if (!response.ok) {
    throw new Error(`Gmail API request failed with status ${response.status}.`);
  }

  return response.json();
}

export async function fetchGmailMessageIds(
  accessToken: string,
  maxResults = DEFAULT_MAX_RESULTS,
  query?: string,
): Promise<string[]> {
  const boundedMax = Math.min(Math.max(1, Math.trunc(maxResults)), MAX_RESULTS_CAP);
  const url = new URL(`${GMAIL_API_BASE}/messages`);
  url.searchParams.set('maxResults', String(boundedMax));
  if (query !== undefined && query.trim() !== '') {
    url.searchParams.set('q', query.trim());
  }

  const body = await fetchGmailJson(url.toString(), accessToken);
  const parsed = messageListSchema.parse(body);
  return (parsed.messages ?? []).map((item) => item.id);
}

export async function fetchGmailMessageDetail(
  accessToken: string,
  messageId: string,
): Promise<ParsedGmailMessage> {
  const url = `${GMAIL_API_BASE}/messages/${encodeURIComponent(messageId)}?format=full`;
  const body = await fetchGmailJson(url, accessToken);
  return parseGmailMessagePayload(body);
}

export async function fetchGmailAttachmentBytes(
  accessToken: string,
  messageId: string,
  attachmentId: string,
): Promise<Uint8Array> {
  const url = `${GMAIL_API_BASE}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`;
  const body = await fetchGmailJson(url, accessToken);
  const parsed = attachmentResponseSchema.parse(body);
  return new Uint8Array(Buffer.from(parsed.data, 'base64url'));
}
