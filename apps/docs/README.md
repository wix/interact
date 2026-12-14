# @wix/interact documentation site

```bash
yarn dev:docs   # from the repo root — serves this folder on http://localhost:4173
```

Static HTML: one page per chapter plus live, interactive examples. There is no build step and no
dependencies — the files the browser downloads are the files in this folder. Edit one, reload.

Any static file server works (`python3 -m http.server 4173` from this folder). It has to be served
over `http://`. Two things break on `file://`, both silently:

- the **Code** panel fetches an example's own source, which the browser blocks as a cross-origin read;
- each example reads the width of the page embedding it to decide whether it is on a phone, which is
  blocked the same way, so mobile behaviour is wrong.

`.github/workflows/interactdocs.yml` deploys it to <https://wix.github.io/interact/docs/> by copying
`index.html`, `chapters-v2/`, `visual-examples/` and `design-system/docs/` as they are.

## Folders

| Folder | What it is |
| --- | --- |
| `chapters-v2/` | **The documentation itself.** One HTML file per chapter. Holds that chapter's prose, tables and code blocks — and nothing shared. |
| `visual-examples/` | The live demos. Each is a **standalone** page that works when opened on its own, and that the chapters embed in an iframe. Plus `visual-example.css` (everything shared between demos) and `vx-host.js`. |
| `design-system/docs/` | The shared CSS and JS every chapter loads. This is where site-wide changes are made. |
| `design-system/` (root) | Reference documents, not code the site loads: `docs/DOCS-DESIGN-SYSTEM.md` (the documentation's own design language), `DESIGN-SYSTEM.md` + `tokens.css` (the marketing site's system), `styleguide.html` / `docs/docs-styleguide.html` (visual references you can open in a browser), `REFERENCE-animejs-docs.md` (layout inspiration notes). |
| `.claude/skills/visual-example-design/` | The written rules for how examples and chapters are built, plus scripts that verify them. See [Rules and checks](#rules-and-checks). |
| `index.html` | Redirects `/docs/` to `chapters-v2/introduction.html`. |

## How a chapter page is assembled

A chapter page is deliberately thin. It carries its own content and loads the shared files from
`design-system/docs/`:

| File | Job |
| --- | --- |
| `docs-tokens.css` | Colours, spacing, type scale |
| `docs-chapter.css` | Page layout, breakpoints, the controls drawn over each demo, the full-screen modal |
| `docs-chapter-v2.css` | Chapter components — tables, cards, code blocks |
| `docs-nav-v2.css` · `docs-nav-v2.js` | The left sidebar. **The chapter list lives in the JS**, not in the pages |
| `docs-chapter.js` | Page behaviour |
| `docs-chapter-header.js` | The chapter header (see below) |
| `docs-example-controls.js` | Injects **Full screen · Code · Replay** over every embedded demo, and owns the modal |
| `docs-touch-scroll.js` | Touch scrolling: momentum, and handing an example's scroll over to the page |
| `docs-v2-canonical.js` | Keeps the sidebar to chapters that have a page in `chapters-v2/`. Must be the first script on the page |

Where a chapter needs a demo, it embeds one:

```html
<div class="tg-preview" style="aspect-ratio: 1/1">
  <iframe src="../visual-examples/hover-modes.html?v=56"
          data-vx-name="HOVER"
          title="The four hover trigger types — alternate, repeat, once and state — on one object">
  </iframe>
</div>
```

- `aspect-ratio` on the wrapper comes from the design, and is what makes the iframe the right shape.
- `title` is the iframe's **accessible** description and stays a full sentence.
- `data-vx-name` is the example's short name (its on-screen label text). Nothing draws it; it becomes
  the full-screen dialog's accessible name.

**The demo never draws its own controls and neither does the chapter** — `docs-example-controls.js`
injects them over every `visual-examples/` iframe it finds, so one edit changes all of them.

### Two shared header variations, and only two

A chapter header is either **shrink-and-sticky** (it morphs as you scroll) or a **static wide
banner**. Both are shared. Do not hand-write a header, do not add per-page header CSS, and do not
copy the height into a page — it lives in `--doc-hero-h` in `docs-chapter.css`. `vx-headers.mjs`
(below) checks this.

## `?v=` — read this before you edit any shared file

Every link to a shared file, and every example iframe, carries a version query:

```html
<link rel="stylesheet" href="../design-system/docs/docs-chapter.css?v=56" />
```

It exists to defeat the browser cache. The files are served without cache headers, so a browser that
already has a copy keeps using it, and your edit appears to do nothing.

**It is one number for the whole site, and it moves whenever a shared file or an example changes.**
Bumping it is a find-and-replace, from this folder:

```bash
grep -o '?v=[0-9]*' chapters-v2/introduction.html | head -1   # the current number
git grep -lzF '?v=56' -- chapters-v2 design-system visual-examples | xargs -0 sed -i '' 's/?v=56/?v=57/g'
```

## What it fetches at runtime

1. **Google Fonts** — Geist, Inter, JetBrains Mono.
2. **esm.sh** — the published packages, pinned in every example: `@wix/interact@2.8.8` and
   `@wix/motion-presets@1.1.0`. Examples run the published packages, not the workspace build, so bump
   the pins when a release changes behaviour the docs describe. (`html-integration.html` *shows*
   `@wix/interact@2` in a code sample — that's teaching material, not an import.)
3. **cdnjs** — CodeMirror, loaded lazily the first time someone opens a Code panel.

## Rules and checks

`.claude/skills/visual-example-design/` is worth reading before changing an example. `SKILL.md` is
the index; the `references/` files cover units and colour (`design.md`), timing (`motion.md`), wiring
the library (`interact.md`), embedding in a chapter (`chapter.md`), and what each example is meant to
teach (`brief.md`).

The scripts in `assets/` verify the things you cannot check by eye. They need **Node 22+ and Chrome
installed**, and `vx-verify.mjs` drives a real headless browser. Run them from this folder:

```bash
node .claude/skills/visual-example-design/assets/vx-headers.mjs           # every chapter header is one of the two shared variations
node .claude/skills/visual-example-design/assets/vx-verify.mjs <file>     # one example: geometry, centring, motion
```

## Gotchas

- **Two paths contain spaces** — `visual-examples/combo what is trigger.html` and the
  `visual-examples/click example/` folder. Links to them are URL-encoded
  (`combo%20what%20is%20trigger.html`). Harmless in a browser, trips naive scripts.
- **Three numbers are deliberately written twice**, and each pair must move together. A media query
  can't be read from JS, so there is no way around it; each is commented where it lives:
  - the one-column breakpoint — `1279` in `docs-chapter.css` **and** `MOBILE_Q` in
    `docs-chapter-header.js`;
  - the examples' mobile switch — `820` in `visual-examples/vx-host.js`.
- **Breakpoints are measured, not chosen.** 1280 (two columns → one) and 720 (the one-column reading
  measure) come from content floors that were measured; the same is true of the table-stacking
  widths. Don't nudge them without re-measuring.
- **Prettier skips this folder** (`.prettierignore`). The pages are hand-formatted and their `<pre>`
  blocks are whitespace-sensitive.
- **`DOCS-TODO-BACKLOG.txt`** is the list of what is deliberately unfinished.
