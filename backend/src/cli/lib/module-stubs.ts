import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export type ModuleStubVariant = 'crud' | 'minimal';

export interface ModuleNames {
  readonly kebab: string;
  readonly pascal: string;
  readonly camel: string;
  readonly snake: string;
}

export interface ModuleStubFile {
  readonly layer: string;
  readonly content: string;
}

export const MODULE_LAYERS = [
  'dto',
  'request',
  'resource',
  'service',
  'controller',
  'route',
] as const;

const MODULE_NAME_PATTERN = /^[a-z][a-z0-9-]{1,60}$/;

export const DEFAULT_STUBS_DIR = resolve(import.meta.dir, '../../../stubs');
export const DEFAULT_MODULES_DIR = resolve(import.meta.dir, '../../modules');
export const DEFAULT_ROUTES_FILE = resolve(import.meta.dir, '../../routes/index.ts');

export function resolveModuleNames(rawName: string): ModuleNames {
  const trimmed = rawName.trim();
  if (trimmed === '' || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    throw new Error(`Invalid module name: "${rawName}". Use letters, numbers, spaces, underscores, or hyphens.`);
  }

  const kebab = trimmed
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  if (!MODULE_NAME_PATTERN.test(kebab)) {
    throw new Error(
      `Invalid module name: "${rawName}". Normalized name "${kebab}" must match /^[a-z][a-z0-9-]{1,60}$/.`,
    );
  }

  const segments = kebab.split('-').filter((segment) => segment !== '');
  const pascal = segments
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join('');
  const camel = pascal.charAt(0).toLowerCase() + pascal.slice(1);
  const snake = segments.join('_');

  return { kebab, pascal, camel, snake };
}

export function renderStubTemplate(template: string, names: ModuleNames): string {
  return template
    .replaceAll('{{ kebab }}', names.kebab)
    .replaceAll('{{ pascal }}', names.pascal)
    .replaceAll('{{ camel }}', names.camel)
    .replaceAll('{{ snake }}', names.snake);
}

export async function loadModuleStubs(
  variant: ModuleStubVariant,
  stubsRootDir: string = DEFAULT_STUBS_DIR,
): Promise<ModuleStubFile[]> {
  const variantDir = join(stubsRootDir, variant);
  const stubs: ModuleStubFile[] = [];

  for (const layer of MODULE_LAYERS) {
    const stubPath = join(variantDir, `${layer}.stub`);
    const content = await readFile(stubPath, 'utf8');
    stubs.push({ layer, content });
  }

  return stubs;
}

export function buildUpdatedRoutesContent(
  existingContent: string,
  names: ModuleNames,
): { readonly content: string; readonly changed: boolean } {
  const importLine = `import { ${names.camel}Route } from '../modules/${names.kebab}/${names.kebab}.route.js';`;
  const routeLine = `apiRoutes.route('/${names.kebab}', ${names.camel}Route);`;

  const hasImport = existingContent.includes(importLine);
  const hasRoute = existingContent.includes(routeLine);
  if (hasImport && hasRoute) {
    return { content: existingContent, changed: false };
  }

  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);

  if (!hasImport) {
    let lastImportIndex = -1;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (line !== undefined && line.trimStart().startsWith('import ')) {
        lastImportIndex = index;
      }
    }

    if (lastImportIndex >= 0) {
      lines.splice(lastImportIndex + 1, 0, importLine);
    } else {
      lines.unshift(importLine);
    }
  }

  if (!hasRoute) {
    while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') {
      lines.pop();
    }
    const lastLine = lines[lines.length - 1]?.trim() ?? '';
    if (!lastLine.startsWith('apiRoutes.route(')) {
      lines.push('');
    }
    lines.push(routeLine);
  }

  const content = `${lines.join(eol)}${eol}`;
  return { content, changed: true };
}

const MODULE_ROUTE_IMPORT_PATTERN =
  /^import\s*\{\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\}\s*from\s*['"]\.\.\/modules\/([^/'"]+)\/([^/'"]+)\.route\.js['"];?\s*$/;

const API_ROUTE_CALL_PATTERN =
  /^apiRoutes\.route\(\s*['"]([^'"]+)['"]\s*,\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\);?\s*$/;

export interface PrunedRoutesResult {
  readonly content: string;
  readonly changed: boolean;
  readonly removedModules: readonly string[];
}

export function buildPrunedRoutesContent(
  existingContent: string,
  routeFileExists: (kebab: string, fileBase: string) => boolean,
): PrunedRoutesResult {
  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);
  const removedVars = new Set<string>();
  const removedModules: string[] = [];
  const keptLines: string[] = [];
  let changed = false;

  for (const line of lines) {
    const importMatch = MODULE_ROUTE_IMPORT_PATTERN.exec(line.trim());
    if (importMatch !== null) {
      const routeVar = importMatch[1];
      const kebab = importMatch[2];
      const fileBase = importMatch[3];
      if (
        routeVar !== undefined &&
        kebab !== undefined &&
        fileBase !== undefined &&
        !routeFileExists(kebab, fileBase)
      ) {
        removedVars.add(routeVar);
        removedModules.push(kebab);
        changed = true;
        continue;
      }
    }

    keptLines.push(line);
  }

  const finalLines: string[] = [];
  for (const line of keptLines) {
    const routeMatch = API_ROUTE_CALL_PATTERN.exec(line.trim());
    if (routeMatch !== null) {
      const routeVar = routeMatch[2];
      if (routeVar !== undefined && removedVars.has(routeVar)) {
        changed = true;
        continue;
      }
    }

    finalLines.push(line);
  }

  if (!changed) {
    return { content: existingContent, changed: false, removedModules: [] };
  }

  const compactedLines: string[] = [];
  let previousBlank = false;
  for (const line of finalLines) {
    const isBlank = line.trim() === '';
    if (isBlank && previousBlank) {
      continue;
    }
    compactedLines.push(line);
    previousBlank = isBlank;
  }

  while (compactedLines.length > 0 && compactedLines[compactedLines.length - 1]?.trim() === '') {
    compactedLines.pop();
  }

  return {
    content: `${compactedLines.join(eol)}${eol}`,
    changed: true,
    removedModules,
  };
}
