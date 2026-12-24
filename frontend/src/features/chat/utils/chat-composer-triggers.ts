import {
  fuzzyFilter,
  getTokens,
  type ComposerValue,
  type ContextItem,
  type Trigger,
} from '@mirayavandiepen/bricka';
import { listContextFiles } from '../api/listContextFiles';
import {
  attachedContextFileSchema,
  type AttachedContextFile,
  type ContextFileResource,
} from '../types/schema';
import { formatFileSize } from './chat-commands';

export interface SlashCommandPreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly prompt: string;
}

export const CHAT_SLASH_COMMANDS: readonly SlashCommandPreset[] = [
  {
    id: 'stok',
    label: 'stok',
    description: 'Cek stok menipis dan saran restock',
    prompt: 'Cek produk dengan stok menipis di workspace ini dan sarankan restock.',
  },
  {
    id: 'pembelian',
    label: 'pembelian',
    description: 'Buat draf catatan pembelian barang',
    prompt: 'Bantu buatkan draf catatan pembelian barang: ',
  },
  {
    id: 'penjualan',
    label: 'penjualan',
    description: 'Buat draf catatan penjualan',
    prompt: 'Bantu buatkan draf catatan penjualan: ',
  },
  {
    id: 'invoice',
    label: 'invoice',
    description: 'Buat draf invoice untuk pelanggan',
    prompt: 'Bantu buatkan draf invoice untuk pelanggan: ',
  },
  {
    id: 'tagihan',
    label: 'tagihan',
    description: 'Buat tindak lanjut tagihan jatuh tempo',
    prompt: 'Cek dan buatkan draf tindak lanjut tagihan yang jatuh tempo.',
  },
];

export function createSlashCommandTrigger(): Trigger {
  const items: ContextItem<SlashCommandPreset>[] = CHAT_SLASH_COMMANDS.map((cmd) => ({
    id: cmd.id,
    label: cmd.label,
    type: 'command',
    description: cmd.description,
    data: cmd,
  }));

  return {
    char: '/',
    label: 'Perintah Cepat',
    items,
    emptyMessage: 'Tidak ada perintah yang cocok.',
    onSelect: (item, composer) => {
      const preset = CHAT_SLASH_COMMANDS.find((cmd) => cmd.id === item.id);
      if (preset !== undefined) {
        composer.insertText(preset.prompt);
      }
      return false;
    },
  };
}

function toContextItem(file: ContextFileResource): ContextItem<AttachedContextFile> {
  const sizeLabel = formatFileSize(file.file_size);
  const typeLabel = file.source_type.toUpperCase();
  const payload: AttachedContextFile = {
    id: file.id,
    file_name: file.file_name,
    mime_type: file.mime_type,
    source_type: file.source_type,
    size_bytes: file.file_size,
  };
  return {
    id: file.id,
    label: file.file_name,
    type: 'file',
    description: sizeLabel !== '' ? `${typeLabel} (${sizeLabel})` : typeLabel,
    data: payload,
  };
}

export function createFileMentionTrigger(params: {
  readonly getWorkspaceId: () => string | null;
  readonly loadFiles?: typeof listContextFiles;
}): Trigger {
  let cachedWorkspaceId: string | null = null;
  let cachedItems: ContextItem<AttachedContextFile>[] | null = null;
  const loader = params.loadFiles ?? listContextFiles;

  return {
    char: '@',
    label: 'File Workspace',
    debounce: 150,
    emptyMessage: 'Belum ada file di workspace ini.',
    items: async ({ query, signal }) => {
      const workspaceId = params.getWorkspaceId();
      if (workspaceId === null) {
        return [];
      }
      if (cachedWorkspaceId !== workspaceId || cachedItems === null) {
        const res = await loader({ workspaceId, signal });
        if (signal.aborted || params.getWorkspaceId() !== workspaceId) {
          return [];
        }
        cachedWorkspaceId = workspaceId;
        cachedItems = res.items.map(toContextItem);
      }
      return fuzzyFilter(cachedItems, query);
    },
  };
}

export function extractMentionedContextFiles(
  value: ComposerValue,
): AttachedContextFile[] {
  const tokens = getTokens(value, '@');
  const files: AttachedContextFile[] = [];
  for (const token of tokens) {
    const parsed = attachedContextFileSchema.safeParse(token.data);
    if (parsed.success) {
      files.push(parsed.data);
    }
  }
  return files;
}

export function mergeUniqueContextFiles(
  first: readonly AttachedContextFile[],
  second: readonly AttachedContextFile[],
): AttachedContextFile[] {
  const seen = new Set<string>();
  const merged: AttachedContextFile[] = [];
  for (const file of [...first, ...second]) {
    if (seen.has(file.id)) {
      continue;
    }
    seen.add(file.id);
    merged.push(file);
  }
  return merged;
}
