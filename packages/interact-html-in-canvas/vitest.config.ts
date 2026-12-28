import { defineConfig } from 'vitest/config';
import { sources } from './sources';

export default defineConfig({
  resolve: { alias: sources },
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
