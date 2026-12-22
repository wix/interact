import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { sources } from '../sources';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(__dirname, '../../..');

// kampos isn't a dependency: it loads from jsdelivr at a pinned version, or from KAMPOS_PATH.
const KAMPOS_CDN = 'https://cdn.jsdelivr.net/npm/kampos@0.16.0/+esm';
const localKampos = process.env.KAMPOS_PATH
  ? path.resolve(
      process.env.KAMPOS_PATH.endsWith('.js')
        ? process.env.KAMPOS_PATH
        : path.join(process.env.KAMPOS_PATH, 'index.js'),
    )
  : null;

const kampos = (): Plugin => ({
  name: 'interact-html-in-canvas-example-kampos',
  enforce: 'pre',
  resolveId(source) {
    if (source !== 'kampos') {
      return null;
    }
    return localKampos ?? { id: KAMPOS_CDN, external: true };
  },
});

// index.html lists the examples; every <name>/*.html is a page.
const pages = Object.fromEntries(
  readdirSync(__dirname, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'dist')
    .flatMap((entry) =>
      readdirSync(path.resolve(__dirname, entry.name))
        .filter((file) => file.endsWith('.html'))
        .map((file) => [
          `${entry.name}/${file.replace(/\.html$/, '')}`,
          path.resolve(__dirname, entry.name, file),
        ]),
    )
    .filter(([, file]) => existsSync(file)),
);

export default defineConfig({
  root: __dirname,
  plugins: [kampos()],
  resolve: { alias: sources },
  server: {
    port: 5181,
    fs: { allow: [repo, ...(localKampos ? [path.dirname(localKampos)] : [])] },
  },
  preview: {
    port: 5181,
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: { index: path.resolve(__dirname, 'index.html'), ...pages },
    },
  },
});
