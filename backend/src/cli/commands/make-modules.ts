import { existsSync } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  DEFAULT_MODULES_DIR,
  DEFAULT_ROUTES_FILE,
  DEFAULT_STUBS_DIR,
  buildPrunedRoutesContent,
  buildUpdatedRoutesContent,
  loadModuleStubs,
  renderStubTemplate,
  resolveModuleNames,
  type ModuleNames,
  type ModuleStubVariant,
} from '../lib/module-stubs.js';

export interface MakeModulesOptions {
  readonly names: readonly string[];
  readonly variant: ModuleStubVariant;
  readonly registerRoutes: boolean;
  readonly force: boolean;
  readonly modulesDir?: string;
  readonly stubsDir?: string;
  readonly routesFile?: string;
}

export interface GeneratedModuleResult {
  readonly names: ModuleNames;
  readonly files: readonly string[];
  readonly routeRegistered: boolean;
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function validateUniqueModuleNames(rawNames: readonly string[]): ModuleNames[] {
  if (rawNames.length === 0) {
    throw new Error('Missing module name. Example: bun run make:modules products');
  }

  const resolved: ModuleNames[] = [];
  const seen = new Set<string>();

  for (const rawName of rawNames) {
    const names = resolveModuleNames(rawName);
    if (seen.has(names.kebab)) {
      throw new Error(`Duplicate module name in command: "${names.kebab}".`);
    }
    seen.add(names.kebab);
    resolved.push(names);
  }

  return resolved;
}

export async function generateModules(
  options: MakeModulesOptions,
): Promise<GeneratedModuleResult[]> {
  const modulesDir = options.modulesDir ?? DEFAULT_MODULES_DIR;
  const stubsDir = options.stubsDir ?? DEFAULT_STUBS_DIR;
  const routesFile = options.routesFile ?? DEFAULT_ROUTES_FILE;

  const moduleList = validateUniqueModuleNames(options.names);
  const stubs = await loadModuleStubs(options.variant, stubsDir);

  if (!options.force) {
    const conflicts: string[] = [];
    for (const names of moduleList) {
      const targetDir = join(modulesDir, names.kebab);
      for (const stub of stubs) {
        const targetPath = join(targetDir, `${names.kebab}.${stub.layer}.ts`);
        if (await pathExists(targetPath)) {
          conflicts.push(targetPath);
        }
      }
    }

    if (conflicts.length > 0) {
      const formatted = conflicts.map((filePath) => relative(process.cwd(), filePath) || filePath).join('\n  - ');
      throw new Error(
        `Refusing to overwrite existing module file(s). Use --force to overwrite:\n  - ${formatted}`,
      );
    }
  }

  const results: GeneratedModuleResult[] = [];
  let routesContent: string | undefined;
  let routesModified = false;

  if (options.registerRoutes) {
    const existingRoutes = await readFile(routesFile, 'utf8');
    const pruned = buildPrunedRoutesContent(existingRoutes, (kebab, fileBase) =>
      existsSync(join(modulesDir, kebab, `${fileBase}.route.ts`)),
    );
    routesContent = pruned.content;
    routesModified = pruned.changed;
  }

  for (const names of moduleList) {
    const targetDir = join(modulesDir, names.kebab);
    await mkdir(targetDir, { recursive: true });

    const createdFiles: string[] = [];
    const writeFlag = options.force ? 'w' : 'wx';
    for (const stub of stubs) {
      const targetPath = join(targetDir, `${names.kebab}.${stub.layer}.ts`);
      const rendered = renderStubTemplate(stub.content, names);
      await writeFile(targetPath, rendered, { encoding: 'utf8', flag: writeFlag });
      createdFiles.push(targetPath);
    }

    let routeRegistered = false;
    if (options.registerRoutes && routesContent !== undefined) {
      const updated = buildUpdatedRoutesContent(routesContent, names);
      routesContent = updated.content;
      routeRegistered = updated.changed;
      if (updated.changed) {
        routesModified = true;
      }
    }

    results.push({ names, files: createdFiles, routeRegistered });
  }

  if (routesModified && routesContent !== undefined) {
    await writeFile(routesFile, routesContent, 'utf8');
  }

  return results;
}

export async function runMakeModules(
  names: readonly string[],
  variant: ModuleStubVariant,
  registerRoutes: boolean,
  force: boolean,
): Promise<void> {
  const results = await generateModules({
    names,
    variant,
    registerRoutes,
    force,
  });

  for (const result of results) {
    console.log(`Created module "${result.names.kebab}" (${variant}):`);
    for (const filePath of result.files) {
      const displayPath = relative(process.cwd(), filePath) || filePath;
      console.log(`  - ${displayPath}`);
    }
    if (registerRoutes) {
      const routeStatus = result.routeRegistered
        ? `Registered route /${result.names.kebab} in src/routes/index.ts`
        : `Route /${result.names.kebab} already registered in src/routes/index.ts`;
      console.log(`  ${routeStatus}`);
    }
  }
}
