import { createElement } from 'react';
import {
  fuzzyFilter,
  getTokens,
  type ComposerValue,
  type ContextItem,
  type Trigger,
} from '@mirayavandiepen/bricka';
import { z } from 'zod';
import {
  MAX_SKILLS_PER_MESSAGE,
  SkillIcon,
  listSkills,
  skillIconSchema,
  type SkillIconName,
  type SkillResource,
} from '@/features/skills';
import { listContextFiles } from '../api/listContextFiles';
import { FileTypeIcon } from '../components/file-type-icon';
import {
  attachedContextFileSchema,
  type AttachedContextFile,
  type ContextFileResource,
} from '../types/schema';
import { formatFileSize } from './chat-commands';

const skillTokenDataSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  icon: skillIconSchema,
  is_builtin: z.boolean(),
});

export type SkillTokenData = z.infer<typeof skillTokenDataSchema>;

function toSkillContextItem(skill: SkillResource): ContextItem<SkillTokenData> {
  return {
    id: skill.id,
    label: skill.slug,
    type: 'skill',
    description: skill.description !== '' ? skill.description : skill.name,
    group: skill.is_builtin ? 'Bawaan' : 'Kustom',
    keywords: [skill.name, skill.slug, skill.description],
    text: `/${skill.slug}`,
    icon: createElement(SkillIcon, { name: skill.icon, className: 'size-3.5' }),
    data: {
      id: skill.id,
      slug: skill.slug,
      name: skill.name,
      icon: skill.icon,
      is_builtin: skill.is_builtin,
    },
  };
}

function readSkillIcon(item: ContextItem): SkillIconName {
  const parsed = skillTokenDataSchema.safeParse(item.data);
  return parsed.success ? parsed.data.icon : 'sparkles';
}

export function createSlashCommandTrigger(params: {
  readonly getWorkspaceId: () => string | null;
  readonly loadSkills?: typeof listSkills;
}): Trigger {
  let cachedWorkspaceId: string | null = null;
  let cachedItems: ContextItem<SkillTokenData>[] | null = null;
  const loader = params.loadSkills ?? listSkills;

  return {
    char: '/',
    label: 'Skills',
    debounce: 100,
    emptyMessage: 'Belum ada skill aktif di workspace ini.',
    items: async ({ query, signal }) => {
      const workspaceId = params.getWorkspaceId();
      if (workspaceId === null) {
        return [];
      }
      if (cachedWorkspaceId !== workspaceId || cachedItems === null) {
        try {
          const res = await loader({ workspaceId, enabled: true, signal });
          if (signal.aborted || params.getWorkspaceId() !== workspaceId) {
            return [];
          }
          cachedWorkspaceId = workspaceId;
          cachedItems = res.items.map(toSkillContextItem);
        } catch {
          return [];
        }
      }
      return fuzzyFilter(cachedItems, query);
    },
    renderItem: (item) =>
      createElement(
        'div',
        { className: 'flex min-w-0 flex-1 items-center gap-2.5' },
        createElement(
          'span',
          { className: 'bricka-option-icon' },
          createElement(SkillIcon, {
            name: readSkillIcon(item),
            className: 'size-3.5',
          }),
        ),
        createElement(
          'div',
          { className: 'flex min-w-0 flex-1 items-center justify-between gap-3' },
          createElement(
            'span',
            { className: 'bricka-option-label max-w-[50%] shrink-0 truncate font-medium' },
            `/${item.label}`,
          ),
          item.description !== undefined && item.description !== ''
            ? createElement(
                'span',
                { className: 'bricka-option-description min-w-0 flex-1 truncate text-right text-xs' },
                item.description,
              )
            : null,
        ),
      ),
    renderToken: (item) =>
      createElement(
        'span',
        { className: 'inline-flex items-center gap-1' },
        createElement(SkillIcon, {
          name: readSkillIcon(item),
          className: 'size-3 shrink-0',
        }),
        createElement('span', null, `/${item.label}`),
      ),
  };
}

export function extractSkillTokensFromValue(value: ComposerValue): SkillTokenData[] {
  const tokens = getTokens(value, '/');
  const seen = new Set<string>();
  const skills: SkillTokenData[] = [];
  for (const token of tokens) {
    const parsed = skillTokenDataSchema.safeParse(token.data);
    if (!parsed.success || seen.has(parsed.data.id)) {
      continue;
    }
    seen.add(parsed.data.id);
    skills.push(parsed.data);
    if (skills.length >= MAX_SKILLS_PER_MESSAGE) {
      break;
    }
  }
  return skills;
}

export function extractSkillIdsFromValue(value: ComposerValue): string[] {
  return extractSkillTokensFromValue(value).map((skill) => skill.id);
}

function readFileIconMeta(item: ContextItem) {
  const parsed = attachedContextFileSchema.safeParse(item.data);
  if (parsed.success) {
    return {
      fileName: parsed.data.file_name,
      mimeType: parsed.data.mime_type,
      sourceType: parsed.data.source_type,
    };
  }
  return {
    fileName: item.label,
    mimeType: null,
    sourceType: null,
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
    icon: createElement(FileTypeIcon, {
      fileName: file.file_name,
      mimeType: file.mime_type,
      sourceType: file.source_type,
      className: 'size-3.5',
    }),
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
    renderItem: (item) =>
      createElement(
        'div',
        { className: 'flex min-w-0 flex-1 items-center gap-2.5' },
        createElement(
          'span',
          { className: 'bricka-option-icon' },
          createElement(FileTypeIcon, {
            ...readFileIconMeta(item),
            className: 'size-3.5',
          }),
        ),
        createElement(
          'div',
          { className: 'flex min-w-0 flex-1 items-center justify-between gap-3' },
          createElement(
            'span',
            { className: 'bricka-option-label max-w-[60%] shrink-0 truncate font-medium' },
            item.label,
          ),
          item.description !== undefined && item.description !== ''
            ? createElement(
                'span',
                { className: 'bricka-option-description min-w-0 flex-1 truncate text-right text-xs' },
                item.description,
              )
            : null,
        ),
      ),
    renderToken: (item) =>
      createElement(
        'span',
        { className: 'inline-flex items-center gap-1' },
        createElement(FileTypeIcon, {
          ...readFileIconMeta(item),
          className: 'size-3 shrink-0',
        }),
        createElement('span', null, item.label),
      ),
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
