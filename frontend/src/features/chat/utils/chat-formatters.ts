import { CHAT_AUTO_TITLE_MAX_LENGTH } from './chat-commands';
import type { ChatMessageResource, ConversationResource } from '../types/schema';

export type ConversationDateGroup = 'Hari Ini' | 'Kemarin' | 'Sebelumnya';

export interface GroupedConversations {
  readonly label: ConversationDateGroup;
  readonly items: readonly ConversationResource[];
}

export function truncateAutoTitle(
  text: string,
  maxLength = CHAT_AUTO_TITLE_MAX_LENGTH,
): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed === '') {
    return 'Percakapan baru';
  }
  if (collapsed.length <= maxLength) {
    return collapsed;
  }
  const suffix = '...';
  const budget = Math.max(1, maxLength - suffix.length);
  const sliced = collapsed.slice(0, budget);
  const lastSpaceIndex = sliced.lastIndexOf(' ');
  const cutoff = lastSpaceIndex >= Math.floor(budget * 0.6) ? lastSpaceIndex : budget;
  return `${sliced.slice(0, cutoff).trimEnd()}${suffix}`;
}

export function getConversationDisplayTitle(conversation: ConversationResource): string {
  const title = conversation.title?.trim() ?? '';
  return title !== '' ? title : 'Percakapan baru';
}

export function resolveFullChatTitle(
  conversation: ConversationResource,
  messages: readonly ChatMessageResource[],
): string {
  const displayTitle = getConversationDisplayTitle(conversation);
  const ellipsis = displayTitle.endsWith('...')
    ? '...'
    : displayTitle.endsWith('\u2026')
      ? '\u2026'
      : null;
  if (ellipsis === null) {
    return displayTitle;
  }
  const prefix = displayTitle.slice(0, -ellipsis.length).trimEnd();
  if (prefix === '') {
    return displayTitle;
  }
  const firstUserMessage = messages.find((message) => message.role === 'user');
  if (firstUserMessage === undefined) {
    return displayTitle;
  }
  const collapsed = firstUserMessage.content.replace(/\s+/g, ' ').trim();
  if (collapsed.length > displayTitle.length && collapsed.startsWith(prefix)) {
    return collapsed;
  }
  return displayTitle;
}

function getLocalDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateGroupLabel(
  isoDate: string,
  now: Date = new Date(),
): ConversationDateGroup {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'Sebelumnya';
  }
  const todayKey = getLocalDayKey(now);
  const targetKey = getLocalDayKey(parsed);
  if (targetKey === todayKey) {
    return 'Hari Ini';
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (targetKey === getLocalDayKey(yesterday)) {
    return 'Kemarin';
  }
  return 'Sebelumnya';
}

export function groupConversationsByDate(
  conversations: readonly ConversationResource[],
  now: Date = new Date(),
): readonly GroupedConversations[] {
  const buckets: Record<ConversationDateGroup, ConversationResource[]> = {
    'Hari Ini': [],
    Kemarin: [],
    Sebelumnya: [],
  };

  for (const conversation of conversations) {
    const label = getDateGroupLabel(conversation.updated_at, now);
    buckets[label].push(conversation);
  }

  const order: readonly ConversationDateGroup[] = ['Hari Ini', 'Kemarin', 'Sebelumnya'];
  return order
    .filter((label) => buckets[label].length > 0)
    .map((label) => ({ label, items: buckets[label] }));
}

export function formatMessageTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function formatLatencyMs(latencyMs: number | null): string | null {
  if (latencyMs === null || !Number.isFinite(latencyMs) || latencyMs < 0) {
    return null;
  }
  if (latencyMs < 1000) {
    return `${Math.round(latencyMs)} ms`;
  }
  return `${(latencyMs / 1000).toFixed(1).replace('.', ',')} dtk`;
}

export function getDayDividerKey(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'unknown';
  }
  return getLocalDayKey(parsed);
}

export function formatDayDividerLabel(
  isoDate: string,
  now: Date = new Date(),
): string {
  const group = getDateGroupLabel(isoDate, now);
  if (group === 'Hari Ini' || group === 'Kemarin') {
    return group;
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return 'Sebelumnya';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: parsed.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(parsed);
}

export function getTimeGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 11) {
    return 'Hai, selamat pagi';
  }
  if (hour >= 11 && hour < 15) {
    return 'Hai, selamat siang';
  }
  if (hour >= 15 && hour < 18) {
    return 'Hai, selamat sore';
  }
  return 'Hai, selamat malam';
}
