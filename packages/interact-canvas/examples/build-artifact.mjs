import { build } from 'vite';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const page = process.argv[2];
const KAMPOS_MEDIA =
  'https://cdn.jsdelivr.net/gh/wix-incubator/kampos@7c3f9225de4bf4679fb80e85766aa928bfb5dde2/demo/';

if (!['landing', 'journey', 'kampos'].includes(page)) {
  throw new Error('Usage: node examples/build-artifact.mjs <landing|journey|kampos>');
}

process.env.EXAMPLE_ARTIFACT = page;
process.env.VITE_MEDIA_BASE = './';
const dist = path.resolve(__dirname, page, 'dist');
await build({ configFile: path.resolve(__dirname, 'vite.config.ts'), logLevel: 'warn' });

const html = readFileSync(path.resolve(__dirname, page, 'index.html'), 'utf8');
const head = html.slice(html.indexOf('<title>'), html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + '<body>'.length, html.indexOf('</body>'));
writeFileSync(
  path.resolve(dist, 'index.html'),
  `${head.trim()}\n${body.trim().replace('./main.ts', './page.js')}\n`,
);

const videos = [...new Set([...html.matchAll(/data-src="([^"]+)"/g)].map(([, file]) => file))];
await Promise.all(
  videos.map(async (file) => {
    const target = path.resolve(dist, file);
    if (process.env.KAMPOS_PATH) {
      copyFileSync(path.resolve(process.env.KAMPOS_PATH, 'demo', file), target);
      return;
    }
    const response = await fetch(`${KAMPOS_MEDIA}${file}`);
    writeFileSync(target, Buffer.from(await response.arrayBuffer()));
  }),
);
console.log(`built ${dist}`);
