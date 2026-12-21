import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateModules } from '../../src/cli/commands/make-modules.js';
import {
  pruneMissingModuleRoutes,
  watchAndPruneModuleRoutes,
} from '../../src/cli/commands/sync-routes.js';
import {
  DEFAULT_STUBS_DIR,
  MODULE_LAYERS,
  buildPrunedRoutesContent,
  buildUpdatedRoutesContent,
  loadModuleStubs,
  renderStubTemplate,
  resolveModuleNames,
} from '../../src/cli/lib/module-stubs.js';

describe('module-stubs', () => {
  test('resolveModuleNames normalizes multiple casing styles and rejects invalid input', () => {
    expect(resolveModuleNames('products')).toEqual({
      kebab: 'products',
      pascal: 'Products',
      camel: 'products',
      snake: 'products',
    });

    expect(resolveModuleNames('action_drafts')).toEqual({
      kebab: 'action-drafts',
      pascal: 'ActionDrafts',
      camel: 'actionDrafts',
      snake: 'action_drafts',
    });

    expect(resolveModuleNames('ActionDraft')).toEqual({
      kebab: 'action-draft',
      pascal: 'ActionDraft',
      camel: 'actionDraft',
      snake: 'action_draft',
    });

    expect(resolveModuleNames('purchase-orders')).toEqual({
      kebab: 'purchase-orders',
      pascal: 'PurchaseOrders',
      camel: 'purchaseOrders',
      snake: 'purchase_orders',
    });

    expect(() => resolveModuleNames('')).toThrow();
    expect(() => resolveModuleNames('../evil')).toThrow();
    expect(() => resolveModuleNames('123bad')).toThrow();
    expect(() => resolveModuleNames('bad/name')).toThrow();
  });

  test('all crud and minimal stubs render without leftover placeholders or comments', async () => {
    const names = resolveModuleNames('action_drafts');
    for (const variant of ['crud', 'minimal'] as const) {
      const stubs = await loadModuleStubs(variant, DEFAULT_STUBS_DIR);
      expect(stubs.length).toBe(MODULE_LAYERS.length);
      for (const stub of stubs) {
        const rendered = renderStubTemplate(stub.content, names);
        expect(rendered).not.toContain('{{');
        expect(rendered).not.toContain('}}');
        expect(/^\s*\/\//m.test(rendered)).toBe(false);
        expect(/\/\*/.test(rendered)).toBe(false);
      }
    }
  });

  test('buildUpdatedRoutesContent registers routes idempotently', () => {
    const initial = "import { Hono } from 'hono';\n\nexport const apiRoutes = new Hono();\n";
    const firstNames = resolveModuleNames('products');
    const first = buildUpdatedRoutesContent(initial, firstNames);
    expect(first.changed).toBe(true);
    expect(first.content).toContain("import { productsRoute } from '../modules/products/products.route.js';");
    expect(first.content).toContain("apiRoutes.route('/products', productsRoute);");

    const repeated = buildUpdatedRoutesContent(first.content, firstNames);
    expect(repeated.changed).toBe(false);
    expect(repeated.content).toBe(first.content);

    const secondNames = resolveModuleNames('action_drafts');
    const second = buildUpdatedRoutesContent(first.content, secondNames);
    expect(second.changed).toBe(true);
    expect(second.content).toContain("import { actionDraftsRoute } from '../modules/action-drafts/action-drafts.route.js';");
    expect(second.content).toContain("apiRoutes.route('/action-drafts', actionDraftsRoute);");
  });

  test('generateModules creates CRUD and minimal modules, supports multi-module, and guards overwrite', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'artha-make-modules-'));
    const modulesDir = join(tempDir, 'modules');
    const routesFile = join(tempDir, 'routes-index.ts');
    await writeFile(routesFile, "import { Hono } from 'hono';\n\nexport const apiRoutes = new Hono();\n", 'utf8');

    try {
      const results = await generateModules({
        names: ['products', 'action_drafts'],
        variant: 'crud',
        registerRoutes: true,
        force: false,
        modulesDir,
        stubsDir: DEFAULT_STUBS_DIR,
        routesFile,
      });

      expect(results.length).toBe(2);
      expect(results[0]?.files.length).toBe(6);
      expect(results[1]?.files.length).toBe(6);

      const routesText = await readFile(routesFile, 'utf8');
      expect(routesText).toContain("apiRoutes.route('/products', productsRoute);");
      expect(routesText).toContain("apiRoutes.route('/action-drafts', actionDraftsRoute);");

      const controllerText = await readFile(join(modulesDir, 'products', 'products.controller.ts'), 'utf8');
      expect(controllerText).toContain('handleCreateProducts');

      await expect(
        generateModules({
          names: ['new-item', 'products'],
          variant: 'crud',
          registerRoutes: true,
          force: false,
          modulesDir,
          stubsDir: DEFAULT_STUBS_DIR,
          routesFile,
        }),
      ).rejects.toThrow(/overwrite/i);

      await expect(readFile(join(modulesDir, 'new-item', 'new-item.dto.ts'), 'utf8')).rejects.toThrow();

      const minimalResults = await generateModules({
        names: ['health-check'],
        variant: 'minimal',
        registerRoutes: false,
        force: false,
        modulesDir,
        stubsDir: DEFAULT_STUBS_DIR,
        routesFile,
      });
      expect(minimalResults[0]?.routeRegistered).toBe(false);
      const minimalRoute = await readFile(join(modulesDir, 'health-check', 'health-check.route.ts'), 'utf8');
      expect(minimalRoute).toContain('handleGetHealthCheck');
      expect(minimalRoute).not.toContain('handleCreate');
      expect(await readFile(routesFile, 'utf8')).toBe(routesText);

      await generateModules({
        names: ['products'],
        variant: 'minimal',
        registerRoutes: true,
        force: true,
        modulesDir,
        stubsDir: DEFAULT_STUBS_DIR,
        routesFile,
      });
      const overwritten = await readFile(join(modulesDir, 'products', 'products.route.ts'), 'utf8');
      expect(overwritten).toContain('handleGetProducts');
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  test('buildPrunedRoutesContent removes only deleted module imports and route registrations', () => {
    const content = [
      "import { Hono } from 'hono';",
      "import { productsRoute } from '../modules/products/products.route.js';",
      "import { contactsRoute } from '../modules/contacts/contacts.route.js';",
      '',
      'export const apiRoutes = new Hono();',
      '',
      "apiRoutes.route('/products', productsRoute);",
      "apiRoutes.route('/contacts', contactsRoute);",
      '',
    ].join('\n');

    const pruned = buildPrunedRoutesContent(content, (kebab) => kebab === 'contacts');
    expect(pruned.changed).toBe(true);
    expect(pruned.removedModules).toEqual(['products']);
    expect(pruned.content).not.toContain('productsRoute');
    expect(pruned.content).not.toContain("'/products'");
    expect(pruned.content).toContain('contactsRoute');
    expect(pruned.content).toContain("apiRoutes.route('/contacts', contactsRoute);");

    const unchanged = buildPrunedRoutesContent(pruned.content, (kebab) => kebab === 'contacts');
    expect(unchanged.changed).toBe(false);
    expect(unchanged.removedModules).toEqual([]);
  });

  test('pruneMissingModuleRoutes and watcher remove routes when module folder is deleted', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'artha-prune-routes-'));
    const modulesDir = join(tempDir, 'modules');
    const routesFile = join(tempDir, 'routes-index.ts');
    await writeFile(routesFile, "import { Hono } from 'hono';\n\nexport const apiRoutes = new Hono();\n", 'utf8');

    await generateModules({
      names: ['products', 'contacts'],
      variant: 'minimal',
      registerRoutes: true,
      force: false,
      modulesDir,
      stubsDir: DEFAULT_STUBS_DIR,
      routesFile,
    });

    const stopWatcher = watchAndPruneModuleRoutes({ modulesDir, routesFile });
    try {
      await rm(join(modulesDir, 'products'), { recursive: true, force: true });

      let afterWatch = await readFile(routesFile, 'utf8');
      for (let attempt = 0; attempt < 25 && afterWatch.includes('productsRoute'); attempt += 1) {
        await Bun.sleep(40);
        afterWatch = await readFile(routesFile, 'utf8');
      }

      expect(afterWatch).not.toContain('productsRoute');
      expect(afterWatch).toContain('contactsRoute');

      stopWatcher();
      await rm(join(modulesDir, 'contacts'), { recursive: true, force: true });
      const removed = await pruneMissingModuleRoutes({ modulesDir, routesFile });
      expect(removed).toEqual(['contacts']);

      const finalRoutes = await readFile(routesFile, 'utf8');
      expect(finalRoutes).not.toContain('contactsRoute');
      expect(finalRoutes).toContain('export const apiRoutes = new Hono();');
    } finally {
      stopWatcher();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
