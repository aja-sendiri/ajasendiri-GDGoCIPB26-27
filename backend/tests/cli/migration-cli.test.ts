import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMigrationFile } from '../../src/cli/commands/make-migration.js';
import {
  DEFAULT_MIGRATIONS_DIR,
  buildMigrationFilename,
  loadMigrationFiles,
  normalizeMigrationName,
  normalizeTableName,
  renderMigrationStub,
  splitMigrationSql,
} from '../../src/cli/lib/migration-files.js';

describe('migration-files', () => {
  test('normalizeMigrationName normalizes valid names and rejects unsafe input', () => {
    expect(normalizeMigrationName('Add Notes To-Products')).toBe('add_notes_to_products');
    expect(normalizeMigrationName('create_invoices')).toBe('create_invoices');
    expect(() => normalizeMigrationName('')).toThrow();
    expect(() => normalizeMigrationName('../evil')).toThrow();
    expect(() => normalizeMigrationName('123_invalid')).toThrow();
    expect(() => normalizeMigrationName('bad;name')).toThrow();
  });

  test('normalizeTableName validates postgres table names', () => {
    expect(normalizeTableName('Invoices')).toBe('invoices');
    expect(() => normalizeTableName('bad-table')).toThrow();
    expect(() => normalizeTableName('1table')).toThrow();
  });

  test('buildMigrationFilename formats local date and time prefix', () => {
    const date = new Date(2026, 11, 21, 9, 20, 30);
    expect(buildMigrationFilename('add_notes_to_products', date)).toBe(
      '2026-12-21_092030_add_notes_to_products.sql',
    );
  });

  test('splitMigrationSql parses @up/@down markers and handles markerless SQL', () => {
    const marked = [
      '-- @up',
      'alter table public.products add column notes text;',
      '',
      '-- @down',
      'alter table public.products drop column if exists notes;',
    ].join('\n');

    const parsed = splitMigrationSql(marked);
    expect(parsed.hasMarkers).toBe(true);
    expect(parsed.upSql).toBe('alter table public.products add column notes text;');
    expect(parsed.downSql).toBe('alter table public.products drop column if exists notes;');

    const plain = splitMigrationSql('create table public.demo (id uuid primary key);');
    expect(plain.hasMarkers).toBe(false);
    expect(plain.upSql).toBe('create table public.demo (id uuid primary key);');
    expect(plain.downSql).toBe('');
  });

  test('renderMigrationStub supports plain and --create Supabase RLS scaffold', () => {
    const plain = renderMigrationStub();
    expect(plain).toContain('-- @up');
    expect(plain).toContain('-- @down');

    const tableStub = renderMigrationStub('invoices');
    expect(tableStub).toContain('create table if not exists public.invoices');
    expect(tableStub).toContain('trg_invoices_updated_at');
    expect(tableStub).toContain('grant select, insert, update, delete on public.invoices to authenticated;');
    expect(tableStub).toContain('alter table public.invoices enable row level security;');
    expect(tableStub).toContain('drop table if exists public.invoices;');
  });

  test('loadMigrationFiles reads real initial schema and sorts before timestamped files', async () => {
    const realFiles = await loadMigrationFiles(DEFAULT_MIGRATIONS_DIR);
    expect(realFiles.length).toBeGreaterThanOrEqual(1);
    expect(realFiles[0]?.name).toBe('0001_initial_schema.sql');
    expect(realFiles[0]?.upSql.length).toBeGreaterThan(0);

    const chatMigration = realFiles.find((file) =>
      file.name.endsWith('_create_chat_agent_tables.sql'),
    );
    expect(chatMigration).toBeDefined();
    expect(chatMigration?.hasMarkers).toBe(true);
    expect(chatMigration?.upSql).toContain('public.conversations');
    expect(chatMigration?.upSql).toContain('public.agent_run_events');
    expect(chatMigration?.upSql).toContain('unique (run_id, seq)');
    expect(chatMigration?.upSql).toContain('to service_role');
    expect(chatMigration?.upSql).toContain("and role = 'user'");
    expect(chatMigration?.upSql).toContain('from public.conversations c');
    expect(chatMigration?.downSql).toContain('drop table if exists public.conversations');

    const queueMigration = realFiles.find((file) =>
      file.name.endsWith('_create_job_queue_and_draft_links.sql'),
    );
    expect(queueMigration).toBeDefined();
    expect(queueMigration?.hasMarkers).toBe(true);
    expect(queueMigration?.upSql).toContain('public.job_queue');
    expect(queueMigration?.upSql).toContain('revoke all on public.job_queue from public, anon, authenticated');
    expect(queueMigration?.upSql).toContain('session_id uuid references public.conversations(id)');
    expect(queueMigration?.upSql).not.toContain('conversation_id uuid');
    expect(queueMigration?.upSql).toContain("'executing'");
    expect(queueMigration?.downSql).toContain('drop table if exists public.job_queue');

    const workspaceMigration = realFiles.find((file) =>
      file.name.endsWith('_create_workspaces_and_scope_tables.sql'),
    );
    expect(workspaceMigration).toBeDefined();
    expect(workspaceMigration?.hasMarkers).toBe(true);
    expect(workspaceMigration?.upSql).toContain('create table if not exists public.workspaces');
    expect(workspaceMigration?.upSql).toContain('uq_workspaces_owner_default');
    expect(workspaceMigration?.upSql).toContain('grant select, insert, update, delete on public.workspaces to service_role');
    expect(workspaceMigration?.upSql).toContain('update public.context_files cf');
    expect(workspaceMigration?.upSql).toContain('context_files_workspace_id_fkey');
    expect(workspaceMigration?.upSql).toContain('uq_products_workspace_sku');
    expect(workspaceMigration?.upSql).toContain('uq_action_drafts_workspace_idempotency');
    expect(workspaceMigration?.upSql).toContain('uq_chat_messages_workspace_idempotency');
    expect(workspaceMigration?.upSql).toContain('uq_agent_runs_workspace_idempotency');
    expect(workspaceMigration?.upSql).toContain('insert into public.workspaces');
    expect(workspaceMigration?.downSql).toContain('drop constraint if exists context_files_workspace_id_fkey');
    expect(workspaceMigration?.downSql).toMatch(
      /alter table public\.context_files\r?\n\s+alter column workspace_id drop not null/,
    );
    expect(workspaceMigration?.downSql).not.toContain('alter table public.context_files drop column');
    expect(workspaceMigration?.downSql).toContain('revoke select, insert, update, delete on public.workspaces from service_role');
    expect(workspaceMigration?.downSql).toContain('drop table if exists public.workspaces');
    expect(workspaceMigration?.upSql).toContain("jsonb_typeof(jq.payload -> 'user_id') = 'string'");
    expect(workspaceMigration?.upSql).toContain("w.owner_id::text = lower(jq.payload ->> 'user_id')");
    expect(workspaceMigration?.upSql).not.toMatch(/payload\s*->>\s*'[^']+'\)\s*::uuid/i);
    const rawWorkspaceSql = await readFile(
      join(DEFAULT_MIGRATIONS_DIR, workspaceMigration?.name ?? ''),
      'utf8',
    );
    const nonDirectiveCommentLines = rawWorkspaceSql
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--') && line !== '-- @up' && line !== '-- @down');
    expect(nonDirectiveCommentLines).toEqual([]);

    const workspaceIconMigration = realFiles.find((file) =>
      file.name.endsWith('_add_icon_to_workspaces_and_tighten_rls.sql'),
    );
    expect(workspaceIconMigration).toBeDefined();
    expect(workspaceIconMigration?.hasMarkers).toBe(true);
    expect(workspaceIconMigration?.upSql).toContain("add column if not exists icon text not null default 'store'");
    expect(workspaceIconMigration?.upSql).toContain('chk_workspaces_icon');
    for (const iconKey of [
      'store',
      'coffee',
      'utensils',
      'shopping-bag',
      'warehouse',
      'building-2',
      'briefcase',
      'factory',
      'truck',
      'package',
      'sparkles',
      'layers',
    ]) {
      expect(workspaceIconMigration?.upSql).toContain(`'${iconKey}'`);
    }
    expect(workspaceIconMigration?.upSql).toContain('drop policy if exists "workspaces_delete_own" on public.workspaces');
    expect(workspaceIconMigration?.upSql).toContain('revoke delete on public.workspaces from authenticated');
    expect(workspaceIconMigration?.downSql).toContain('grant delete on public.workspaces to authenticated');
    expect(workspaceIconMigration?.downSql).toContain('create policy "workspaces_delete_own" on public.workspaces');
    expect(workspaceIconMigration?.downSql).toContain('drop constraint if exists chk_workspaces_icon');
    expect(workspaceIconMigration?.downSql).toContain('drop column if exists icon');
    const rawIconSql = await readFile(
      join(DEFAULT_MIGRATIONS_DIR, workspaceIconMigration?.name ?? ''),
      'utf8',
    );
    const iconCommentLines = rawIconSql
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--') && line !== '-- @up' && line !== '-- @down');
    expect(iconCommentLines).toEqual([]);

    const approvalNotesMigration = realFiles.find((file) =>
      file.name.endsWith('_add_approval_notes_and_execution_error.sql'),
    );
    expect(approvalNotesMigration).toBeDefined();
    expect(approvalNotesMigration?.hasMarkers).toBe(true);
    expect(approvalNotesMigration?.upSql).toContain('add column if not exists rejection_reason text');
    expect(approvalNotesMigration?.upSql).toContain('add column if not exists execution_error text');
    expect(approvalNotesMigration?.upSql).toContain(
      'add column if not exists retry_count integer not null default 0',
    );
    expect(approvalNotesMigration?.upSql).toContain('chk_action_drafts_rejection_reason_len');
    expect(approvalNotesMigration?.upSql).toContain('chk_action_drafts_execution_error_len');
    expect(approvalNotesMigration?.upSql).toContain('chk_action_drafts_retry_count_non_negative');
    expect(approvalNotesMigration?.downSql).toContain('drop column if exists retry_count');
    expect(approvalNotesMigration?.downSql).toContain('drop column if exists execution_error');
    expect(approvalNotesMigration?.downSql).toContain('drop column if exists rejection_reason');
    const rawApprovalNotesSql = await readFile(
      join(DEFAULT_MIGRATIONS_DIR, approvalNotesMigration?.name ?? ''),
      'utf8',
    );
    const approvalNotesCommentLines = rawApprovalNotesSql
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--') && line !== '-- @up' && line !== '-- @down');
    expect(approvalNotesCommentLines).toEqual([]);

    const chatIntegrationMigration = realFiles.find((file) =>
      file.name.endsWith('_add_chat_files_policies_and_modes.sql'),
    );
    expect(chatIntegrationMigration).toBeDefined();
    expect(chatIntegrationMigration?.hasMarkers).toBe(true);
    expect(chatIntegrationMigration?.upSql).toContain('public.chat_message_files');
    expect(chatIntegrationMigration?.upSql).toContain('public.chat_session_policies');
    expect(chatIntegrationMigration?.upSql).toContain('public.workspace_action_policies');
    expect(chatIntegrationMigration?.upSql).toContain('references public.conversations(id)');
    expect(chatIntegrationMigration?.upSql).not.toContain('chat_conversations');
    expect(chatIntegrationMigration?.upSql).toContain('alter table public.agent_runs');
    expect(chatIntegrationMigration?.upSql).toContain('alter table public.conversations');
    expect(chatIntegrationMigration?.upSql).toContain('to service_role');
    expect(chatIntegrationMigration?.downSql).toContain('drop table if exists public.chat_message_files');
    expect(chatIntegrationMigration?.downSql).toContain('drop table if exists public.chat_session_policies');
    expect(chatIntegrationMigration?.downSql).toContain('drop table if exists public.workspace_action_policies');
    const rawChatIntegrationSql = await readFile(
      join(DEFAULT_MIGRATIONS_DIR, chatIntegrationMigration?.name ?? ''),
      'utf8',
    );
    const chatIntegrationComments = rawChatIntegrationSql
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('--') && line !== '-- @up' && line !== '-- @down');
    expect(chatIntegrationComments).toEqual([]);

    const tempDir = await mkdtemp(join(tmpdir(), 'artha-migrations-'));
    try {
      await writeFile(join(tempDir, '2026-12-21_092030_second.sql'), '-- @up\nselect 2;\n-- @down\nselect 2;\n');
      await writeFile(join(tempDir, '0001_initial_schema.sql'), 'select 1;\n');
      const loaded = await loadMigrationFiles(tempDir);
      expect(loaded.map((file) => file.name)).toEqual([
        '0001_initial_schema.sql',
        '2026-12-21_092030_second.sql',
      ]);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  test('createMigrationFile writes file and prevents overwrite', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'artha-make-migration-'));
    const fixedDate = new Date('2026-12-21T09:00:00Z');
    try {
      const createdPath = await createMigrationFile({
        name: 'create_invoices',
        createTable: 'invoices',
        migrationsDir: tempDir,
        now: fixedDate,
      });

      const content = await readFile(createdPath, 'utf8');
      expect(content).toContain('create table if not exists public.invoices');

      await expect(
        createMigrationFile({
          name: 'create_invoices',
          createTable: 'invoices',
          migrationsDir: tempDir,
          now: fixedDate,
        }),
      ).rejects.toThrow();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
