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
});
