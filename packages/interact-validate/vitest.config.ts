import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    typecheck: {
      enabled: true,
      include: ['test/type-parity.spec.ts'],
      tsconfig: './tsconfig.test.json',
    },
  },
});
