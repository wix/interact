import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repo = path.resolve(__dirname, '../../../..');
const kampos = path.resolve(process.env.KAMPOS_PATH ?? path.resolve(repo, '../kampos'));

export default defineConfig({
  root: __dirname,
  resolve: {
    alias: {
      kampos: path.resolve(kampos, 'index.js'),
      '@kampos-media': path.resolve(kampos, 'demo'),
      '@wix/interact': path.resolve(repo, 'packages/interact/src/index.ts'),
      '@wix/motion': path.resolve(repo, 'packages/motion/src/index.ts'),
    },
  },
  server: {
    port: 5176,
    fs: { allow: [repo, kampos] },
  },
});
