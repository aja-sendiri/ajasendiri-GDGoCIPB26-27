import { existsSync, watch } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DEFAULT_MODULES_DIR,
  DEFAULT_ROUTES_FILE,
  buildPrunedRoutesContent,
} from '../lib/module-stubs.js';

export interface PruneRoutesOptions {
  readonly modulesDir?: string;
  readonly routesFile?: string;
}

export async function pruneMissingModuleRoutes(
  options: PruneRoutesOptions = {},
): Promise<readonly string[]> {
  const modulesDir = options.modulesDir ?? DEFAULT_MODULES_DIR;
  const routesFile = options.routesFile ?? DEFAULT_ROUTES_FILE;

  const existingContent = await readFile(routesFile, 'utf8');
  const result = buildPrunedRoutesContent(existingContent, (kebab, fileBase) =>
    existsSync(join(modulesDir, kebab, `${fileBase}.route.ts`)),
  );

  if (!result.changed) {
    return [];
  }

  await writeFile(routesFile, result.content, 'utf8');
  return result.removedModules;
}

export function watchAndPruneModuleRoutes(
  options: PruneRoutesOptions = {},
): () => void {
  const modulesDir = options.modulesDir ?? DEFAULT_MODULES_DIR;
  const routesFile = options.routesFile ?? DEFAULT_ROUTES_FILE;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let isSyncing = false;
  let pendingResync = false;

  const triggerSync = (): void => {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(() => {
      void runSyncPass();
    }, 80);
  };

  const runSyncPass = async (): Promise<void> => {
    if (isSyncing) {
      pendingResync = true;
      return;
    }

    isSyncing = true;
    try {
      const removed = await pruneMissingModuleRoutes({ modulesDir, routesFile });
      for (const moduleName of removed) {
        console.log(`Removed deleted module route: /${moduleName}`);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Route sync error: ${message}`);
    } finally {
      isSyncing = false;
      if (pendingResync) {
        pendingResync = false;
        triggerSync();
      }
    }
  };

  const watcher = watch(modulesDir, { recursive: true }, () => {
    triggerSync();
  });

  return () => {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }
    watcher.close();
  };
}

export async function runSyncRoutes(): Promise<void> {
  const removed = await pruneMissingModuleRoutes();
  if (removed.length === 0) {
    return;
  }

  for (const moduleName of removed) {
    console.log(`Removed deleted module route: /${moduleName}`);
  }
}

export async function runDevWithRouteWatcher(): Promise<void> {
  await runSyncRoutes();
  const stopWatcher = watchAndPruneModuleRoutes();

  const child = Bun.spawn(['bun', '--watch', 'src/index.ts'], {
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  });

  const forwardSignal = (signal: NodeJS.Signals): void => {
    stopWatcher();
    child.kill(signal);
  };

  const onSigint = (): void => forwardSignal('SIGINT');
  const onSigterm = (): void => forwardSignal('SIGTERM');
  process.once('SIGINT', onSigint);
  process.once('SIGTERM', onSigterm);

  try {
    const exitCode = await child.exited;
    process.exitCode = exitCode;
  } finally {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
    stopWatcher();
  }
}
