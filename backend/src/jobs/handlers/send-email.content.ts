import { extractDraftItems } from './execute-draft-actions.js';
import type { ContactEmailContext } from './send-email.dto.js';

const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 10_000;

export interface EmailContent {
  readonly subject: string;
  readonly text: string;
}

function readText(record: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

function readNumber(record: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
}

function formatItemLines(payload: Record<string, unknown>): string[] {
  return extractDraftItems(payload).flatMap((item) => {
    const name = readText(item, 'name', 'product_name', 'sku');
    const qty = readNumber(item, 'qty', 'quantity');
    if (name === null || qty === null) return [];
    const unit = readText(item, 'unit');
    const price = readNumber(item, 'unit_price', 'price');
    return [
      `- ${name}: ${formatNumber(qty)}${unit === null ? '' : ` ${unit}`}${price === null ? '' : ` x Rp${formatNumber(price)}`}`,
    ];
  });
}

function buildTemplate(context: ContactEmailContext): EmailContent | null {
  const { payload, workspace_name: shop, total_amount: total } = context;
  const greeting = `Halo ${context.contact_name ?? 'Bapak/Ibu'},`;
  const closing = `Terima kasih,\n${shop}`;
  const message = readText(payload, 'message');

  if (context.action_type === 'followup_message') {
    return message === null ? null : { subject: `Pesan dari ${shop}`, text: message };
  }

  const isOrder = context.action_type === 'purchase_order_draft';
  const items = formatItemLines(payload);
  if (items.length !== extractDraftItems(payload).length || (items.length === 0 && (isOrder || total === null))) {
    return null;
  }

  const reference = readText(payload, 'reference_no');
  const dueDate = readText(payload, 'due_date');
  const details = [
    ...items,
    ...(total === null ? [] : [`Total: Rp${formatNumber(total)}`]),
    ...(dueDate === null ? [] : [`Jatuh tempo: ${dueDate}`]),
  ].join('\n');
  const suffix = `${reference === null ? '' : ` ${reference}`} dari ${shop}`;

  return isOrder
    ? {
        subject: `Pesanan barang${suffix}`,
        text: `${greeting}\n\nKami ingin memesan barang berikut:\n\n${details}\n\nMohon konfirmasi ketersediaan barang dan jadwal pengirimannya.\n\n${closing}`,
      }
    : {
        subject: `Tagihan${suffix}`,
        text: `${greeting}\n\nBerikut rincian tagihan Anda:\n\n${details}\n\nMohon konfirmasi setelah pembayaran dilakukan.\n\n${closing}`,
      };
}

export function buildContactEmail(context: ContactEmailContext): EmailContent | null {
  const customText = readText(context.payload, 'email_body');
  const template = buildTemplate(context);
  const text = customText ?? template?.text;
  if (text === undefined) return null;

  const subject =
    readText(context.payload, 'email_subject') ??
    template?.subject ??
    `Pesan dari ${context.workspace_name}`;
  return {
    subject: subject.replace(/\s+/g, ' ').slice(0, MAX_SUBJECT_LENGTH),
    text: text.slice(0, MAX_BODY_LENGTH),
  };
}
