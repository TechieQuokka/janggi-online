import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Workspace packages ship TypeScript source; alias them to source so Vite
// transpiles them as part of the app build.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@janggi/engine': resolve(__dirname, '../engine/src/index.ts'),
      '@janggi/protocol': resolve(__dirname, '../protocol/src/index.ts'),
      '@janggi/ai': resolve(__dirname, '../ai/src/index.ts'),
    },
  },
  // Mirror the production topology (web app and Worker on one domain) in dev:
  // proxy API/auth/WS to `wrangler dev`, so cookies are first-party and Google
  // OAuth can use http://localhost:5173/auth/google/callback as redirect URI.
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
      '/auth': 'http://localhost:8787',
      '/ws': { target: 'ws://localhost:8787', ws: true },
    },
  },
});
