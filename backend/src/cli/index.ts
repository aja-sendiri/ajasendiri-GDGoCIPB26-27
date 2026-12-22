import { runMakeMigration } from './commands/make-migration.js';
import { runMakeModules } from './commands/make-modules.js';
import {
  runMigrate,
  runMigrateFresh,
  runMigrateRollback,
  runMigrateStatus,
} from './commands/migrate.js';
import { runDevWithRouteWatcher, runSyncRoutes } from './commands/sync-routes.js';
import { runSeed } from './commands/seed.js';

const USAGE_TEXT = [
  'Artha Backend CLI',
  '',
  'Usage:',
  '  bun run dev',
  '  bun run routes:sync',
  '  bun run make:migration <name> [--create=<table>]',
  '  bun run make:modules <name...> [--minimal] [--no-route] [--force]',
  '  bun run migrate',
  '  bun run migrate:fresh [--force]',
  '  bun run migrate:rollback [--step=<n>]',
  '  bun run migrate:status',
  '  bun run seed',
].join('\n');

function extractFlagValue(args: readonly string[], flagName: string): string | undefined {
  const prefix = `--${flagName}=`;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined) {
      continue;
    }

    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }

    if (arg === `--${flagName}`) {
      return args[index + 1];
    }
  }

  return undefined;
}

function extractPositionalArgs(args: readonly string[], flagsWithValue: readonly string[]): string[] {
  const positionals: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined || arg === '--') {
      continue;
    }

    if (arg.startsWith('--')) {
      const flagName = arg.slice(2);
      if (flagsWithValue.includes(flagName)) {
        index += 1;
      }
      continue;
    }

    positionals.push(arg);
  }

  return positionals;
}

async function main(): Promise<void> {
  const rawArgs = process.argv.slice(2).filter((arg) => arg !== '--');
  const command = rawArgs[0];
  const args = rawArgs.slice(1);

  if (command === undefined || command === '--help' || command === '-h') {
    console.log(USAGE_TEXT);
    return;
  }

  switch (command) {
    case 'make:migration': {
      const positionals = extractPositionalArgs(args, ['create']);
      const name = positionals[0];
      if (name === undefined || name.trim() === '') {
        throw new Error('Missing migration name. Example: bun run make:migration add_notes_to_products');
      }

      const createTable = extractFlagValue(args, 'create');
      if (args.some((arg) => arg === '--create' || arg.startsWith('--create=')) && (createTable === undefined || createTable.trim() === '')) {
        throw new Error('Missing table name for --create. Example: --create=invoices');
      }

      await runMakeMigration(name, createTable);
      return;
    }

    case 'make:modules': {
      const names = extractPositionalArgs(args, []);
      const variant = args.includes('--minimal') ? 'minimal' : 'crud';
      const registerRoutes = !args.includes('--no-route');
      const force = args.includes('--force');
      await runMakeModules(names, variant, registerRoutes, force);
      return;
    }

    case 'dev': {
      await runDevWithRouteWatcher();
      return;
    }

    case 'routes:sync': {
      await runSyncRoutes();
      return;
    }

    case 'migrate': {
      await runMigrate();
      return;
    }

    case 'migrate:fresh': {
      const force = args.includes('--force');
      await runMigrateFresh({ force });
      return;
    }

    case 'migrate:rollback': {
      const rawStep = extractFlagValue(args, 'step');
      if (args.some((arg) => arg === '--step' || arg.startsWith('--step=')) && (rawStep === undefined || rawStep.trim() === '')) {
        throw new Error('Missing value for --step. Example: --step=2');
      }

      const step = rawStep === undefined ? 1 : Number(rawStep);
      await runMigrateRollback({ step });
      return;
    }

    case 'migrate:status': {
      await runMigrateStatus();
      return;
    }

    case 'seed': {
      await runSeed();
      return;
    }

    default: {
      throw new Error(`Unknown command "${command}".\n\n${USAGE_TEXT}`);
    }
  }
}

try {
  await main();
} catch (error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
}
