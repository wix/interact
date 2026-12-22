import { defineConfig } from 'vitest/config';

// The browser tests start their own Vite server for the examples, in installed Chrome.
export default defineConfig({
  test: {
    include: ['e2e/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
