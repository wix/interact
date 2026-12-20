import { packageDocs } from './routes.js';
import { watch } from 'node:fs';
import { preview } from 'vite';
import { build } from './build.js';

build();
const server = await preview({
  appType: 'mpa',
  preview: { port: 4173, strictPort: true, headers: { 'Cache-Control': 'no-store' } },
});
server.printUrls();

let timer;
function rebuild() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      build();
    } catch (error) {
      console.error(error);
    }
  }, 100);
}

// Watch the containing directory so editors can atomically replace the YAML file.
watch('.', (_, name) => {
  if (name === 'navigation.yaml') rebuild();
});
for (const dir of [packageDocs, 'content', 'templates', 'design-system/docs', 'visual-examples']) {
  watch(dir, { recursive: true }, rebuild);
}
