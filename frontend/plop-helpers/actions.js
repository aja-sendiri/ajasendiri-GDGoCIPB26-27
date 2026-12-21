import fs from 'node:fs';
import path from 'node:path';
import {
  formatNavEntryBlock,
  parseNavEntries,
  syncFrontendFeatures,
} from './sync-features.js';

const FIELD_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const MODULE_NAME_PATTERN = /^[a-z][a-z0-9-]{1,60}$/;

const NAV_ARRAY_PATTERN =
  /(export const SIDEBAR_NAV_ITEMS: readonly SidebarNavItem\[] = \[)([\s\S]*?)(\n\];)/;

const FEATURE_ROUTES_PATTERN =
  /(const FEATURE_ROUTES: readonly FeatureRouteEntry\[] = \[)([\s\S]*?)(\];)/;

export function toKebabCase(rawName) {
  return String(rawName ?? '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

export function validateModuleName(rawName) {
  const trimmed = String(rawName ?? '').trim();
  if (trimmed === '' || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return 'Nama modul tidak valid. Gunakan huruf, angka, spasi, underscore, atau hyphen.';
  }

  const kebab = toKebabCase(trimmed);
  if (!MODULE_NAME_PATTERN.test(kebab)) {
    return `Nama modul "${kebab}" harus diawali huruf dan hanya berisi huruf kecil, angka, atau "-".`;
  }

  return true;
}

export function toTitleLabel(rawName) {
  const kebab = toKebabCase(rawName);
  return kebab
    .split('-')
    .filter((part) => part !== '')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function parseFieldList(rawFields) {
  const parts = String(rawFields ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

  const unique = [];
  for (const field of parts) {
    if (!FIELD_NAME_PATTERN.test(field)) {
      throw new Error(`Invalid field identifier: "${field}"`);
    }
    if (!unique.includes(field)) {
      unique.push(field);
    }
  }

  if (!unique.includes('id')) {
    unique.unshift('id');
  }

  return unique;
}

export function validateFieldList(rawFields) {
  try {
    parseFieldList(rawFields);
    return true;
  } catch (error) {
    return error instanceof Error ? error.message : 'Daftar field tidak valid.';
  }
}

export function toFieldLabel(fieldName) {
  return String(fieldName ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/^\w/, (char) => char.toUpperCase());
}

export function escapeSingleQuotes(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function getNextSidebarOrder(navFilePath = 'src/config/navigation.ts') {
  if (!fs.existsSync(navFilePath)) {
    return 1;
  }

  const content = fs.readFileSync(navFilePath, 'utf8');
  const match = NAV_ARRAY_PATTERN.exec(content);
  if (match === null) {
    return 1;
  }

  const entries = parseNavEntries(match[2]);
  if (entries.length === 0) {
    return 1;
  }

  const maxOrder = Math.max(...entries.map((entry) => entry.order));
  return maxOrder + 1;
}

export function insertAndSortSidebarItem(existingContent, item) {
  const match = NAV_ARRAY_PATTERN.exec(existingContent);
  if (match === null) {
    throw new Error('Could not find SIDEBAR_NAV_ITEMS array in src/config/navigation.ts');
  }

  const entries = parseNavEntries(match[2]);
  const exists = entries.some((entry) => entry.id === item.id);
  if (!exists) {
    const rawBlock = [
      '{',
      `id: '${escapeSingleQuotes(item.id)}',`,
      `label: '${escapeSingleQuotes(item.label)}',`,
      `path: '${escapeSingleQuotes(item.path)}',`,
      `icon: '${escapeSingleQuotes(item.icon)}',`,
      `order: ${item.order},`,
      '}',
    ].join('\n');

    entries.push({
      id: item.id,
      order: item.order,
      raw: rawBlock,
    });
  }

  entries.sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return left.id.localeCompare(right.id);
  });

  const formattedBody = `\n${entries.map((entry) => formatNavEntryBlock(entry.raw)).join('\n')}`;
  const content = existingContent.replace(
    NAV_ARRAY_PATTERN,
    `${match[1]}${formattedBody}${match[3]}`,
  );

  return { content, added: !exists };
}

export function registerFeatureRouteAction(answers, config, plop) {
  const routesFile = path.resolve(config.path);
  const content = fs.readFileSync(routesFile, 'utf8');
  const kebab = plop.getHelper('dashCase')(answers.name);
  const pascal = plop.getHelper('pascalCase')(answers.name);
  const importLine = `import { ${pascal}Page } from '@/features/${kebab}';`;
  const routeEntry = `  { path: '/${kebab}', Component: ${pascal}Page },`;

  const hasImport = content.includes(importLine);
  const hasEntry = content.includes(`path: '/${kebab}'`);
  if (hasImport && hasEntry) {
    return `Skipped route /${kebab} (already registered)`;
  }

  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);

  if (!hasImport) {
    let lastImportIndex = -1;
    for (let index = 0; index < lines.length; index += 1) {
      if (lines[index]?.trimStart().startsWith('import ')) {
        lastImportIndex = index;
      }
    }
    if (lastImportIndex >= 0) {
      lines.splice(lastImportIndex + 1, 0, importLine);
    } else {
      lines.unshift(importLine);
    }
  }

  let updated = lines.join(eol);
  if (!hasEntry) {
    updated = updated.replace(FEATURE_ROUTES_PATTERN, (_full, open, body, close) => {
      const existingEntries = body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((line) => `  ${line}`);
      existingEntries.push(routeEntry);
      return `${open}${eol}${existingEntries.join(eol)}${eol}${close}`;
    });
  }

  fs.writeFileSync(routesFile, updated, 'utf8');
  return `Registered route /${kebab} in src/routes/index.tsx`;
}

export function registerSidebarNavItemAction(answers, config, plop) {
  const shouldShow =
    answers.showInSidebar === true ||
    String(answers.showInSidebar).trim().toLowerCase() === 'true';
  if (!shouldShow) {
    return 'Skipped sidebar entry (showInSidebar is false)';
  }

  const navFile = path.resolve(config.path);
  const content = fs.readFileSync(navFile, 'utf8');
  const kebab = plop.getHelper('dashCase')(answers.name);
  const orderValue = Number(answers.order);
  const result = insertAndSortSidebarItem(content, {
    id: kebab,
    label: answers.label,
    path: `/${kebab}`,
    icon: answers.icon,
    order: Number.isFinite(orderValue) ? orderValue : getNextSidebarOrder(navFile),
  });

  fs.writeFileSync(navFile, result.content, 'utf8');
  return result.added
    ? `Registered & sorted sidebar item "${answers.label}" (order ${orderValue})`
    : `Sorted existing sidebar items (${kebab} already present)`;
}

export function syncFeaturesAction() {
  const removed = syncFrontendFeatures();
  if (removed.length === 0) {
    return 'Feature routes and sidebar are in sync';
  }
  return `Pruned deleted features: ${removed.join(', ')}`;
}
