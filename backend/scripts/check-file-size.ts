import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

interface ScanTarget {
  readonly dir: string;
  readonly extensions: ReadonlySet<string>;
  readonly excludePrefixes: readonly string[];
}

interface FileFinding {
  readonly path: string;
  readonly lines: number;
}

const SOFT_LIMIT = 350;
const HARD_LIMIT = 500;
const REPO_ROOT = resolve(import.meta.dir, '../..');

const TARGETS: readonly ScanTarget[] = [
  {
    dir: join(REPO_ROOT, 'backend/src'),
    extensions: new Set(['.ts', '.tsx', '.js']),
    excludePrefixes: ['backend/src/db/migrations/'],
  },
  {
    dir: join(REPO_ROOT, 'frontend/src'),
    extensions: new Set(['.ts', '.tsx', '.js', '.jsx']),
    excludePrefixes: ['frontend/src/components/ui/'],
  },
];

function toPosixPath(value: string): string {
  return value.replaceAll('\\', '/');
}

function countLines(content: string): number {
  if (content.length === 0) {
    return 0;
  }
  const parts = content.split('\n');
  return content.endsWith('\n') ? parts.length - 1 : parts.length;
}

function collectFiles(dir: string, target: ScanTarget, out: FileFinding[]): void {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    const relPath = toPosixPath(relative(REPO_ROOT, fullPath));
    if (target.excludePrefixes.some((prefix) => relPath.startsWith(prefix))) {
      continue;
    }
    if (entry.isDirectory()) {
      collectFiles(fullPath, target, out);
      continue;
    }
    if (!entry.isFile() || !target.extensions.has(extname(entry.name))) {
      continue;
    }
    const content = readFileSync(fullPath, 'utf8');
    out.push({ path: relPath, lines: countLines(content) });
  }
}

const findings: FileFinding[] = [];
for (const target of TARGETS) {
  if (!existsSync(target.dir)) {
    continue;
  }
  collectFiles(target.dir, target, findings);
}

const warnings = findings
  .filter((item) => item.lines > SOFT_LIMIT && item.lines <= HARD_LIMIT)
  .toSorted((a, b) => b.lines - a.lines);

const errors = findings
  .filter((item) => item.lines > HARD_LIMIT)
  .toSorted((a, b) => b.lines - a.lines);

if (warnings.length > 0) {
  console.warn(`File-size warnings (${SOFT_LIMIT + 1}-${HARD_LIMIT} lines):`);
  for (const item of warnings) {
    console.warn(`  WARN  ${item.lines}  ${item.path}`);
  }
}

if (errors.length > 0) {
  console.error(`File-size errors (>${HARD_LIMIT} lines):`);
  for (const item of errors) {
    console.error(`  FAIL  ${item.lines}  ${item.path}`);
  }
  process.exit(1);
}

console.log(
  `check:file-size passed (${findings.length} files scanned, ${warnings.length} warnings, 0 errors)`,
);
