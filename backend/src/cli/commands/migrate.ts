import { createInterface } from 'node:readline/promises';
import { SQL } from 'bun';
import {
  createMigrationSqlClient,
  getSanitizedTarget,
  resolveDatabaseUrl,
  withMigrationLock,
} from '../lib/db.js';
import {
  DEFAULT_MIGRATIONS_DIR,
  loadMigrationFiles,
  type MigrationFile,
} from '../lib/migration-files.js';
import {
  deleteMigrationRecord,
  ensureTrackerTable,
  getAppliedMigrations,
  getNextBatch,
  recordMigration,
  resetPublicSchemaForFresh,
  type AppliedMigration,
} from '../lib/migration-tracker.js';

export interface MigrateFreshOptions {
  readonly force: boolean;
}

export interface MigrateRollbackOptions {
  readonly step: number;
}

function formatDatabaseError(error: unknown, migrationName: string): string {
  if (error instanceof SQL.PostgresError) {
    const details = [`Migration failed: ${migrationName}`, `Message: ${error.message}`];
    if (error.errno !== undefined) {
      details.push(`Code: ${error.errno}`);
    }
    if (error.detail !== undefined) {
      details.push(`Detail: ${error.detail}`);
    }
    if (error.hint !== undefined) {
      details.push(`Hint: ${error.hint}`);
    }
    if (error.position !== undefined) {
      details.push(`Position: ${error.position}`);
    }
    return details.join('\n');
  }

  const message = error instanceof Error ? error.message : String(error);
  return `Migration failed: ${migrationName}\nMessage: ${message}`;
}

async function applyPendingMigrations(sql: SQL, migrationsDir: string): Promise<number> {
  await ensureTrackerTable(sql);
  const files = await loadMigrationFiles(migrationsDir);
  const applied = await getAppliedMigrations(sql);
  const appliedNames = new Set(applied.map((row) => row.migration));
  const pending = files.filter((file) => !appliedNames.has(file.name));

  if (pending.length === 0) {
    console.log('Nothing to migrate.');
    return 0;
  }

  const batch = await getNextBatch(sql);
  for (const file of pending) {
    if (file.upSql === '') {
      throw new Error(`Migration "${file.name}" has an empty -- @up section.`);
    }

    const startedAt = Date.now();
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe(file.upSql).simple();
        await recordMigration(tx, file.name, batch, file.checksum);
      });
    } catch (error: unknown) {
      throw new Error(formatDatabaseError(error, file.name));
    }

    const durationMs = Date.now() - startedAt;
    console.log(`Migrated: ${file.name} (batch ${batch}, ${durationMs}ms)`);
  }

  return pending.length;
}

async function confirmFreshReset(target: string): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      `Refusing to run migrate:fresh on "${target}" in non-interactive mode without --force.`,
    );
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const answer = await rl.question(
      `WARNING: migrate:fresh will drop all application objects in schema "public" on ${target}. Continue? [y/N]: `,
    );
    const normalized = answer.trim().toLowerCase();
    return normalized === 'y' || normalized === 'yes';
  } finally {
    rl.close();
  }
}

export async function runMigrate(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): Promise<void> {
  const databaseUrl = resolveDatabaseUrl();
  const sql = createMigrationSqlClient(databaseUrl);
  try {
    await withMigrationLock(sql, async () => {
      await applyPendingMigrations(sql, migrationsDir);
    });
  } finally {
    await sql.close();
  }
}

export async function runMigrateFresh(
  options: MigrateFreshOptions,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<void> {
  const databaseUrl = resolveDatabaseUrl();
  const target = getSanitizedTarget(databaseUrl);

  if (process.env.NODE_ENV === 'production' && !options.force) {
    throw new Error(
      `Refusing to run migrate:fresh on "${target}" when NODE_ENV=production. Re-run with --force to override.`,
    );
  }

  if (!options.force) {
    const confirmed = await confirmFreshReset(target);
    if (!confirmed) {
      console.log('Aborted.');
      return;
    }
  }

  const sql = createMigrationSqlClient(databaseUrl);
  try {
    await withMigrationLock(sql, async () => {
      console.log(`Resetting schema "public" on ${target}...`);
      await resetPublicSchemaForFresh(sql);
      await applyPendingMigrations(sql, migrationsDir);
    });
  } finally {
    await sql.close();
  }
}

function selectRollbackTargets(
  applied: readonly AppliedMigration[],
  step: number,
): AppliedMigration[] {
  const batches = [...new Set(applied.map((row) => row.batch))].sort((a, b) => b - a);
  const selectedBatches = new Set(batches.slice(0, step));

  return applied
    .filter((row) => selectedBatches.has(row.batch))
    .sort((left, right) => {
      if (left.batch !== right.batch) {
        return right.batch - left.batch;
      }
      return right.migration.localeCompare(left.migration);
    });
}

function resolveRollbackFiles(
  targets: readonly AppliedMigration[],
  files: readonly MigrationFile[],
): MigrationFile[] {
  const fileMap = new Map(files.map((file) => [file.name, file]));
  const resolved: MigrationFile[] = [];

  for (const target of targets) {
    const file = fileMap.get(target.migration);
    if (file === undefined) {
      throw new Error(`Cannot rollback missing migration file: ${target.migration}`);
    }
    if (file.downSql === '') {
      throw new Error(
        `Cannot rollback "${target.migration}": missing or empty -- @down section.`,
      );
    }
    resolved.push(file);
  }

  return resolved;
}

export async function runMigrateRollback(
  options: MigrateRollbackOptions,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<void> {
  if (!Number.isInteger(options.step) || options.step <= 0) {
    throw new Error('Invalid --step value. Must be a positive integer.');
  }

  const databaseUrl = resolveDatabaseUrl();
  const sql = createMigrationSqlClient(databaseUrl);
  try {
    await withMigrationLock(sql, async () => {
      await ensureTrackerTable(sql);
      const applied = await getAppliedMigrations(sql);
      if (applied.length === 0) {
        console.log('Nothing to rollback.');
        return;
      }

      const targets = selectRollbackTargets(applied, options.step);
      const files = await loadMigrationFiles(migrationsDir);
      const rollbackFiles = resolveRollbackFiles(targets, files);

      for (const file of rollbackFiles) {
        const startedAt = Date.now();
        try {
          await sql.begin(async (tx) => {
            await tx.unsafe(file.downSql).simple();
            await deleteMigrationRecord(tx, file.name);
          });
        } catch (error: unknown) {
          throw new Error(formatDatabaseError(error, file.name));
        }

        const durationMs = Date.now() - startedAt;
        console.log(`Rolled back: ${file.name} (${durationMs}ms)`);
      }
    });
  } finally {
    await sql.close();
  }
}

export async function runMigrateStatus(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<void> {
  const databaseUrl = resolveDatabaseUrl();
  const sql = createMigrationSqlClient(databaseUrl);
  try {
    await ensureTrackerTable(sql);
    const files = await loadMigrationFiles(migrationsDir);
    const applied = await getAppliedMigrations(sql);
    const appliedMap = new Map(applied.map((row) => [row.migration, row]));
    const fileNames = new Set(files.map((file) => file.name));

    console.log('Status   | Batch | Migration');
    console.log('---------|-------|----------------------------------------');

    for (const file of files) {
      const record = appliedMap.get(file.name);
      if (record === undefined) {
        console.log(`Pending  | -     | ${file.name}`);
      } else {
        const modifiedTag = record.checksum === file.checksum ? '' : ' [MODIFIED]';
        const batchText = String(record.batch).padEnd(5, ' ');
        console.log(`Ran      | ${batchText} | ${file.name}${modifiedTag}`);
      }
    }

    for (const record of applied) {
      if (!fileNames.has(record.migration)) {
        const batchText = String(record.batch).padEnd(5, ' ');
        console.log(`Missing  | ${batchText} | ${record.migration}`);
      }
    }
  } finally {
    await sql.close();
  }
}
