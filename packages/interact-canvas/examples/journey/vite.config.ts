import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repo = path.resolve(__dirname, '../../../..');
const kampos = path.resolve(process.env.KAMPOS_PATH ?? path.resolve(repo, '../kampos'));

export default defineConfig({
  root: __dirname,
  publicDir: path.resolve(kampos, 'demo'),
  resolve: {
    alias: {
      kampos: path.resolve(kampos, 'index.js'),
      ...(process.env.THREE_PATH ? { three: path.resolve(process.env.THREE_PATH) } : {}),
      '@wix/interact': path.resolve(repo, 'packages/interact/src/index.ts'),
      '@wix/motion': path.resolve(repo, 'packages/motion/src/index.ts'),
      '@wix/motion-presets': path.resolve(repo, 'packages/motion-presets/src/index.ts'),
    },
  },
  server: {
    port: 5178,
    fs: {
      allow: [
        repo,
        kampos,
        ...(process.env.THREE_PATH ? [path.dirname(process.env.THREE_PATH)] : []),
      ],
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'main.ts'),
      output: { entryFileNames: 'landing.js', format: 'es' },
    },
  },
});
