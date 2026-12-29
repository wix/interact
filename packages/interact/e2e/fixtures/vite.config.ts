import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packages = path.resolve(__dirname, '../../..');

export default defineConfig({
  root: __dirname,
  resolve: {
    alias: {
      '@wix/interact/web': path.resolve(packages, 'interact/src/web/index.ts'),
      '@wix/motion-presets': path.resolve(packages, 'motion-presets/src/index.ts'),
      '@wix/motion': path.resolve(packages, 'motion/src/index.ts'),
    },
  },
  define: {
    __DEV__: true,
  },
  build: {
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        'scroll-state': path.resolve(__dirname, 'scroll-state.html'),
      },
    },
  },
  server: {
    port: 5175,
  },
});
