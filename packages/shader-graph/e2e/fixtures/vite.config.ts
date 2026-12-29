import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  server: {
    port: 5186,
    strictPort: true,
    fs: { allow: [path.resolve(__dirname, '../..')] },
  },
});
