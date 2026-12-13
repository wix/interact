#!/usr/bin/env node
/**
 * vx-refmask — turn Figma reference renders into a compact paint baseline.
 *
 * Geometry checks cannot see paint. An example can have every element in exactly the right
 * place and still be wrong: the wrong circle filled, a stroke that vanished, two shapes in
 * the wrong z-order. Comparing the rendered GOLD MASK against the design catches that class,
 * and it is what caught the scrollytelling example painting the highlight on the wrong circle
 * in two of its ten frames.
 *
 * The renders themselves are not worth keeping — ten 493px PNGs is ~490KB, and they are
 * regenerable from Figma. What the check actually consumes is a boolean mask over a band of
 * rows, which RLE-compresses to a few KB because the shapes are smooth. So this writes the
 * mask and you throw the PNGs away.
 *
 *   node vx-refmask.mjs --out <file.json> --band <y0>,<y1> <render1.png> <render2.png> …
 *
 *   --band y0,y1   rows to compare, half-open. Exclude bands that are DELIBERATELY different
 *                  from the design: the chrome labels if they were re-worded, and the host
 *                  control panel, which the example never draws.
 *   --tol          gold-detection tolerance, default is the set's own palette test
 *
 * Renders in argument order become frames 0…n-1, matching pose order in the sidecar.
 * Requires `sips` (macOS) to decode PNG — the same dependency-free route vx-verify uses.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';

const argv = process.argv.slice(2);
const flag = (n, d = null) => { const i = argv.indexOf(n); return i === -1 ? d : argv[i + 1]; };
const out = flag('--out');
const band = (flag('--band', '0,0')).split(',').map(Number);
const pngs = argv.filter((a) => /\.png$/i.test(a));

if (!out || !pngs.length || band[1] <= band[0]) {
  console.error('usage: node vx-refmask.mjs --out baseline.json --band 62,392 f01.png f02.png …');
  process.exit(2);
}

/* sips writes 24bpp with rows padded to 4 bytes, or 32bpp, depending on the source. Read the
   header rather than assuming — assuming cost me a wrong diff and a confusing bug hunt. */
function readBmp(path) {
  const b = readFileSync(path);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hh = b.readInt32LE(22);
  const bpp = b.readUInt16LE(28);
  const flip = hh > 0, h = Math.abs(hh), bytes = bpp / 8;
  const stride = Math.ceil(w * bytes / 4) * 4;
  return {
    w, h,
    px(x, y) {
      const row = flip ? h - 1 - y : y;
      const i = off + row * stride + x * bytes;
      return [b[i + 2], b[i + 1], b[i]];
    },
  };
}

/* The set's gold is #ffd882 on a #111 ground. The window is wide enough to accept the
   antialiased interior of a gold shape but reject a 50%-blended dot of the lattice, which
   lands near (136, 117, 74) and must NOT read as gold or every frame matches everything. */
export const isGold = ([r, g, b]) => r > 190 && g > 150 && b > 60 && b < 210;

function maskRuns(img, y0, y1) {
  const rows = [];
  for (let y = y0; y < y1; y++) {
    const runs = [];
    let start = -1;
    for (let x = 0; x < img.w; x++) {
      const on = isGold(img.px(x, y));
      if (on && start < 0) start = x;
      else if (!on && start >= 0) { runs.push(start, x - start); start = -1; }
    }
    if (start >= 0) runs.push(start, img.w - start);
    rows.push(runs);
  }
  return rows;
}

const tmp = mkdtempSync(join(tmpdir(), 'vx-refmask-'));
const frames = [];
let w = 0, h = 0, cells = 0;
try {
  for (const [i, png] of pngs.entries()) {
    const bmp = join(tmp, `r${i}.bmp`);
    execFileSync('sips', ['-s', 'format', 'bmp', png, '--out', bmp], { stdio: 'ignore' });
    const img = readBmp(bmp);
    if (!w) { w = img.w; h = img.h; }
    if (img.w !== w || img.h !== h) throw new Error(`${basename(png)} is ${img.w}×${img.h}, expected ${w}×${h}`);
    const rows = maskRuns(img, band[0], band[1]);
    const on = rows.reduce((s, r) => s + r.filter((_, k) => k % 2).reduce((a, b) => a + b, 0), 0);
    cells += rows.reduce((s, r) => s + r.length, 0);
    frames.push(rows);
    console.log(`  frame ${String(i + 1).padStart(2)}  ${basename(png)}  ${on} gold px in band`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const payload = { width: w, height: h, band, frames };
writeFileSync(out, JSON.stringify(payload));
const kb = (readFileSync(out).length / 1024).toFixed(1);
console.log(`\n${pngs.length} frames → ${out}  (${kb} KB, ${cells} runs)`);
console.log('The source PNGs are no longer needed; regenerate from Figma if the design changes.\n');
