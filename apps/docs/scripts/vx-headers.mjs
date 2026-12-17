#!/usr/bin/env node
/* ===============================================================================================
   vx-headers — the chapter-header rule, as code.

   The designer, 17 Aug 2026: "i want header behaviour to act the same in ALL CHAPTERS. there are only two
   variations, with shrink and sticky, and without. thats it. i do not want to edit this again in
   the future."

   That was already written down before it broke. The rig was pasted into ten pages, one copy's
   banner height scaled with the article column instead of holding, and the difference was invisible
   until she resized her browser — twice, across two sessions. Prose in a reference did not catch it.
   This does.

   Run from apps/docs:        node scripts/vx-headers.mjs
   Exit code 1 on any violation, so it can gate a commit.

   WHAT IT ENFORCES
     1. A header is variation A (.ch-runway + mountChapterHeader) or B (.ch-banner). Never both,
        never a hand-rolled third.
     2. Variation A pages carry NO header geometry of their own: no inline morph IIFE, no runway or
        fixed-banner CSS, no JS copy of the height law, and the canonical #ch* ids.
     3. Variation B pages carry NO script and no height.
     4. The height law appears exactly once in the whole repo — as --doc-hero-h in docs-chapter.css.
     5. The release anchor is pinned by id, never by querySelector position.
     6. Every asset link on a chapter page shares one ?v= generation, so a stale cached stylesheet
        cannot masquerade as a layout bug (it did, for most of a session).
   =============================================================================================== */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), 'dist');
const CHAPTER_DIRS = ['chapters', 'chapters-v2'].filter((d) => existsSync(join(ROOT, d)));
const SHARED_CSS = 'design-system/docs/docs-chapter.css';
const SHARED_JS = 'design-system/docs/docs-chapter-header.js';

const fail = [];
const note = (file, msg) => fail.push(`${file}\n    ${msg}`);

/* ── 4. the height law lives in exactly one place ──────────────────────────────────────────── */
const HEIGHT_LAW =
  /clamp\(\s*200px\s*,\s*min\(\s*57vh\s*,\s*100vw\s*\/\s*1\.9\s*\)\s*,\s*515px\s*\)/;
const JS_HEIGHT = /Math\.min\s*\(\s*57\s*\*\s*window\.innerHeight/;

const sharedCss = readFileSync(join(ROOT, SHARED_CSS), 'utf8');
if (!HEIGHT_LAW.test(sharedCss) || !/--doc-hero-h\s*:/.test(sharedCss)) {
  note(SHARED_CSS, 'the header height law (--doc-hero-h) is missing — it must be defined here');
}
if (!existsSync(join(ROOT, SHARED_JS))) note(SHARED_JS, 'the shared morph rig is missing');

/* ── the pages ─────────────────────────────────────────────────────────────────────────────── */
let headerPages = 0;
for (const dir of CHAPTER_DIRS) {
  for (const name of readdirSync(join(ROOT, dir)).filter((n) => n.endsWith('.html'))) {
    const rel = `${dir}/${name}`;
    const src = readFileSync(join(ROOT, dir, name), 'utf8');
    /* Comments legitimately quote the patterns below — a page explaining WHY its release anchor is
       an id will name the positional selector it replaced. Test code, not commentary. */
    const code = src
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '');

    /* A CLASS LIST IS A LIST, and reading it as a whole attribute made this harness lie. These
       were /class="ch-runway"/ and /class="ch-banner"/, which need the quote immediately after the
       name — so the moment a banner took a modifier (`class="ch-banner ch-banner--tall"`, which
       named-effects does for its taller mobile box) the page stopped matching EITHER variation and
       the harness reported one fewer header page and passed. A silent undercount is the worst
       possible failure for a file whose whole job is "every header is one of the two." Matched as a
       token now, with the boundary spelled out so `ch-banner--tall` alone cannot pass for
       `ch-banner`. */
    const hasClass = (name) => new RegExp(`class="[^"]*\\b${name}(?![\\w-])`).test(src);
    const isA = hasClass('ch-runway');
    const isB = hasClass('ch-banner');

    /* 6. one cache generation per page — applies to every chapter, header or not */
    const vs = [...src.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
    if (new Set(vs).size > 1) {
      note(
        rel,
        `mixed asset versions ?v=${[...new Set(vs)].join(', ?v=')} — one generation per page, ` +
          'or a stale cached stylesheet reads as a layout bug',
      );
    }

    /* 6b. EVERY visual-examples/ iframe carries the page's ?v= too.
       The dev server sends `Last-Modified` and no `Cache-Control`, so a browser applies heuristic
       freshness and will happily keep showing a cached example without ever revalidating — and an
       iframe is the worst case, because a page reload does not necessarily refetch it. Every CSS and
       JS asset here busts its cache with ?v=; the example iframes did not, for the whole life of the
       set, and the symptom is edits that are provably on disk and provably served but invisible in
       the browser. The designer, 18 Aug 2026: "i dont see the changes for some reason. it looks the same to
       me" — the changes were live; only her copy of the iframe was not. */
    for (const m of src.matchAll(/src="(\.\.\/visual-examples\/[^"]+\.html)(\?v=(\d+))?"/g)) {
      if (!m[2]) {
        note(
          rel,
          `example iframe has no cache generation: ${m[1]} — append ?v= to match the page, ` +
            'or an edit to the example stays invisible behind a stale iframe',
        );
      } else if (vs.length && m[3] !== [...new Set(vs)][0] && new Set(vs).size === 1) {
        note(rel, `example iframe is ?v=${m[3]} but the page is ?v=${[...new Set(vs)][0]}`);
      }
    }

    /* 1. a header that is neither variation, or both */
    if (isA && isB) {
      note(rel, 'has BOTH .ch-runway and .ch-banner — a header is one variation');
    }

    /* a hand-rolled third variation: a page-level scroll rig that is not the shared one */
    const inlineRig =
      /<script>[\s\S]*?(?:pageYOffset|scrollY)[\s\S]*?(?:style\.height|style\.width)[\s\S]*?<\/script>/.test(
        code,
      );
    if (inlineRig && !/mountChapterHeader/.test(code)) {
      note(
        rel,
        'looks like a hand-written header rig — use mountChapterHeader() (variation A) or ' +
          '.ch-banner (variation B). There is no third variation.',
      );
    }
    /* the specific formula the drift used, in case it ever comes back */
    if (/offsetWidth\s*\*\s*0\.625/.test(code)) {
      note(
        rel,
        'banner height from `offsetWidth * 0.625` — this is THE bug: it scales the header ' +
          'down with the article column on resize instead of holding its height',
      );
    }

    if (!isA && !isB) continue;
    headerPages++;

    /* 2/3. no page-level header geometry, either variation */
    const styleBlocks = [...src.matchAll(/<style>([\s\S]*?)<\/style>/g)]
      .map((m) => m[1])
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, ''); // comments may legitimately quote the rules
    for (const [re, what] of [
      [/\.ch-runway\s*\{/, '.ch-runway'],
      [/\.tg-preview\.ch-fixed\s*\{/, '.tg-preview.ch-fixed'],
      [/#chPreview\s*\{/, '#chPreview'],
      [/overflow-anchor\s*:/, 'overflow-anchor'],
      [/\.ch-banner\s*\{/, '.ch-banner'],
    ]) {
      if (re.test(styleBlocks)) {
        note(
          rel,
          `defines ${what} in page CSS — it belongs to the shared header section of ` +
            `${SHARED_CSS}. A header page carries no header geometry.`,
        );
      }
    }
    if (HEIGHT_LAW.test(styleBlocks) || JS_HEIGHT.test(code)) {
      note(
        rel,
        'carries its own copy of the header height — read --doc-hero-h instead. ' +
          'A second copy is by definition a copy that can drift.',
      );
    }

    if (isA) {
      if (!new RegExp(SHARED_JS.replace(/[/.]/g, '\\$&')).test(code)) {
        note(rel, `has .ch-runway but does not load ${SHARED_JS}`);
      }
      if (!/mountChapterHeader\s*\(/.test(code)) {
        note(rel, 'has .ch-runway but never calls mountChapterHeader()');
      }
      /* 2. canonical ids — they are what let the shared CSS style #chPreview */
      for (const id of ['chPreview', 'chHome', 'chSection', 'chRunway']) {
        if (!src.includes(`id="${id}"`)) note(rel, `missing the canonical id #${id}`);
      }
      /* 5. release pinned by id */
      if (!src.includes('id="chRelease"')) {
        note(
          rel,
          'no #chRelease — the release anchor must be pinned by id. A positional ' +
            "querySelector('table'|'.codeblock') silently moves when content is inserted.",
        );
      }
      if (/querySelector\(\s*['"](?:table|\.codeblock|\.code-solo)/.test(code)) {
        note(rel, 'selects the release anchor positionally — use id="chRelease"');
      }
    }

    if (isB && /mountChapterHeader|__chapterHeader/.test(code)) {
      note(
        rel,
        'variation B is a static banner and takes no script — remove the rig, or make it A',
      );
    }
  }
}

/* ── report ────────────────────────────────────────────────────────────────────────────────── */
if (!headerPages) {
  console.error(
    'vx-headers: no header pages found — build the docs first and run me from apps/docs',
  );
  process.exit(1);
}
if (fail.length) {
  console.error(
    `\nvx-headers: ${fail.length} violation${fail.length > 1 ? 's' : ''} ` +
      `across ${headerPages} header pages\n`,
  );
  for (const f of fail) console.error('  ' + f + '\n');
  console.error(
    'The rule: a header is variation A (.ch-runway + mountChapterHeader) or B ' +
      '(.ch-banner). Nothing else, and no page-level geometry.\n',
  );
  process.exit(1);
}
console.log(`vx-headers: ${headerPages} header pages, all on the two shared variations. ✓`);
