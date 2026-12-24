#!/usr/bin/env node
/**
 * vx-verify — geometry / chrome / console checks for a visual example.
 *
 * Screenshots do not catch the things that break these examples. What breaks them is
 * numeric: an object that drifts off centre as the frame changes shape, chrome that
 * scales when it should not, a rule silently lost in a refactor. This drives real
 * Chrome over CDP and asserts the numbers at several frame shapes.
 *
 * Zero dependencies: Node's global WebSocket (22+) talks to CDP directly.
 *
 *   node vx-verify.mjs <file.html> [options]
 *
 *   --object <sel>     the object's root. Default: [data-vx-object], else .vx-stage
 *   --shapes <list>    WxH,WxH,…  default 493x493,1435x511,2400x500,500x800
 *   --click            dispatch a REAL mouse click at the object's centre and
 *                      sample its transform before / 70ms / 700ms after
 *   --baseline <f>     write the measurements to <f> as JSON
 *   --diff <f>         compare against a baseline written earlier and report drift
 *   --poses <f>        a design sidecar (see below): checks POSE FIDELITY and PAINT
 *   --json             machine-readable output only
 *   --keep             leave the browser open (debugging the harness itself)
 *
 * Exit code is 1 if any check fails, so it can gate a commit.
 *
 * ── --poses, for an example built from designed keyframes ──────────────────
 * Everything above checks the frame and its chrome. It cannot check whether the example
 * actually reproduces the DESIGN, and that is where the real errors live. Point --poses at
 * `<example>.baseline.json` and it adds two checks:
 *
 *   pose fidelity — scrub to progress i/(n-1) and assert every item sits on the design's
 *                   coordinates for keyframe i. This catches interpolation that lands
 *                   between poses instead of on them, and it simultaneously proves the
 *                   scroll range maps onto 0…1 the way the example assumes.
 *   paint         — compare the rendered gold mask against the design's, per keyframe.
 *                   Geometry cannot see the wrong shape being filled, a lost stroke or a
 *                   z-order swap; this can. Build the mask with vx-refmask.mjs.
 *
 * Sidecar shape:
 *   { poses: { scroller, rail, items, origin, side, frames: [ [[x,y] × items] × n ] },
 *     paint: { width, height, band: [y0,y1], frames: [ [ [start,len,…] × rows ] × n ] },
 *     knownDeviations: [ { frames: [1-based…], reason } ] }
 *
 * `knownDeviations` is not a way to silence a failure — it names frames the design itself is
 * inconsistent about, so a low score there reads as expected rather than as a regression.
 *
 * Both checks sample AT the keyframes and say nothing about the path between them. Proven by
 * negative test: skewing the segment easing leaves every pose exact, because any sane easing
 * still maps 0 → 0. So a broken tween — chords instead of arcs, a stutter, a circle taking the
 * long way round — passes all of this. Watch the motion; the numbers cannot.
 */

import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

/* Decode a BMP that sips produced from a PNG. sips picks 24bpp (rows padded to a 4-byte
   boundary) or 32bpp depending on the source, so read the header rather than assuming —
   assuming one cost a wrong diff and a confusing bug hunt. */
function readBmp(path) {
  const b = readFileSync(path);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hh = b.readInt32LE(22);
  const bpp = b.readUInt16LE(28);
  const flip = hh > 0, h = Math.abs(hh), bytes = bpp / 8;
  const stride = Math.ceil(w * bytes / 4) * 4;
  return { w, h, px(x, y) {
    const row = flip ? h - 1 - y : y;
    const i = off + row * stride + x * bytes;
    return [b[i + 2], b[i + 1], b[i]];
  } };
}

/* The set's gold, #ffd882 on a #111 ground. The window accepts the antialiased interior of a
   gold shape but rejects a 50%-blended dot of the lattice (~136,117,74) — if the lattice read
   as gold, every frame would match every other. Keep in step with vx-refmask.mjs. */
const isGold = ([r, g, b]) => r > 190 && g > 150 && b > 60 && b < 210;

/* ── args ─────────────────────────────────────────────────────────────────── */

const argv = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = argv.indexOf(name);
  return i === -1 ? fallback : argv[i + 1];
};
const has = (name) => argv.includes(name);

const file = argv.find((a) => /\.html?$/i.test(a));
if (!file) {
  console.error('usage: node vx-verify.mjs <file.html> [--object sel] [--shapes 493x493,…] [--click] [--baseline f] [--diff f] [--json]');
  process.exit(2);
}

const OBJECT = flag('--object', null);
const SHAPES = (flag('--shapes', '493x493,1435x511,2400x500,500x800'))
  .split(',')
  .map((s) => {
    const [w, h] = s.trim().split('x').map(Number);
    return { w, h, label: `${w}×${h}` };
  });
const QUIET = has('--json');
const url = pathToFileURL(resolve(file)).href;

/* The design's own side. Every measurement in the set is a Figma pixel / 4.93, so at
   493×493 the numbers should read back as the Figma values themselves. */
const DESIGN = 493;

/* ── chrome launch ────────────────────────────────────────────────────────── */

const CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  `${process.env.HOME}/.cache/puppeteer/chrome/mac_arm-127.0.6533.72/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
];

function findChrome() {
  for (const p of CANDIDATES) {
    try { readFileSync(p, { flag: 'r' }); return p; } catch { /* next */ }
  }
  throw new Error('No Chrome found. Edit CANDIDATES in vx-verify.mjs.');
}

const chrome = spawn(findChrome(), [
  '--headless=new',
  '--remote-debugging-port=0',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--hide-scrollbars',            // an example is an iframe; host scrollbars would skew widths
  '--force-device-scale-factor=1',
  '--allow-file-access-from-files',
  `--user-data-dir=${process.env.TMPDIR || '/tmp'}/vx-verify-${process.pid}`,
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const wsUrl = await new Promise((ok, fail) => {
  let buf = '';
  const t = setTimeout(() => fail(new Error('Chrome did not report a DevTools endpoint')), 20000);
  chrome.stderr.on('data', (d) => {
    buf += d;
    const m = buf.match(/ws:\/\/\S+/);
    if (m) { clearTimeout(t); ok(m[0]); }
  });
});

/* ── minimal CDP client ───────────────────────────────────────────────────── */

const ws = new WebSocket(wsUrl);
await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));

let nextId = 1;
const pending = new Map();
const listeners = [];

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? fail(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`)) : ok(msg.result);
  } else if (msg.method) {
    for (const fn of listeners) fn(msg);
  }
});

const send = (method, params = {}, sessionId) =>
  new Promise((ok, fail) => {
    const id = nextId++;
    pending.set(id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

const on = (fn) => listeners.push(fn);
const once = (pred) => new Promise((ok) => {
  const fn = (m) => { if (pred(m)) { listeners.splice(listeners.indexOf(fn), 1); ok(m); } };
  on(fn);
});
/* Chrome's own clock, so the harness never depends on Date.now() in the host. */
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cdp = (method, params) => send(method, params, sessionId);

await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Log.enable');
await cdp('Page.setLifecycleEventsEnabled', { enabled: true });

/* ── console capture ──────────────────────────────────────────────────────── */

let console_ = [];
const text = (a) => (a.value !== undefined ? String(a.value) : a.description || a.type);
on((m) => {
  if (m.sessionId !== sessionId) return;
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) {
    console_.push({ level: m.params.type, text: m.params.args.map(text).join(' ') });
  }
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) {
    console_.push({ level: m.params.entry.level, text: m.params.entry.text });
  }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    console_.push({ level: 'exception', text: d.exception?.description || d.text });
  }
});

/* ── the probe, evaluated in the page ─────────────────────────────────────── */

const PROBE = (objectSel) => `(() => {
  const pick = ${JSON.stringify(objectSel)}
    || (document.querySelector('[data-vx-object]') ? '[data-vx-object]' : '.vx-stage');
  const obj = document.querySelector(pick);
  /* Two different boxes, because they answer two different questions. CENTRING is about the
     object's frame — a stage may be deliberately larger than the viewport with its content
     inset, and it is that stage which must stay dead-centre. FITTING is about what actually
     paints. Mark the painted content with data-vx-extent when the two differ; otherwise both
     checks use the same box. */
  const ext = document.querySelector('[data-vx-extent]') || obj;
  const tagL = document.querySelector('.vx-tag--left');
  const tagR = document.querySelector('.vx-tag--right');
  const anyTag = document.querySelector('.vx-tag');
  const field = document.querySelector('.vx-field');
  const cs = (el) => el ? getComputedStyle(el) : null;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2),
             cx: +(r.x + r.width / 2).toFixed(2), cy: +(r.y + r.height / 2).toFixed(2) };
  };
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? +n.toFixed(4) : null; };

  /* --vx-u0 / --vx-u are min() expressions, and getComputedStyle().getPropertyValue()
     hands back an UNRESOLVED custom property — the literal "min(1vw, 1vh)" string, not a
     length. The only way to read the resolved value is to make the browser lay something
     out with it. 100 units, so a sub-pixel rounding of one unit does not swamp the read. */
  const unit = (name) => {
    const probe = document.createElement('div');
    /* Plain concatenation, not a template literal: this whole probe is itself inside a
       template literal on the host side, and a nested backtick would terminate it. */
    probe.style.cssText = 'position:fixed;top:-9999px;left:0;height:0;width:calc(var(' + name + ') * 100)';
    document.body.appendChild(probe);
    const w = probe.getBoundingClientRect().width / 100;
    probe.remove();
    return w > 0 ? +w.toFixed(4) : null;
  };

  const fieldCs = cs(field);
  const fieldBox = box(field);

  return {
    objectSelector: pick,
    objectFound: !!obj,
    viewport: { w: innerWidth, h: innerHeight },
    object: box(obj),
    extent: box(ext),
    extentSeparate: ext !== obj,
    units: { u0: unit('--vx-u0'), u: unit('--vx-u') },
    chrome: {
      typePx:   anyTag ? px(cs(anyTag).fontSize) : null,
      plateH:   anyTag ? +anyTag.getBoundingClientRect().height.toFixed(2) : null,
      transform: anyTag ? cs(anyTag).textTransform : null,
      insetLeft:  tagL ? +tagL.getBoundingClientRect().left.toFixed(2) : null,
      insetRight: tagR ? +(innerWidth - tagR.getBoundingClientRect().right).toFixed(2) : null,
      tagCount: document.querySelectorAll('.vx-tag').length,
    },
    field: fieldCs ? {
      pitch: px(fieldCs.backgroundSize.split(' ')[0]),
      insetX: fieldBox ? +fieldBox.x.toFixed(2) : null,
      insetY: fieldBox ? +fieldBox.y.toFixed(2) : null,
      spansWidth: fieldBox ? +(fieldBox.w + 2 * fieldBox.x - innerWidth).toFixed(1) : null,
    } : null,
    overflowY: getComputedStyle(document.body).overflowY,
    animations: document.getAnimations().length,
    interactElements: document.querySelectorAll('interact-element').length,
    /* Every .vx-tag's text and box — this is the table that catches a quietly lost rule. */
    tags: [...document.querySelectorAll('.vx-tag')].map((t) => ({
      text: t.textContent.trim().slice(0, 24), ...box(t),
    })),
  };
})()`;

/* A fingerprint of everything the object subtree paints. Any effect an example can carry
   — a transform, a fade, a fill/stroke swap, a scrubbed custom effect writing inline
   styles — moves at least one of these, so a change here is proof the interaction ran and
   no change is proof it did not. */
const SIGNATURE = (objectSel) => `(() => {
  const root = document.querySelector(${JSON.stringify(objectSel)});
  if (!root) return { paint: '', nodes: 0, animations: document.getAnimations().length };
  const nodes = [root, ...root.querySelectorAll('*')];
  const paint = nodes.map((el) => {
    const c = getComputedStyle(el);
    return [c.transform, c.opacity, c.fill, c.stroke, c.backgroundColor,
            c.color, c.rotate, c.scale, c.translate].join('|');
  }).join('//');
  return { paint, nodes: nodes.length, animations: document.getAnimations().length };
})()`;

/* Wait for entrance animations to land before measuring anything.
   An example with a viewEnter trigger starts animating the moment it loads, so a fixed
   settle delay samples it at a random point mid-flight — and SNAP overshoots past its end
   value, which inflated one composition's measured extent by 10px and read as an overflow.
   Poll instead. Infinite animations (a `state` ratchet) never finish, so this is a ceiling
   rather than a requirement: proceed either way once nothing is still arriving. */
async function settle(maxMs = 2600) {
  const step = 120;
  for (let t = 0; t < maxMs; t += step) {
    const busy = await evaluate(`document.getAnimations()
      .filter((a) => a.playState === 'running' && a.effect
                     && a.effect.getComputedTiming().iterations !== Infinity).length`);
    if (!busy) return t;
    await wait(step);
  }
  return maxMs;
}

async function evaluate(expr) {
  const { result, exceptionDetails } = await cdp('Runtime.evaluate', {
    expression: expr, returnByValue: true, awaitPromise: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

/* ── run each shape ───────────────────────────────────────────────────────── */

const results = [];
const failures = [];
const note = (shape, ok, label, detail) => {
  if (!ok) failures.push(`${shape}: ${label} — ${detail}`);
  if (!QUIET) console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? `  ${detail}` : ''}`);
};

if (!QUIET) console.log(`\nvx-verify  ${basename(file)}\n`);

for (const shape of SHAPES) {
  console_ = [];
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: shape.w, height: shape.h, deviceScaleFactor: 1, mobile: false,
  });
  await cdp('Page.navigate', { url });
  await once((m) => m.sessionId === sessionId
    && m.method === 'Page.lifecycleEvent'
    && m.params.name === 'networkAlmostIdle');
  await wait(500);   // module graph from esm.sh, then interact's own first paint
  await settle();    // and let any entrance animation land, so the numbers are deterministic

  const m = await evaluate(PROBE(OBJECT));
  m.shape = shape.label;
  m.console = console_.slice();

  if (!QUIET) console.log(`${shape.label}`);

  /* 1. the object exists and is dead-centre. The single most likely thing to be wrong. */
  note(shape.label, m.objectFound, `object present (${m.objectSelector})`,
    m.objectFound ? '' : 'not found — pass --object or add data-vx-object');

  if (m.objectFound) {
    const dx = +(m.object.cx - shape.w / 2).toFixed(2);
    const dy = +(m.object.cy - shape.h / 2).toFixed(2);
    note(shape.label, Math.abs(dx) <= 1 && Math.abs(dy) <= 1, 'object dead-centre',
      `Δ ${dx >= 0 ? '+' : ''}${dx}, ${dy >= 0 ? '+' : ''}${dy}px`);

    /* 2. what PAINTS never overflows the frame's HEIGHT. Height only, deliberately: bleeding
          off the left and right edges is a normal move in this set — the scrollytelling row
          spans x −17 → 525 of 493 and the viewEnter sawtooth −70 → 519 — whereas anything
          clipped at the top or bottom just looks broken. Measured on data-vx-extent when the
          example declares one, since an oversized stage with inset content is legitimate. */
    const e = m.extent || m.object;
    const fits = e.h <= shape.h + 0.5;
    note(shape.label, fits, `content fits the height${m.extentSeparate ? ' (data-vx-extent)' : ''}`,
      `${e.h} of ${shape.h}` + (e.w > shape.w + 0.5 ? `  (bleeds to ${e.w} wide — fine)` : ''));
  }

  /* 3. chrome is invariant: it tracks --vx-u0 only, so it must be identical at every
        shape whose smaller side matches. u0 = min(1vw,1vh) = min(w,h)/100. */
  const expectU0 = Math.min(shape.w, shape.h) / 100;
  note(shape.label, m.units.u0 !== null && Math.abs(m.units.u0 - expectU0) < 0.05,
    '--vx-u0 = min(1vw, 1vh)', `${m.units.u0} vs ${expectU0.toFixed(2)}`);

  /* The plate checks only apply to a design that HAS plates, and one in the set does not: the
     `combo what is trigger` board has no .vx-tag anywhere, because every label in its frame is
     printed ON a drawing — inside the hexagon, across the top card, on the leading circle, on the
     banner — so each one belongs to its object and rides --vx-u, not --vx-u0. Asserting these
     against a null was reporting a design decision as two failures at every shape. Skipped LOUDLY
     rather than silently: a missing plate is worth seeing, since for any other example it would mean
     a rule had been lost in a refactor. */
  if (m.chrome.tagCount === 0) {
    note(shape.label, true, 'type plates', 'none — every label rides its object (no .vx-tag)');
  } else {
    const expectType = Math.max(9, expectU0 * 3.6836);
    note(shape.label, m.chrome.typePx !== null && Math.abs(m.chrome.typePx - expectType) < 0.3,
      'type size on u0', `${m.chrome.typePx}px vs ${expectType.toFixed(2)}`);

    note(shape.label, m.chrome.transform === 'uppercase', 'plate type is uppercase',
      String(m.chrome.transform));
  }

  if (m.chrome.insetLeft !== null && m.chrome.insetRight !== null) {
    note(shape.label, Math.abs(m.chrome.insetLeft - m.chrome.insetRight) < 0.6,
      'left / right insets mirror', `${m.chrome.insetLeft} vs ${m.chrome.insetRight}`);
  }

  /* 4. the dot lattice keeps its designed density and stretches to the frame. */
  if (m.field) {
    const expectPitch = expectU0 * 1.72;
    note(shape.label, Math.abs(m.field.pitch - expectPitch) < 0.1, 'dot pitch on u0',
      `${m.field.pitch} vs ${expectPitch.toFixed(2)}`);
    note(shape.label, Math.abs(m.field.spansWidth) < 1.5, 'dot field stretches to the frame',
      `inset ${m.field.insetX}/${m.field.insetY}`);
  }

  /* 5. overflow: clip, never hidden — hidden makes a scroll container and kills ViewTimeline. */
  note(shape.label, m.overflowY !== 'hidden', 'body overflow is not `hidden`', m.overflowY);

  /* 6. clean console. */
  note(shape.label, m.console.length === 0, 'console clean',
    m.console.length ? m.console.map((c) => `[${c.level}] ${c.text}`).join(' | ').slice(0, 300) : '');

  /* 7. at the design size, report the geometry table for baseline diffing. */
  if (shape.w === DESIGN && shape.h === DESIGN && !QUIET) {
    console.log('\n  geometry @ 493 (Figma px — these should read as the design values)');
    for (const t of m.tags) {
      console.log(`    ${t.text.padEnd(24)} x ${String(t.x).padStart(7)}  y ${String(t.y).padStart(7)}  ${t.w}×${t.h}`);
    }
    if (m.object) console.log(`    ${'[object]'.padEnd(24)} x ${String(m.object.x).padStart(7)}  y ${String(m.object.y).padStart(7)}  ${m.object.w}×${m.object.h}`);
    console.log('');
  }

  /* 8. optional: the interaction actually runs. A synthetic element.click() does NOT
        reach interact's listener, so this has to be a real input event. */
  if (has('--click') && m.objectFound) {
    /* Sample the object's whole SUBTREE, not just its root. The keyed element is the
       trigger; the effects routinely target descendants — the hexagon's stage never
       transforms at all, its three rings do. Sampling only the root reads a working
       interaction as a silent no-op. */
    const sig = () => evaluate(SIGNATURE(m.objectSelector));
    const before = await sig();
    const pt = { x: Math.round(m.object.cx), y: Math.round(m.object.cy) };
    for (const type of ['mousePressed', 'mouseReleased']) {
      await cdp('Input.dispatchMouseEvent', {
        type, x: pt.x, y: pt.y, button: 'left', clickCount: 1,
        buttons: type === 'mousePressed' ? 1 : 0,
      });
    }
    await wait(70);
    const at70 = await sig();
    await wait(630);
    const at700 = await sig();
    const moved = at70.paint !== before.paint || at700.paint !== before.paint;
    note(shape.label, moved, 'real click drives the interaction',
      moved
        ? `${before.animations} → ${at70.animations} animations; subtree paint changed`
        : `nothing in the subtree changed (${before.nodes} nodes, ${at70.animations} animations)`);
    m.click = { before, at70, at700 };
  }

  results.push(m);
  if (!QUIET) console.log('');
}

/* ── pose fidelity and paint, against the design sidecar ──────────────────── */

let poseReport = null;
if (flag('--poses')) {
  const side = JSON.parse(readFileSync(flag('--poses'), 'utf8'));
  const P = side.poses;
  const paint = side.paint;
  const deviant = new Map();
  for (const d of side.knownDeviations || []) for (const f of d.frames) deviant.set(f, d.reason);

  /* At the design size, so `side` design px are 1:1 with CSS px and the mask lines up. */
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: paint?.width || P.side, height: paint?.height || P.side, deviceScaleFactor: 1, mobile: false,
  });
  console_ = [];
  await cdp('Page.navigate', { url });
  await once((m) => m.sessionId === sessionId
    && m.method === 'Page.lifecycleEvent' && m.params.name === 'networkAlmostIdle');
  await wait(600);
  await settle();

  if (!QUIET) console.log(`design fidelity — ${P.frames.length} keyframes @ ${paint?.width || P.side}×${paint?.height || P.side}\n`);
  poseReport = [];
  let worstPose = 0;

  for (let i = 0; i < P.frames.length; i++) {
    const p = i / (P.frames.length - 1);
    await evaluate(`(() => { const v = document.querySelector(${JSON.stringify(P.scroller)});
      const r = document.querySelector(${JSON.stringify(P.rail)});
      v.scrollTop = ${p} * (r.offsetHeight - v.clientHeight); })()`);
    await wait(200);

    /* pose: item boxes relative to the origin element, scaled back to design px */
    const got = await evaluate(`(() => {
      const o = document.querySelector(${JSON.stringify(P.origin)}).getBoundingClientRect();
      const s = ${P.side} / o.width;
      return [...document.querySelectorAll(${JSON.stringify(P.items)})]
        .map((el) => { const r = el.getBoundingClientRect();
                       return [(r.left - o.left) * s, (r.top - o.top) * s]; });
    })()`);
    let poseErr = 0, at = -1;
    for (let c = 0; c < P.frames[i].length; c++) {
      const e = Math.hypot(got[c][0] - P.frames[i][c][0], got[c][1] - P.frames[i][c][1]);
      if (e > poseErr) { poseErr = e; at = c; }
    }
    worstPose = Math.max(worstPose, poseErr);

    /* paint: gold-mask agreement over the band */
    let agree = null;
    if (paint) {
      const shot = await cdp('Page.captureScreenshot', { format: 'png' });
      const png = join(tmpdir(), `vx-shot-${process.pid}.png`);
      const bmp = png.replace(/\.png$/, '.bmp');
      writeFileSync(png, Buffer.from(shot.data, 'base64'));
      execFileSync('sips', ['-s', 'format', 'bmp', png, '--out', bmp], { stdio: 'ignore' });
      const img = readBmp(bmp);
      rmSync(png, { force: true }); rmSync(bmp, { force: true });
      let same = 0, total = 0;
      for (let y = paint.band[0]; y < paint.band[1]; y++) {
        const runs = paint.frames[i][y - paint.band[0]];
        const want = new Uint8Array(paint.width);
        for (let k = 0; k < runs.length; k += 2) want.fill(1, runs[k], runs[k] + runs[k + 1]);
        for (let x = 0; x < paint.width; x++) {
          total++;
          if ((isGold(img.px(x, y)) ? 1 : 0) === want[x]) same++;
        }
      }
      agree = same / total;
    }

    const known = deviant.get(i + 1);
    const poseOk = poseErr < 1;
    const paintOk = agree === null || agree > 0.985 || !!known;
    if (!poseOk) failures.push(`keyframe ${i + 1}: off the design by ${poseErr.toFixed(2)}px (item ${at})`);
    if (agree !== null && agree <= 0.985 && !known) failures.push(`keyframe ${i + 1}: paint agreement ${(agree * 100).toFixed(1)}%`);
    poseReport.push({ frame: i + 1, progress: +p.toFixed(4), poseErr: +poseErr.toFixed(2), paint: agree === null ? null : +agree.toFixed(4), known: known || null });
    if (!QUIET) {
      console.log(`  ${poseOk && paintOk ? '✓' : '✗'} keyframe ${String(i + 1).padStart(2)}  pose ${poseErr.toFixed(2)}px`
        + (agree === null ? '' : `   paint ${(agree * 100).toFixed(2)}%`)
        + (known ? `   (known deviation: ${known.slice(0, 60)}…)` : ''));
    }
  }
  if (!QUIET) console.log(`\n  worst pose error: ${worstPose.toFixed(2)}px\n`);
}

/* ── baseline / diff ──────────────────────────────────────────────────────── */

const payload = { file: basename(file), object: OBJECT, shapes: results, poses: poseReport };

if (flag('--baseline')) {
  writeFileSync(flag('--baseline'), JSON.stringify(payload, null, 2));
  if (!QUIET) console.log(`baseline written → ${flag('--baseline')}\n`);
}

if (flag('--diff')) {
  const old = JSON.parse(readFileSync(flag('--diff'), 'utf8'));
  const drift = [];
  for (const now of results) {
    const then = old.shapes.find((s) => s.shape === now.shape);
    if (!then) continue;
    const walk = (a, b, path) => {
      for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
        if (k === 'console' || k === 'click') continue;
        const av = a?.[k], bv = b?.[k];
        if (av && typeof av === 'object') walk(av, bv, `${path}.${k}`);
        else if (typeof av === 'number' && typeof bv === 'number') {
          if (Math.abs(av - bv) > 0.05) drift.push(`${now.shape} ${path}.${k}: ${av} → ${bv}`);
        } else if (av !== bv) drift.push(`${now.shape} ${path}.${k}: ${JSON.stringify(av)} → ${JSON.stringify(bv)}`);
      }
    };
    walk(then, now, '');
  }
  if (!QUIET) {
    console.log(drift.length ? `drift vs baseline (${drift.length}):` : 'no drift vs baseline');
    for (const d of drift) console.log(`  • ${d}`);
    console.log('');
  }
  payload.drift = drift;
  /* Drift is information, not automatically a failure — an intended change shows up here
     too. Read the list; it is what catches the quiet losses. */
}

if (QUIET) console.log(JSON.stringify({ ...payload, failures }, null, 2));
else console.log(failures.length ? `FAILED (${failures.length})\n${failures.map((f) => `  ✗ ${f}`).join('\n')}\n` : 'all checks passed\n');

if (!has('--keep')) { ws.close(); chrome.kill(); }
process.exit(failures.length ? 1 : 0);
