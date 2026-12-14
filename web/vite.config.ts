import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Застосунок читає mock-дані й зони з ../shared, тому dev-серверу треба дозволити доступ туди.
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  server: {
    port: 5173,
    fs: { allow: [repoRoot] },
    proxy: { '/ws/sea': { target: 'ws://127.0.0.1:8000', ws: true } },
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
