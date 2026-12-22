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
      '@wix/interact': path.resolve(packages, 'interact/src/index.ts'),
      '@wix/motion': path.resolve(packages, 'motion/src/index.ts'),
      '@wix/motion-presets': path.resolve(packages, 'motion-presets/src/index.ts'),
    },
  },
  server: {
    port: 5175,
  },
});
