import { defineConfig, type Plugin } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repo = path.resolve(__dirname, '../../..');
const artifact = process.env.EXAMPLE_ARTIFACT;

const LIBRARIES: Record<string, { env: string; cdn: string }> = {
  kampos: { env: 'KAMPOS_PATH', cdn: 'https://cdn.jsdelivr.net/npm/kampos@0.16.0/+esm' },
  three: {
    env: 'THREE_PATH',
    cdn: 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',
  },
};

const localLibrary = (name: string) => {
  const local = process.env[LIBRARIES[name].env];
  if (!local) {
    return null;
  }
  return name === 'kampos' && !local.endsWith('.js')
    ? path.resolve(local, 'index.js')
    : path.resolve(local);
};

const libraries = (): Plugin => ({
  name: 'interact-canvas-example-libraries',
  enforce: 'pre',
  resolveId(source) {
    if (!(source in LIBRARIES)) {
      return null;
    }
    return localLibrary(source) ?? { id: LIBRARIES[source].cdn, external: true };
  },
});

const localDirectories = Object.keys(LIBRARIES)
  .map(localLibrary)
  .filter((file): file is string => !!file)
  .map((file) => path.dirname(file));

export default defineConfig({
  root: __dirname,
  plugins: [libraries()],
  resolve: {
    alias: {
      '@wix/interact': path.resolve(repo, 'packages/interact/src/index.ts'),
      '@wix/motion': path.resolve(repo, 'packages/motion/src/index.ts'),
      '@wix/motion-presets': path.resolve(repo, 'packages/motion-presets/src/index.ts'),
    },
  },
  server: {
    port: 5180,
    fs: { allow: [repo, ...localDirectories] },
  },
  preview: {
    port: 5180,
  },
  build: artifact
    ? {
        outDir: path.resolve(__dirname, artifact, 'dist'),
        emptyOutDir: true,
        rollupOptions: {
          input: path.resolve(__dirname, artifact, 'main.ts'),
          output: { entryFileNames: 'page.js', format: 'es' },
        },
      }
    : {
        outDir: path.resolve(__dirname, 'dist'),
        emptyOutDir: true,
        rollupOptions: {
          input: {
            index: path.resolve(__dirname, 'index.html'),
            kampos: path.resolve(__dirname, 'kampos/index.html'),
            landing: path.resolve(__dirname, 'landing/index.html'),
            journey: path.resolve(__dirname, 'journey/index.html'),
          },
        },
      },
});
