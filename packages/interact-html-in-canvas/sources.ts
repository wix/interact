import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packages = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The workspace packages, from source, so the tests and examples need no build. */
export const sources = {
  '@wix/interact-canvas/kampos': path.resolve(packages, 'interact-canvas/src/kampos.ts'),
  '@wix/interact-canvas': path.resolve(packages, 'interact-canvas/src/index.ts'),
  '@wix/interact-validate': path.resolve(packages, 'interact-validate/src/index.ts'),
  '@wix/interact': path.resolve(packages, 'interact/src/index.ts'),
  '@wix/motion-presets': path.resolve(packages, 'motion-presets/src/index.ts'),
  '@wix/motion': path.resolve(packages, 'motion/src/index.ts'),
};
