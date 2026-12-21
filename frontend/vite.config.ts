import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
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
});
