import { build } from 'vite';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(__dirname, '../../../..');
const kampos = path.resolve(process.env.KAMPOS_PATH ?? path.resolve(repo, '../kampos'));
const dist = path.resolve(__dirname, 'dist');

await build({ configFile: path.resolve(__dirname, 'vite.config.ts'), logLevel: 'warn' });

const html = readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
const head = html.slice(html.indexOf('<title>'), html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + '<body>'.length, html.indexOf('</body>'));
writeFileSync(
  path.resolve(dist, 'index.html'),
  `${head.trim()}\n${body.trim().replace('./main.ts', './landing.js')}\n`,
);

const videos = [...html.matchAll(/data-src="([^"]+)"/g)].map(([, file]) => file);
[...new Set(videos)].forEach((file) =>
  copyFileSync(path.resolve(kampos, 'demo', file), path.resolve(dist, file)),
);
console.log(`built ${dist}`);
