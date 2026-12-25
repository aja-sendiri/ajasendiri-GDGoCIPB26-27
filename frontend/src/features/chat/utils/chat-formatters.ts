import {
  CHAT_AUTO_TITLE_MAX_LENGTH,
  CHAT_AUTO_TITLE_MAX_WORDS,
} from './chat-commands';
import type { ChatMessageResource, ConversationResource } from '../types/schema';

export type ConversationDateGroup = string;

export interface GroupedConversations {
  readonly label: string;
  readonly items: readonly ConversationResource[];
}

export function truncateAutoTitle(
  text: string,
  maxLength = CHAT_AUTO_TITLE_MAX_LENGTH,
  maxWords = CHAT_AUTO_TITLE_MAX_WORDS,
): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed === '') {
    return 'Percakapan baru';
  }
  const words = collapsed.split(' ');
  const wordLimited =
    words.length > maxWords ? words.slice(0, maxWords).join(' ') : collapsed;
  if (wordLimited.length <= maxLength) {
    return wordLimited;
  }
  const suffix = '...';
  const budget = Math.max(1, maxLength - suffix.length);
  const sliced = wordLimited.slice(0, budget);
  const lastSpaceIndex = sliced.lastIndexOf(' ');
  const cutoff = lastSpaceIndex >= Math.floor(budget * 0.6) ? lastSpaceIndex : budget;
  return `${sliced.slice(0, cutoff).trimEnd()}${suffix}`;
}

export function getConversationDisplayTitle(conversation: ConversationResource): string {
  const title = conversation.title?.trim() ?? '';
  return title !== '' ? title : 'Percakapan baru';
}

export function formatConversationTranscript(
  conversation: ConversationResource,
  messages: readonly ChatMessageResource[],
): string {
  const entries = messages
    .filter(
      (message) =>
        (message.role === 'user' || message.role === 'assistant') &&
        message.content.trim() !== '',
    )
    .map((message) => {
      const speaker = message.role === 'user' ? 'Anda' : 'Artha';
      return `${speaker}: ${message.content.trim()}`;
    });

  if (entries.length === 0) {
    return getConversationDisplayTitle(conversation);
  }

  return entries.join('\n\n');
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

const DATE_GROUP_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function getDateGroupLabel(
  isoDate: string,
  now: Date = new Date(),
): string {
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
  return DATE_GROUP_FORMATTER.format(parsed);
}

export function groupConversationsByDate(
  conversations: readonly ConversationResource[],
  now: Date = new Date(),
): readonly GroupedConversations[] {
  const buckets = new Map<
    string,
    { label: string; items: ConversationResource[]; sortTime: number }
  >();

  for (const conversation of conversations) {
    const label = getDateGroupLabel(conversation.updated_at, now);
    const parsedTime = Date.parse(conversation.updated_at);
    const sortTime =
      label === 'Hari Ini'
        ? Number.MAX_SAFE_INTEGER
        : label === 'Kemarin'
          ? Number.MAX_SAFE_INTEGER - 1
          : Number.isNaN(parsedTime)
            ? -1
            : parsedTime;

    const existing = buckets.get(label);
    if (existing !== undefined) {
      existing.items.push(conversation);
      if (sortTime > existing.sortTime) {
        existing.sortTime = sortTime;
      }
    } else {
      buckets.set(label, { label, items: [conversation], sortTime });
    }
  }

  return Array.from(buckets.values())
    .sort((left, right) => right.sortTime - left.sortTime)
    .map(({ label, items }) => ({ label, items }));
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

export function formatRelativeMessageTime(
  isoDate: string,
  now: Date = new Date(),
): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const diffSeconds = Math.max(
    0,
    Math.floor((now.getTime() - parsed.getTime()) / 1000),
  );
  if (diffSeconds < 60) {
    return 'Baru saja';
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} mnt lalu`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hr lalu`;
}

export function formatFullMessageDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function formatLatencyMs(latencyMs: number | null): string | null {
  if (latencyMs === null || !Number.isFinite(latencyMs) || latencyMs < 0) return null;
  if (latencyMs < 1000) return `${Math.round(latencyMs)} ms`;
  if (latencyMs < 60_000) {
    const seconds = Math.round(latencyMs / 100) / 10;
    return seconds >= 60 ? '1 menit' : `${seconds.toFixed(1).replace('.', ',')} detik`;
  }
  const total = Math.round(latencyMs / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours > 0 ? `${hours} jam` : '', minutes > 0 ? `${minutes} menit` : '', seconds > 0 ? `${seconds} detik` : '']
    .filter(Boolean)
    .join(' ');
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

export interface ChatTurnItem {
  readonly turnId: string;
  readonly turnNumber: number;
  readonly prompt: string;
  readonly replyPreview: string;
  readonly createdAt: string;
}

export interface TurnViewportPosition {
  readonly turnId: string;
  readonly offsetTop: number;
}

export function resolveActiveTurnId(
  positions: readonly TurnViewportPosition[],
  isAtBottom: boolean,
): string | null {
  if (positions.length === 0) {
    return null;
  }
  if (isAtBottom) {
    return positions[positions.length - 1]?.turnId ?? null;
  }
  let closestId = positions[0]?.turnId ?? null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const position of positions) {
    const distance = Math.abs(position.offsetTop - 24);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestId = position.turnId;
    }
  }
  return closestId;
}

function stripMarkdownPreview(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildConversationTurns(
  messages: readonly ChatMessageResource[],
): ChatTurnItem[] {
  const turns: ChatTurnItem[] = [];
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (message === undefined || message.role !== 'user') {
      continue;
    }
    let replyPreview = 'Menunggu balasan asisten...';
    for (let next = index + 1; next < messages.length; next += 1) {
      const candidate = messages[next];
      if (candidate === undefined) {
        continue;
      }
      if (candidate.role === 'user') {
        break;
      }
      if (candidate.role === 'assistant' && candidate.content.trim() !== '') {
        replyPreview = stripMarkdownPreview(candidate.content);
        break;
      }
    }
    turns.push({
      turnId: message.id,
      turnNumber: turns.length + 1,
      prompt: message.content.trim(),
      replyPreview,
      createdAt: message.created_at,
    });
  }
  return turns;
}
