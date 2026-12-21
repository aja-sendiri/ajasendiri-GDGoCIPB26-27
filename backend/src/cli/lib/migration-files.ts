import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface MigrationSqlParts {
  readonly upSql: string;
  readonly downSql: string;
  readonly hasMarkers: boolean;
}

export interface MigrationFile {
  readonly name: string;
  readonly path: string;
  readonly checksum: string;
  readonly upSql: string;
  readonly downSql: string;
  readonly hasMarkers: boolean;
}

const MIGRATION_NAME_PATTERN = /^[a-z][a-z0-9_]{1,80}$/;
const TABLE_NAME_PATTERN = /^[a-z][a-z0-9_]{1,62}$/;
const MARKER_LINE_PATTERN = /^--[ \t]*@(up|down)[ \t]*$/gim;

export const DEFAULT_MIGRATIONS_DIR = resolve(import.meta.dir, '../../db/migrations');

export function normalizeMigrationName(rawName: string): string {
  const trimmed = rawName.trim();
  if (trimmed === '' || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    throw new Error(`Invalid migration name: "${rawName}". Use snake_case letters, numbers, and underscores.`);
  }

  const normalized = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  if (!MIGRATION_NAME_PATTERN.test(normalized)) {
    throw new Error(
      `Invalid migration name: "${rawName}". Must start with a letter and match /^[a-z][a-z0-9_]{1,80}$/.`,
    );
  }

  return normalized;
}

export function normalizeTableName(rawTable: string): string {
  const normalized = rawTable.trim().toLowerCase();
  if (!TABLE_NAME_PATTERN.test(normalized)) {
    throw new Error(
      `Invalid table name: "${rawTable}". Must start with a letter and match /^[a-z][a-z0-9_]{1,62}$/.`,
    );
  }

  return normalized;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function buildMigrationFilename(name: string, now: Date = new Date()): string {
  const normalizedName = normalizeMigrationName(name);
  const datePart = [
    String(now.getFullYear()),
    padTwo(now.getMonth() + 1),
    padTwo(now.getDate()),
  ].join('-');
  const timePart = [
    padTwo(now.getHours()),
    padTwo(now.getMinutes()),
    padTwo(now.getSeconds()),
  ].join('');

  return `${datePart}_${timePart}_${normalizedName}.sql`;
}

export function splitMigrationSql(content: string): MigrationSqlParts {
  const matches = [...content.matchAll(MARKER_LINE_PATTERN)];
  if (matches.length === 0) {
    return {
      upSql: content.trim(),
      downSql: '',
      hasMarkers: false,
    };
  }

  const upParts: string[] = [];
  const downParts: string[] = [];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    if (match === undefined || match.index === undefined) {
      continue;
    }

    const section = match[1]?.toLowerCase();
    if (section !== 'up' && section !== 'down') {
      continue;
    }

    const sectionStart = match.index + match[0].length;
    const nextMatch = matches[index + 1];
    const sectionEnd = nextMatch?.index ?? content.length;
    const body = content.slice(sectionStart, sectionEnd).trim();

    if (body !== '') {
      if (section === 'up') {
        upParts.push(body);
      } else {
        downParts.push(body);
      }
    }
  }

  return {
    upSql: upParts.join('\n\n'),
    downSql: downParts.join('\n\n'),
    hasMarkers: true,
  };
}

export function computeChecksum(content: string): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(content);
  return hasher.digest('hex');
}

export async function loadMigrationFiles(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<MigrationFile[]> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const sqlNames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));

  const files: MigrationFile[] = [];
  for (const name of sqlNames) {
    const filePath = join(migrationsDir, name);
    const content = await readFile(filePath, 'utf8');
    const parts = splitMigrationSql(content);
    files.push({
      name,
      path: filePath,
      checksum: computeChecksum(content),
      upSql: parts.upSql,
      downSql: parts.downSql,
      hasMarkers: parts.hasMarkers,
    });
  }

  return files;
}

export function renderMigrationStub(rawTableName?: string): string {
  if (rawTableName === undefined) {
    return '-- @up\n\n\n-- @down\n\n';
  }

  const table = normalizeTableName(rawTableName);
  return [
    '-- @up',
    `create table if not exists public.${table} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  user_id uuid not null references auth.users(id) on delete cascade,',
    '  created_at timestamptz not null default now(),',
    '  updated_at timestamptz not null default now()',
    ');',
    '',
    `create index if not exists idx_${table}_user_created`,
    `  on public.${table} (user_id, created_at desc);`,
    '',
    `drop trigger if exists trg_${table}_updated_at on public.${table};`,
    `create trigger trg_${table}_updated_at`,
    `  before update on public.${table}`,
    '  for each row execute function public.set_updated_at();',
    '',
    `grant select, insert, update, delete on public.${table} to authenticated;`,
    '',
    `alter table public.${table} enable row level security;`,
    '',
    `drop policy if exists "${table}_select_own" on public.${table};`,
    `create policy "${table}_select_own" on public.${table}`,
    '  for select to authenticated',
    '  using ((select auth.uid()) = user_id);',
    '',
    `drop policy if exists "${table}_insert_own" on public.${table};`,
    `create policy "${table}_insert_own" on public.${table}`,
    '  for insert to authenticated',
    '  with check ((select auth.uid()) = user_id);',
    '',
    `drop policy if exists "${table}_update_own" on public.${table};`,
    `create policy "${table}_update_own" on public.${table}`,
    '  for update to authenticated',
    '  using ((select auth.uid()) = user_id)',
    '  with check ((select auth.uid()) = user_id);',
    '',
    `drop policy if exists "${table}_delete_own" on public.${table};`,
    `create policy "${table}_delete_own" on public.${table}`,
    '  for delete to authenticated',
    '  using ((select auth.uid()) = user_id);',
    '',
    '-- @down',
    `drop table if exists public.${table};`,
    '',
  ].join('\n');
}
