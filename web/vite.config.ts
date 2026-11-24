import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Застосунок читає mock-дані й зони з ../shared, тому dev-серверу треба дозволити доступ туди.
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  server: {
    port: 5173,
    fs: { allow: [repoRoot] },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: { ol: ['ol'], milsymbol: ['milsymbol'] },
      },
    },
  },
});
