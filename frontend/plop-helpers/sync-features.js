import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FRONTEND_ROOT = path.resolve(__dirname, '..');

const FEATURE_IMPORT_PATTERN =
  /^import\s*\{[^}]+\}\s*from\s*['"]@\/features\/([^/'"]+)['"];?\s*$/;

const FEATURE_ROUTE_ENTRY_PATTERN =
  /^\s*\{\s*path:\s*['"]\/([^/'"]+)['"]\s*,\s*Component:\s*[A-Za-z0-9_]+\s*,?\s*\},?\s*$/;

const NAV_ARRAY_PATTERN =
  /(export const SIDEBAR_NAV_ITEMS: readonly SidebarNavItem\[] = \[)([\s\S]*?)(\n\];)/;

const NAV_OBJECT_PATTERN = /\{[^{}]*\}/g;
const NAV_ID_PATTERN = /\bid:\s*['"]([^'"]+)['"]/;

export function parseNavEntries(arrayBody) {
  const matches = arrayBody.match(NAV_OBJECT_PATTERN) ?? [];
  return matches.map((block) => {
    const idMatch = NAV_ID_PATTERN.exec(block);
    const orderMatch = /\border:\s*(-?\d+)/.exec(block);
    return {
      id: idMatch?.[1] ?? '',
      order: orderMatch?.[1] !== undefined ? Number(orderMatch[1]) : 999,
      raw: block
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s+/, ''))
        .join('\n'),
    };
  });
}

export function formatNavEntryBlock(rawBlock) {
  const innerLines = rawBlock
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  return innerLines
    .map((line) => {
      if (line === '{' || line === '}') {
        return `  ${line}`;
      }
      return `    ${line}`;
    })
    .join('\n')
    .replace(/\n  \}$/, '\n  },');
}

export function pruneDeletedFeatureRoutes(existingContent, featureExists) {
  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);
  const removedFeatures = [];
  const nextLines = [];
  let changed = false;

  for (const line of lines) {
    const importMatch = FEATURE_IMPORT_PATTERN.exec(line.trim());
    if (importMatch !== null) {
      const featureName = importMatch[1];
      if (featureName !== undefined && !featureExists(featureName)) {
        if (!removedFeatures.includes(featureName)) {
          removedFeatures.push(featureName);
        }
        changed = true;
        continue;
      }
    }

    const routeMatch = FEATURE_ROUTE_ENTRY_PATTERN.exec(line);
    if (routeMatch !== null) {
      const featureName = routeMatch[1];
      if (featureName !== undefined && !featureExists(featureName)) {
        if (!removedFeatures.includes(featureName)) {
          removedFeatures.push(featureName);
        }
        changed = true;
        continue;
      }
    }

    nextLines.push(line);
  }

  let content = changed ? nextLines.join(eol) : existingContent;
  content = content.replace(
    /const FEATURE_ROUTES: readonly FeatureRouteEntry\[] = \[\s*\];/,
    'const FEATURE_ROUTES: readonly FeatureRouteEntry[] = [];',
  );

  return { content, changed, removedFeatures };
}

export function pruneDeletedSidebarItems(existingContent, featureExists) {
  const match = NAV_ARRAY_PATTERN.exec(existingContent);
  if (match === null) {
    return { content: existingContent, changed: false, removedItems: [] };
  }

  const entries = parseNavEntries(match[2]);
  const kept = [];
  const removedItems = [];

  for (const entry of entries) {
    if (entry.id !== '' && !featureExists(entry.id)) {
      removedItems.push(entry.id);
      continue;
    }
    kept.push(entry);
  }

  if (removedItems.length === 0) {
    return { content: existingContent, changed: false, removedItems: [] };
  }

  const formattedBody =
    kept.length === 0
      ? ''
      : `\n${kept.map((entry) => formatNavEntryBlock(entry.raw)).join('\n')}`;

  const content = existingContent.replace(
    NAV_ARRAY_PATTERN,
    `${match[1]}${formattedBody}${match[3]}`,
  );

  return { content, changed: true, removedItems };
}

export function syncFrontendFeatures(frontendRoot = DEFAULT_FRONTEND_ROOT) {
  const featuresDir = path.join(frontendRoot, 'src', 'features');
  const routesFile = path.join(frontendRoot, 'src', 'routes', 'index.tsx');
  const navFile = path.join(frontendRoot, 'src', 'config', 'navigation.ts');

  const featureExists = (featureName) =>
    fs.existsSync(path.join(featuresDir, featureName));

  const removed = new Set();

  if (fs.existsSync(routesFile)) {
    const routesContent = fs.readFileSync(routesFile, 'utf8');
    const prunedRoutes = pruneDeletedFeatureRoutes(routesContent, featureExists);
    if (prunedRoutes.changed) {
      fs.writeFileSync(routesFile, prunedRoutes.content, 'utf8');
      for (const name of prunedRoutes.removedFeatures) {
        removed.add(name);
      }
    }
  }

  if (fs.existsSync(navFile)) {
    const navContent = fs.readFileSync(navFile, 'utf8');
    const prunedNav = pruneDeletedSidebarItems(navContent, featureExists);
    if (prunedNav.changed) {
      fs.writeFileSync(navFile, prunedNav.content, 'utf8');
      for (const name of prunedNav.removedItems) {
        removed.add(name);
      }
    }
  }

  return [...removed];
}

export function watchAndPruneFrontendFeatures(frontendRoot = DEFAULT_FRONTEND_ROOT) {
  const featuresDir = path.join(frontendRoot, 'src', 'features');
  if (!fs.existsSync(featuresDir)) {
    return () => {};
  }

  let debounceTimer = undefined;

  const triggerSync = () => {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(() => {
      try {
        const removed = syncFrontendFeatures(frontendRoot);
        for (const featureName of removed) {
          console.log(`Removed deleted feature route & menu: ${featureName}`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Feature sync error: ${message}`);
      }
    }, 80);
  };

  const watcher = fs.watch(featuresDir, { recursive: true }, () => {
    triggerSync();
  });

  return () => {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }
    watcher.close();
  };
}

const isExecutedDirectly =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isExecutedDirectly) {
  const removed = syncFrontendFeatures();
  for (const featureName of removed) {
    console.log(`Removed deleted feature route & menu: ${featureName}`);
  }
}
