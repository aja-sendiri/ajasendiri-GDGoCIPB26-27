import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  DEFAULT_MIGRATIONS_DIR,
  buildMigrationFilename,
  renderMigrationStub,
} from '../lib/migration-files.js';

export interface MakeMigrationOptions {
  readonly name: string;
  readonly createTable?: string;
  readonly migrationsDir?: string;
  readonly now?: Date;
}

export async function createMigrationFile(options: MakeMigrationOptions): Promise<string> {
  const migrationsDir = options.migrationsDir ?? DEFAULT_MIGRATIONS_DIR;
  await mkdir(migrationsDir, { recursive: true });

  const filename = buildMigrationFilename(options.name, options.now);
  const filePath = join(migrationsDir, filename);
  const content = renderMigrationStub(options.createTable);

  await writeFile(filePath, content, { encoding: 'utf8', flag: 'wx' });
  return filePath;
}

export async function runMakeMigration(
  name: string,
  createTable: string | undefined,
): Promise<void> {
  const options: MakeMigrationOptions =
    createTable === undefined ? { name } : { name, createTable };
  const filePath = await createMigrationFile(options);
  const displayPath = relative(process.cwd(), filePath) || filePath;
  console.log(`Created migration: ${displayPath}`);
}
