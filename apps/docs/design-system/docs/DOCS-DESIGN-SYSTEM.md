# @wix/interact — Documentation Design System

The **documentation-scoped** design language, distinct from the marketing-site system
(`../tokens.css`, `../DESIGN-SYSTEM.md`). Extracted from Figma **Interact-LP → node `1210:218`**.
Warmer, darker surfaces; a rationed gold accent; Inter + JetBrains Mono, plus Geist on anything drawn
over a visual example.

- **Tokens (source of truth):** [`docs-tokens.css`](./docs-tokens.css)
- **Visual guide:** [`docs-styleguide.html`](./docs-styleguide.html) — loads the real stylesheets and
  renders the real components, so it cannot drift from them. Serve it over `http://`, not `file://`
  (§9's Code panel fetches source).
- **Live pages:** [`../../chapters-v2/`](../../chapters-v2/) — 28 chapters, all on this system.

> **`chapters-v2/` is the documentation. There is no other version.**
> The designer, 19 Aug 2026: *"i dont want anything to link to v1. make sure nothing does. i dont want users
> to get there by accident."* — so the previous version, `chapters/`, **was deleted**: all 30 pages.
> A v1 URL is a plain server 404, which is the only guarantee that does not depend on a script.
>
> [`docs-v2-canonical.js`](./docs-v2-canonical.js) keeps it that way from the other side: the sidebar
> **cannot emit a `chapters/` href** — a chapter with no v2 page is dropped from the nav table rather
> than linked into an old version — and any page served from a `chapters/` path redirects before it
> paints. That makes *unreachable* the default: adding a chapter to the nav table before writing its
> v2 page produces an absent nav row, not a stale page. Adding a chapter is one entry in that file's
> `MIGRATED` array; nothing else in the tree may carry a copy of that list.
>
> **To read an old chapter, read it out of git — `git show b7e4e3f:chapters/<id>.html` — and do not
> restore it into the tree.** `git checkout b7e4e3f -- chapters/` is a trap: that commit predates the
> router, the v1 pages only ever carried its `<script>` tag as an uncommitted edit, so a restored
> page has no redirect in it and renders the old content.

---

## Page assets, and the order they load in

Every chapter page in **both** folders loads the same set. The order matters — v2 additions override
base chapter styles, and the canonical-version script has to run before the nav publishes its table.

| # | Asset | Job |
|---|---|---|
| — | Google Fonts: **Geist 400/700** + Inter + JetBrains Mono | three families (see Typography) |
| 1 | `docs-v2-canonical.js` | **first script in `<head>`** — redirects a stale page, repoints the sidebar |
| 2 | `docs-tokens.css` | custom properties |
| 3 | `docs-nav-v2.css` | icon rail + chapter panel + mobile nav |
| 4 | `docs-chapter.css` | layout grid, prose type, and every shared prose component |
| 5 | `docs-chapter-v2.css` | additive components for the rewrite (`.ptable`, `p.result`, callout policy, `.ph-slot`) |
| 6 | `docs-nav-v2.js` + inline `mountDocsNavV2(...)` | mounts the nav |
| 7 | `docs-chapter.js` | language tabs + the sliding sub-nav / code-tab indicators |
| 8 | `docs-example-controls.js` | injects Full screen · Code · Replay onto `visual-examples/` iframes |
| 9 | `docs-chapter-header.js` | **only on the 6 pages with a morph header** (see Chapter headers) |

A page supplies content markup and nothing else. There is no page-level layout CSS, no page-level
header CSS and no page-level scroll handler — if you are about to write one, the thing you want is
already here or belongs here.

---

## Foundations

### Colour

| Token | Value | Use |
|---|---|---|
| `--doc-bg` | `#111111` | Page background |
| `--doc-surface` | `#1c1c1c` | NOTE card, pills, chrome |
| `--doc-surface-2` | `#1e1e1e` | Example canvas fill, pill bar |
| `--doc-surface-raised` | `#2f2f2f` | Active pill fill, inline code |
| `--doc-code-surface` | `rgba(255,216,130,0.2)` | Code panels — warm gold-tinted dark |
| `--doc-border` | `#21211f` | Warm near-black rules |
| `--doc-hairline` | `rgba(204,204,204,0.2)` | NOTE edge, `p.result` rule |
| `--doc-border-strong` | `rgba(255,255,255,0.15)` | Modal container, hover borders |
| `--doc-text` | `#faf7f7` | Headings, emphasis |
| `--doc-text-2` | `#efefef` | Bright secondary |
| `--doc-text-muted` | `#acacac` | `th`, breadcrumb, captions |
| `--doc-text-body` | `#a8a8a8` | All running prose |
| `--doc-text-dim` | `rgba(255,255,255,0.4)` | Arrows, hints |
| `--doc-gold` | `#ffd882` | Accent — `code.t`, active code tab, example-control labels |
| `--doc-gold-10` | `rgba(255,216,130,0.1)` | TODO tag background |
| `--doc-gold-deep-40` | `rgba(147,123,77,0.4)` | TODO tag dashed border |
| `--doc-gold-05` | `rgba(255,216,130,0.05)` | **Reserved, deliberately unread** — see below |
| `--doc-nav-rail-bg` | `#101010` | Nav icon-rail background |
| `--doc-nav-panel-bg` | `#141414` | Nav chapter-panel background |
| `--doc-nav-muted` | `#646464` | Nav section header text |

**Gold is rationed, and two rules keep it that way:**

- **Prose links are not gold.** They inherit the colour of the surrounding text and carry an
  underline instead. Gold is for code identifiers, the active code tab, and the controls drawn over
  an example.
- **Callouts are not gold.** The designer, 16 Aug 2026: *"i dont want the gold at all. all these boxes should
  look the same, the heading is what changes."* `--doc-gold-05` was the NOTE tint and is now declared
  and unread on purpose — the token to reach for *if* a variant is ever approved. Do not wire it up
  without asking.

### Typography

**Three families, and the third is easy to miss.**

| Token | Family | Scope |
|---|---|---|
| `--font-sans` | Inter | the page — headings, prose, pills, table headers |
| `--font-mono` | JetBrains Mono | code blocks, inline code, NOTE labels, captions |
| `--font-example` | Geist | **only** chrome drawn *over* a visual example |

Every file in `visual-examples/` is Geist-only, so the Full screen · Code · Replay labels that
`docs-example-controls.js` injects over an example are set in Geist to match the composition they sit
on rather than the article around them. That is why every chapter page loads Geist in its font link
even before it embeds an example.

**Two scales, deliberately separate.**

*UI / chrome* (`--doc-fs-*`): `xs 12` · `sm 14` · `base 16` · `lg 18` · `xl 20`. Only the rungs the
chrome actually uses are declared — `var()` on a token that does not exist silently inherits instead
of erroring, so a declared-but-unused rung is a trap rather than a convenience. (`2xl`, `3xl` and
`4xl` were declared and unread; they are gone.)

*Prose* (`--doc-fs-h1/h2/lead/body/code`) drives the running chapter text — edit these to retune
reading across **all** chapters at once:

| Token | Size | Line-height | Tracking |
|---|---|---|---|
| `--doc-fs-h1` | 47px | `--doc-lh-h1` 1.1 | `--doc-tracking-tighter` -0.04em |
| `--doc-fs-h2` | 26px | `--doc-lh-h2` 1.42 | `--doc-tracking-snug` -0.02em |
| `--doc-fs-lead` | 21px | `--doc-lh-lead` 1.48 | `--doc-tracking-snug` -0.02em |
| `--doc-fs-body` | 16.4px | `--doc-lh-prose-body` 1.5 | 0 |
| `--doc-fs-code` | 14.4px | `--doc-lh-code` 1.875 | -0.02em |

Weights: `h1` **500**, `h2`/`h3` **600**, `.lead`/`p.body`/`td`/`.note p` **400**, `.breadcrumb`
**300**, pills/tabs **700**, code **400**. Colour: headings `--doc-text`, all prose
`--doc-text-body`.

**Chapter text classes** — all in `docs-chapter.css`; a page just uses them:

| Class | Style |
|---|---|
| `.breadcrumb` | Inter 300, `--doc-fs-sm`, `--doc-text-muted`; `b` = weight 500, same colour |
| `h1` / `h2` / `h3` | the prose scale above |
| `.lead` | `--doc-fs-lead`, 400, `--doc-lh-lead`, `--doc-text-body` |
| `p.body` | `--doc-fs-body`, 400, `--doc-lh-prose-body`; links inherit colour + underline |
| `.ic` (inline code) | JetBrains Mono, `.88em`, `--doc-surface-raised` fill, **white** text |
| `code.t` | identifier — **gold** in a table cell, `--doc-text` weight 400 inside a heading |
| `pre` | JetBrains Mono 400, `--doc-fs-code`, `#cdd6f4` on `--doc-code-surface` |
| `p.note-line` / `td` / `.note p` | match `p.body` exactly |
| `.note-head .lbl` | JetBrains Mono 400, `--doc-fs-lg`, `--doc-tracking-wide`, `#fff` |
| `th` | Inter 500, `--doc-fs-xs`, uppercase, `--doc-text-muted` |

### Code typography

`pre`: **JetBrains Mono 400, 14.4px, line-height 1.875, letter-spacing -2%**, base `#cdd6f4`.
Syntax palette = **Catppuccin Mocha**, matching the material-darker editor in the Code panel:
`.hl-k` keyword/property `#cba6f7` · `.hl-s` string `#a6e3a1` · `.hl-c` comment `#6c7086` (italic) ·
`.hl-t` type/class `#89dceb` · `.hl-n` number `#fab387`.

### Radius

`--doc-r-tab 12` (Replay-style pill) · `--doc-r-card 20` (cards, canvas, code) · `--doc-r-inner 10`
(TODO) · `--doc-r-round 28` (Next-chapter pill, round controls).

**The sub-nav pill bar and the code tabs are not on this scale** — they use literal `7px` / `6px` /
`5px` / `4px`, measured off Figma "Frame 554" and "Frame 618". A `--doc-r-pill: 14px` used to sit in
the tokens claiming to be the sub-nav radius; it was 14 while the bar was 7, and nothing read it.

### Motion

`--doc-transition` 200ms base duration. `--doc-ease-spring`
`cubic-bezier(0.34, 1.56, 0.64, 1)` — the gooey overshoot on sliding indicators and nav reveals.
`--doc-ease-soft` `cubic-bezier(0.65, 0, 0.35, 1)` — panel slides. Always honour
`prefers-reduced-motion`.

> **Open decision — `--doc-ease`.** `cubic-bezier(0.22, 1, 0.36, 1)` is declared as the system's
> signature easing and **no rule in the tree references it**: every `var(--doc-transition)` hover
> ships a bare duration, so it runs on the CSS default `ease`. Closing this means either applying it
> everywhere or dropping it and calling `-spring` / `-soft` the signature easings. Either changes how
> the whole site feels, so it is the designer's call; the token is kept declared so the question stays
> visible.

### Layout

12-column grid inside `.wrap`, capped at `--doc-content-max` 1600px, with 101px reserved on the left
for the fixed icon rail. Article = **cols 5–11** (col 12 empty); a left-rail visual
(`.sticky-demo`, `.example-media`) = **cols 1–4**. There is **no fixed top nav** — the site header was
removed and `--doc-header-h: 0px` reclaims the gutter.

**Two layout numbers, both derived rather than picked** (full arithmetic in the RESPONSIVE block of
`docs-chapter.css`):

- **1280 — two columns become one.** A visual example stops showing its design below a ~320px side
  (measured: its chrome hits its own floor at a 244 side); prose needs ~600px of measure. Both floors
  land at a ~1225px window, so 1280 is the first round number where both columns still work. The old
  820 kept two columns down to a 220px demo and a 422px article — narrower than the same article on a
  phone — and was non-monotonic, gaining width twice on the way down.
- **720 — the one-column cap.** `minmax(0, --doc-prose-max)`, centred, so the column is
  min(720, available): it shrinks to the window on a phone and never opens past the reading measure on
  a laptop.

Two further numbers exist and are deliberately **not** merged with those: **900**, where the desktop
rail is replaced by the mobile top bar (a gutter, not a layout shape), and **820**, where a header
becomes a square.

### Vertical rhythm

**Space-above only** — every block sets `margin-top`, never `margin-bottom`, so each token equals
exactly one rendered gap and nothing sums.

| Token | Value | Gap |
|---|---|---|
| `--doc-flow-heading` | 56px | heading → its intro text |
| `--doc-flow-para` | 24px | paragraph → paragraph, and breadcrumb → h1 |
| `--doc-flow-lead` | 48px | lead → body starts |
| `--doc-flow-block` | 48px | around code / table / example blocks — equal above & below |
| `--doc-flow-section` | 96px | major section break (before h2 / NOTE / see-also) |

There is no separate breadcrumb→heading rung. `--doc-flow-label: 72px` was declared for one and no
chapter ever read it.

---

## Chapter headers — the only two variations there are

The designer, 17 Aug 2026: *"i want header behaviour to act the same in ALL CHAPTERS. there are only two
variations, with shrink and sticky, and without. thats it. i do not want to edit this again in the
future."*

| | Variation | Markup | Script |
|---|---|---|---|
| **A** | **Morph** — shrink + sticky | `.ch-runway` + `.sticky-section > .sticky-demo > .tg-preview#chPreview` | one `mountChapterHeader()` call |
| **B** | **Static** — wide banner that scrolls away | `.ch-banner > .tg-preview` | **none, ever** |

A header picks one and **writes no geometry of its own**: no per-page header CSS, no per-page scroll
handler, and no JS copy of the height.

**The height law.** The designer, 16 Aug 2026: *"responsive meaning not scaling down in height. not a jump in
size, a fluid change in width."* So a banner holds its height and only its width follows the window:

```css
:root { --doc-hero-h: clamp(200px, min(57vh, 100vw / 1.9), 515px); }
```

Three terms, no breakpoints — `57vh` so a short window gets a proportionate band, `515px` so a tall
one does not get an absurd one, and `100vw / 1.9`, inert above about a 975px window and below that
easing the band down rather than leaving a narrow window a strip taller than it is wide.

**This is the only place the header height is written**, and it lives in `docs-chapter.css` beside the
variations rather than in the tokens, because the morph rig reads it back out of the computed style
(`headerHeight()` in `docs-chapter-header.js` resolves the `clamp()` with a throwaway probe). Nothing
here scales with the article column.

**Why the rule is written this hard.** The rig was once an 80-line IIFE pasted into ten pages. They
were identical except one line: `chapters/config-object.html` computed its banner height as
`flow.offsetWidth * 0.625`, so that one header shrank in *both* dimensions on resize while the other
nine only narrowed — invisible unless you resized the window, and the entire bug the designer reported.
[`vx-headers.mjs`](../../.claude/skills/visual-example-design/assets/vx-headers.mjs) now fails
statically on page-level header CSS, a JS copy of the height law, `offsetWidth * 0.625`, hand-rolled
rigs, missing canonical ids and positional release anchors.

**The header's two breakpoints, and why they are not one number.** At **≤1279** nothing morphs —
the morph shrinks a banner *into* the left rail and below the grid collapse there is no rail, so
every header becomes variation B. At **≤820** it is a square (the designer, 16 Aug 2026: *"the header ratio on
mobile should be square, no scroll animation"*). Welding them breaks an end: a 1:1 header at a 1279
window is 1114px tall, and a wide banner on a phone is the strip the square rule exists to prevent.
The square is the phone form of the static banner, **not a third variation**.

Variation A is used by viewenter, viewprogress, click-hover, pointermove, config-object and
first-interaction; B by what-is-a-trigger and introduction. The **release anchor** is the one thing
that legitimately differs per chapter — it is where the prose takes over from the demo — and it is
pinned by **id**, never positionally, so a later content edit cannot silently move it.

---

## Components

| Component | Spec |
|---|---|
| **Chapter sub-nav** | Sticky 3-column band: **Previous** (`.nav-prev`, only with `.has-prev` on the wrap) · pill bar (centre) · **Next**. Compact bar ~35px (Figma "Frame 554"): `--doc-surface-2`, `1px --doc-border`, `7px` radius, `2px` padding; segments 11px Inter **700** `--doc-text-muted`, active = white over the sliding indicator. Prev/Next are **arrow-only rounded squares** (`44×35`, `#000`, `7px`) — the chapter label stays in the DOM as the accessible name but collapses with `font-size: 0`. Spans cols 1/-1. Hidden ≤900px. |
| **Page-colour scrim** | The band sits on solid `--doc-bg`; `.subnav::after` adds a 32px fade tail *below* the bar. Content scrolling up dissolves through the tail before reaching the solid bar, and the tail stays inside the 64px content offset so at-rest content is never dimmed. |
| **Sliding tab indicator** *(shared)* | One absolutely-positioned fill behind the tabs inside an inner **track**. The active tab's colour changes; the fill slides via `transform: translateX()` + width/height on `--doc-ease-spring` (~0.44s) so it glides **and stretches**. The track has `overflow: hidden` + the tab radius, so the spring overshoot is **clipped at the edges** and never crosses the bar's idle margin. `.init` guard = no slide on first placement; repositions on resize; reduced motion collapses it to a fade. Used by the sub-nav (`.pill-track` / `.pill-indicator`, `--doc-surface-raised` fill) and the code tabs (`.codetabs-track` / `.codetab-indicator`, solid `--doc-gold`, active text `#111`). |
| **Code block — tabbed** *(Figma "Frame 618")* | One warm gold-tinted panel (`--doc-code-surface`, `1px --doc-border`, `--doc-r-card`). Tabs float top-right as a segmented control on a `rgba(17,17,17,.45)` track. Body transparent. |
| **Code block — solo** | `.code-solo` — single `--doc-code-surface` card, **no border**, `--doc-r-card`. Highlight classes `.hl-k/.hl-s/.hl-c/.hl-t/.hl-n`. |
| **Reference table** | Bare `<table>`. Rows separated by `--doc-border`; first-column identifier is an `a.trig` link — on hover/focus a gold [Iconoir](https://iconoir.com) link glyph slides in from its left and the name underlines. |
| **Parameter table** | `.ptable` wraps a `<table>` in its own `overflow-x` scroller (thin styled thumb) for Name/Type/Default/Description. `td.p-default` gets a muted mono treatment; below the breakpoints each row restacks as labelled lines from the `data-label` the chapter supplies. **55 in the current documentation.** |
| **Callout** | **ONE card; the heading is the only difference.** `.note-wrap > .note` — `--doc-surface`, `1px --doc-hairline`, `--doc-r-card`, `--doc-space-8` padding, full column width, the design system's hexagon-alert glyph in white, mono label. `.note--tip` / `--warning` / `--critical` stay in the markup as semantic markers and are **intentionally inert**: no tint, no coloured edge, no per-type glyph. **Policy:** only Warning and Critical are cards — Note and Tip stay inline as `p.note-line`. The rewrite carries 101 callouts; the card is the interruption, so it has to stay rare. |
| **Result paragraph** | `p.result` — `--doc-hairline` rule down the left edge + a brightened `<b>Result:</b>`. Makes the outcome of every example scannable on a long reference page. **77 in the current documentation.** |
| **Prose list** | `ul.prose-list` / `ol.prose-list`, `li b` brightens to `--doc-text`. |
| **TODO placeholder** | `.todo` (gold-10 fill, dashed `--doc-gold-deep-40`, auto "TODO" tag) for editorial gaps; `.todo-tag` alone for the tag. |
| **Embedded example** | `.tg-preview > iframe.tg-frame` pointing at a **self-contained file in `visual-examples/`** — never inline markup. Default `8:5`; a header overrides it (see above), and `.ph-slot` / one-column layouts use `1:1`, because every example file is a 493 square. |
| **Example controls** *(host chrome)* | `docs-example-controls.js` finds each `.tg-preview` whose iframe `src` contains `visual-examples/`, adds `.vx-host`, and injects the **Full screen · Code · Replay** cluster (Figma "Frame 635") plus one shared modal. Sized in `cqmin` against the preview, so it is byte-accurate at a 1:1 preview and stays measured off the **shorter** edge as a banner widens — the host mirroring the example set's own "chrome never grows" rule. Labels are Geist. **The example files must never draw these.** Three silent failure modes: the folder must stay named exactly `visual-examples`, the wrapper class must stay `.tg-preview`, and spaced filenames need `%20`. |
| **Example modal** | `.ex-modal` — blurred overlay, rounded container, round action buttons floating *outside* it, preview ⇄ code panels cross-fading. The Code panel `fetch`es the example's real source and syntax-colours it with CodeMirror (material-darker) lazy-loaded from the CDN on first open, falling back to a plaintext `<pre>` inside `.vx-code-mount`. |
| **Placeholder slot** | `.ph-slot` inside a normal `.tg-preview` — a briefed-but-unbuilt example, square from the start, so dropping the real iframe in is a one-line change. |
| **Worked example block** | `.example-block` — a self-contained 2-column row (`.example-media` cols 1–4 + `.example-code` cols 5–11) so a demo aligns with its own code regardless of surrounding prose. Intro and `p.result` paragraphs stay outside it. |
| **See-also + footer nav** | `.footer-nav` at full 12-column width with a top rule: `.seealso` gold `↗` links left, `.chapter-nav` Prev + Next pills right (`1.5px --doc-border`, `--doc-r-round`). Both states driven by the single `.has-prev` class — without it Previous greys to `opacity .35` and stops taking pointer events. |
| **Navigation menu** | Always-visible **icon rail** (`--doc-nav-rail-bg`, 101px) of top-level sections, each a `--doc-r-tab` chip with an Iconoir line glyph + 12px label; active/hovered goes `--doc-gold`, marked by a sliding rail indicator. The **chapter panel** (`--doc-nav-panel-bg`, ~260px, full height) is a hover-revealed **overlay** — `position: absolute`, floats over content without pushing layout, stays open while the pointer is over the rail *or* the panel, closes ~180ms after leaving. Data = the `SECTIONS` array in `docs-nav-v2.js`; mount with `mountDocsNavV2(el, { activeSection, activeChapter })`. **Which version each href points at is rewritten by `docs-v2-canonical.js`, not decided here.** Hidden ≤900px. |
| **Mobile navigation** *(≤900px)* | Replaces the rail **and** the pill sub-nav. A fixed top bar (`--doc-mnav-h` 56px) is one button: menu glyph + current chapter name (ellipsised) + chevron. Tapping opens a **floating menu card** — inset on all sides, not full-screen — with the same panel background, border, radius and staggered spring reveal as the desktop panel, listing every section and all its chapters. Chapter names are a **read-only overview, intentionally not links** (product decision). Dismiss via the button, the backdrop, or `Esc`; scroll locks with `html.dnm-lock`. `body` reserves `--doc-mnav-h` of top padding. |

---

## How to use

1. Copy the `<head>` from any page in `chapters-v2/` — that is the canonical asset set and order.
2. Default every surface and text colour to a `--doc-*` token. Never restate a token's value.
3. A header is variation **A** or **B**. Write no header CSS and no scroll handler.
4. Every visual goes in a `.tg-preview` iframe onto `visual-examples/`. Never draw the controls.
5. Callouts: Warning and Critical only, as `.note` cards. Note and Tip inline as `p.note-line`.
6. Prose links inherit their colour and underline. Gold is for identifiers and example chrome.
7. `prefers-reduced-motion` gets a fallback on anything that moves.

### Adding a token

Only if something reads it, and delete it when nothing does. `var()` on a missing token silently
inherits rather than erroring, so a declared-but-unused rung reads as available and does nothing —
which is how this file came to document a 14px pill radius on a 7px bar, a 96px top nav that no
longer exists, and a signature easing applied to nothing.

---

## What was removed, and why

Recorded so nobody reintroduces one of these looking for a component that "used to be there". All of
it is in git history.

| Removed | Why |
|---|---|
| **`chapters/` — all 30 pages** | The previous version of the documentation. Deleted so no reader can reach it by accident (see the note at the top). Every chapter had already been rewritten except `advanced-topics` and `common-patterns`, which the rewrite deleted outright, and `_TEMPLATE.html`, a v1 authoring stub. |
| `docs-nav.css`, `docs-nav.js`, `docs-nav-menu.html` | The v1 navigation menu. Superseded by `docs-nav-v2.*`, which every chapter page loads; the v1 files were loaded by no chapter at all. |
| `.demo-left`, `.mini-demo`, `.replay` | The hand-drawn left-rail demo canvas (4:3, rings/diamonds motif, gold Replay pill). Every visual is now an iframe onto `visual-examples/` with injected controls. |
| `.tg-controls`, `.tg-headbar`, `.tg-btn` | The old round example-control buttons and the head bar that sat below a header. Replaced by the injected `.vx-controls` cluster. |
| `.note-connected`, `.note-connector` | The elbow connector from a left-rail NOTE to a code block. There are no free-standing rail notes any more, so there was nothing to connect. |
| `.prose-block`, `.v5-titlewrap` | Layout scaffolding from the v5/v6 chapter prototypes, replaced by `.ch-runway` / `.ch-banner` and the shared rhythm. |
| `.ex-code > pre` | An older plaintext fallback position. The Code panel's editor and its fallback both mount inside `.vx-code-mount`, never as a direct child of `.ex-code`. |
| Tokens: `--doc-fs-2xl/3xl/4xl`, `--doc-lh-prose`, `--doc-tracking-tight`, `--doc-tracking-widest`, `--doc-r-pill`, `--doc-r-full`, `--doc-space-1/20/24/32`, `--doc-nav-h`, `--doc-flow-label`, `--doc-gold-deep` | Declared and read by nothing. Several actively lied: `--doc-r-pill` said 14px for a 7px bar, `--doc-nav-h` described a fixed top nav that was deleted, `--doc-flow-label` a rhythm rung no chapter used. |

**One thing that looks dead and is not:** `.ex-code .CodeMirror` / `.CodeMirror-gutters`. Those
classes are created at runtime by the CDN library `docs-example-controls.js` lazy-loads, so they
appear in no file in this repo and a grep-driven sweep reads them as unused. They are load-bearing.

---

## Relationship to the site system

A **sibling**, not a replacement. The marketing site keeps `../tokens.css`. Shared DNA: dark theme,
gold accent (`#ffd882` ≈ site `#FFD782`), JetBrains Mono for code. Differences: warmer surfaces
(`#1c1c1c`/`#1e1e1e` vs `#111`/`#1f1f1f`), warm border `#21211f`, larger pill/round radii, and the
doc-specific components above.

The **visual examples** are a third system again, with its own stylesheet, units and type — see
[`visual-examples/visual-example.css`](../../visual-examples/visual-example.css) and the
`visual-example-design` skill. The boundary between it and this one is exactly the iframe edge: this
system owns the frame and the injected controls; that one owns everything drawn inside.
