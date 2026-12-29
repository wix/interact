import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    lib: {
      entry: { index: path.resolve(__dirname, 'src/index.ts') },
      formats: ['es', 'cjs'],
    },
    sourcemap: true,
    rollupOptions: {
      output: {
        entryFileNames: '[format]/[name].js',
        compact: true,
      },
    },
  },
});
