import { env } from '../config/env.js';

export interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export interface SendTelegramMessageParams {
  chatId: string;
  text: string;
  inlineKeyboard?: TelegramInlineButton[][] | undefined;
}

export interface TelegramSendResult {
  ok: boolean;
  messageId?: string | undefined;
  error?: string | undefined;
}

export async function sendTelegramMessage(
  params: SendTelegramMessageParams,
): Promise<TelegramSendResult> {
  if (!env.TELEGRAM_BOT_TOKEN) {
    return {
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN is not configured.',
    };
  }

  const endpoint = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;

  const body: Record<string, unknown> = {
    chat_id: params.chatId,
    text: params.text,
    parse_mode: 'HTML',
  };

  if (params.inlineKeyboard && params.inlineKeyboard.length > 0) {
    body.reply_markup = {
      inline_keyboard: params.inlineKeyboard,
    };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number };
  };

  if (!response.ok || !data.ok) {
    return {
      ok: false,
      error: data.description ?? `Telegram API returned ${response.status}`,
    };
  }

  return {
    ok: true,
    messageId: data.result?.message_id !== undefined ? String(data.result.message_id) : undefined,
  };
}
