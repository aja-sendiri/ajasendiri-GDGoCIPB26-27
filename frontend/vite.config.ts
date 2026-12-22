import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite-plus';
import {
  syncFrontendFeatures,
  watchAndPruneFrontendFeatures,
} from './plop-helpers/sync-features.js';

function syncFeaturesPlugin(): Plugin {
  let stopWatcher: (() => void) | undefined;

  return {
    name: 'artha-sync-features',
    buildStart() {
      syncFrontendFeatures();
    },
    configureServer() {
      syncFrontendFeatures();
      stopWatcher = watchAndPruneFrontendFeatures();
    },
    closeBundle() {
      stopWatcher?.();
      stopWatcher = undefined;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), syncFeaturesPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  check: {
    fmt: false,
  },
  lint: {
    plugins: ['oxc', 'typescript', 'react'],
    categories: {
      correctness: 'error',
    },
    env: {
      browser: true,
    },
    ignorePatterns: ['dist/**'],
    options: {
      typeAware: false,
      typeCheck: false,
    },
    rules: {
      'react/rules-of-hooks': 'error',
      'react/exhaustive-deps': 'warn',
      'react/static-components': 'error',
      'react/use-memo': 'error',
      'react/preserve-manual-memoization': 'error',
      'react/incompatible-library': 'warn',
      'react/immutability': 'error',
      'react/globals': 'error',
      'react/refs': 'error',
      'react/set-state-in-effect': 'error',
      'react/error-boundaries': 'error',
      'react/purity': 'error',
      'react/set-state-in-render': 'error',
      'react/unsupported-syntax': 'warn',
      'react/only-export-components': ['error', { allowConstantExport: true }],
      'typescript/no-explicit-any': 'error',
      'typescript/no-empty-object-type': 'error',
      'typescript/ban-ts-comment': 'error',
    },
    overrides: [
      {
        files: ['src/components/ui/**/*.{ts,tsx}'],
        rules: {
          'react/only-export-components': 'off',
        },
      },
    ],
  },
});
