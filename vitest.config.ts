import { defineConfig } from 'vitest/config';

// Root test run covers the framework-free packages. The web package has its own
// Vite config (React plugin + aliases), so it is tested via its own `vitest run`.
export default defineConfig({
  test: {
    include: ['packages/engine/**/*.test.ts', 'packages/ai/**/*.test.ts'],
  },
});
