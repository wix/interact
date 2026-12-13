# The chapter page

How an example reaches the reader: the host chrome drawn around it, the message contract
between the two, and how the iframe is embedded and pinned. Read when wiring an example into a
chapter, not while building it.

**Do not build Full screen / Code / Replay controls in the example.** That is host chrome,
drawn by the chapter page around the iframe — the example only *listens* (see the contract
below).

## The control panel (Figma "Frame 635" / placement "Frame 521")

The panel — a `#111` label bar over three olive `#584d33` icon buttons, **Full screen · Code ·
Replay**, docked bottom-centre 28px off the frame bottom — is built once and injected, not
hand-authored per page:

- **`design-system/docs/docs-example-controls.js`** finds every `.tg-preview` whose iframe
  `src` contains `visual-examples/`, injects the panel over it, and injects one shared modal.
  It is a **no-op** on a page with no such iframe, so it is safe to keep everywhere (it is in
  the chapter `_TEMPLATE.html` already).
- Styles are `.vx-controls*` in **`docs-chapter.css`**. The icons are the exact Figma glyphs
  (`Rectangle 405` / `Group 510` / `Vector 45`), each at its own design box; `overflow: visible`
  on the `svg` so the 1px non-scaling stroke is not clipped at the viewBox.
- **A chapter opts in with one line** — `<script src="../design-system/docs/docs-example-controls.js">`
  — plus `Geist:wght@400;700` in the Google-Fonts `<link>` for the labels. Nothing else: the
  injector lazy-loads CodeMirror (material-darker) for the Code panel on first open.

What each button does: **Full screen** opens the example large in a blurred modal (a fresh
iframe of the same `src`); **Code** opens that modal on the example's full fetched source —
which is why the docs must be viewed over **http://**, not `file://`, or the `fetch()` is
blocked; **Replay** posts `{ type: 'replay' }` to the iframe (the contract below).

**The modal draws NO heading.** The designer, 20 Aug 2026: *"lets open the modals without a headline at
all. it looks and feels better since we have the labels in the examples already."* The example
names its own trigger on its label plate, so a heading above it said the same word twice. Do not
add one back.

The name still exists, as `data-vx-name` on the iframe, and it becomes the dialog's `aria-label`
— announced on open, never drawn. Its value is the example's LABEL PLATE text verbatim, case
included (`TRIGGERS`, `HOVER`, `POINTER MOVE`, `viewEnter`), plus the right-hand plate where
there is one (`HOVER · LAYERS`); the three examples with no plate take the first segment of
their `<title>`. It is a second attribute rather than a reuse of `title` because `title` is the
iframe's *accessible* name and has to stay a full sentence for a screen reader — which is also
the fallback if `data-vx-name` is missing.

**THE CLUSTER DOES NOT SCALE — it is absolute px, one size in every frame.** This is the one
place the set's unit logic does *not* apply, and the exception is the point: `--vx-u0` keeps an
example's own chrome proportional to its frame, but Full screen / Code / Replay are not chrome
*in* a drawing, they are controls a reader has to read and hit.

It was sized in `cqmin` against the preview (1 design px = 100/493 cqmin), which is exact at a
493 frame and a different size in every frame the docs really use — measured, the label ran
14.39px in a 720 one-column preview, 10.25px in the 1275-wide banner, 7.85px in the 393 preview
of a two-column desktop and **6.99px on a phone**: a 2:1 spread, smallest exactly where a finger
has to land. The designer, 20 Aug 2026: *"i dont want them to scale down since we need the buttons and
text to be pressable and legible."*

So every measurement is the Figma design px held at 1:1 through `--vx-ctl-u` on `.vx-controls`,
which is the single knob if the whole bar should grow. **Do not put a `cq`, `vw` or `vh` unit
back in this block.** The ceiling on the knob is the smallest frame the bar ever appears in — a
morphing header parked at a 1280 window, 340px wide, and a phone preview at 350 — so the
251.76px bar can grow by about **1.19×** before it stops having margins. Anything genuinely
touch-sized (a 44px target is 2.1×) needs the button *proportions* redesigned, not the knob.

## The iframe ↔ chapter contract

Inbound, and this is all that exists today — the example *listens*:

```js
window.addEventListener('message', (e) => {
  if ((e.data || {}).type === 'replay') { /* reset this example */ }
});
```

For a mode-switching example, `replay` should re-apply the **current** mode with a force
flag rather than reset to the first — the reader is looking at one mode and expects that
one to rewind.

**Outbound is a convention still to be implemented, not something that exists.** The brief's
named-effects gallery ("make the iframe and code block talk to each other — switch effect and
see it in the code") needs the example to post *outward*, which the rule at the top of this
file otherwise forbids. When that gets built, use this shape rather than inventing one per example:

```js
// in the example, at the end of applyMode()
parent.postMessage({ type: 'vx:mode', example: 'named-effects-gallery', mode: name }, '*');
```

```js
// in the chapter page
window.addEventListener('message', (e) => {
  if (e.source !== iframe.contentWindow) return;      // never skip this check
  if (e.data?.type === 'vx:mode') showCodeFor(e.data.mode);
});
```

The chapter may also drive the example the other way with
`{ type: 'vx:setmode', mode }`, which the example handles by setting `location.hash` — so
hash routing stays the single path into a mode and there is no second code path to keep in
sync.

Two rules for any outbound message: the example stays **fully usable standalone** (the
message is an enhancement, never a dependency), and the chapter **always** verifies
`e.source`.

## Embedding

The example is an iframe in the chapter page, and its container carries the frame's shape:

```html
<div class="tg-preview" id="clickHexPreview" style="aspect-ratio: 1/1">
  <iframe src="../visual-examples/click%20example/click-hexagon.html?v=38"
          data-vx-name="CLICK" title="Three nested hexagons; click to play a quarter turn…"></iframe>
</div>
```

`aspect-ratio` on the container is what makes the iframe's shape match the Figma frame's —
`1/1` for a square design. Set it from the design, not from what looks right in the column.

For a sticky hero, the `.sticky-section` wrapper must close **after** the element the
example is explaining — for `viewprogress.html` that is the end of the code block, so the
code block sits inside the flow column and the section's bottom edge is its bottom edge.
Grid placement can force this: in `click-hover.html` the section had to close before
`.example-block`, because `.example-media` occupies grid columns `1 / 5`.

## HEADERS: THERE ARE EXACTLY TWO, AND YOU DO NOT WRITE EITHER OF THEM

**The designer, 17 Aug 2026: "i want header behaviour to act the same in ALL CHAPTERS. there are only two
variations, with shrink and sticky, and without. thats it. i do not want to edit this again in the
future."**

That is a settled decision, and this section is short because of it. **A header is one of two
shared components. Do not hand-write geometry, a scroll handler, or a height for a header — ever.**

| | Variation A — MORPH | Variation B — STATIC |
|---|---|---|
| What it does | wide banner shrinks into the 1:1 rail square, pins, releases | wide banner scrolls away with the article |
| Markup | `.ch-runway` + `.sticky-section` > `.sticky-demo` > `#chPreview` | `.ch-banner` > `.tg-preview` |
| Script | `docs-chapter-header.js`, one `mountChapterHeader()` call | **none** |
| Page CSS | **none** | **none** |
| Used by | viewenter, viewprogress, click-hover, pointermove, config-object, first-interaction | what-is-a-trigger, introduction |

Two things the choice is **not** about. It is not about where the example sits — B is a top-of-page
hero on `introduction`, A is also at the top of its five. And it is not about the example's ratio — A
requires a square form to shrink *to*, which is the only hard precondition. Ask when an example has
none; otherwise assume A.

Both take their height from `--doc-hero-h` and both become a 1:1 square below 820px. The whole of
variation A is:

```html
<div class="ch-runway" id="chRunway" aria-hidden="true"></div>
<div class="sticky-section" id="chSection">
  <div class="sticky-demo" id="chHome">
    <div class="tg-preview" id="chPreview"><iframe class="tg-frame" src="../visual-examples/…"></iframe></div>
  </div>
  <div class="flow"> … <div class="codeblock" id="chRelease"> … </div>
</div>
…
<script src="../design-system/docs/docs-chapter-header.js?v=29"></script>
<script>
  mountChapterHeader({ preview: 'chPreview', home: 'chHome', section: 'chSection',
                       runway: 'chRunway', release: 'chRelease' });
</script>
```

The ids are **canonical, not per-chapter** — that is what lets `#chPreview { aspect-ratio: 1/1 }`
live in `docs-chapter.css` instead of on the page. The mount call is byte-identical on all five
pages. Read the header block of `docs-chapter-header.js` for the contract; it is the only place the
motion exists.

### WHY IT IS ONE FILE — the mistake this replaced, so it is not made again

Until 17 Aug the rig was an ~80-line IIFE **pasted into every header chapter**, and this reference
said "copy one of them rather than re-deriving it." Ten copies. They were behaviourally identical
except for one line: `chapters/config-object.html` still computed its banner height as
`flow.offsetWidth * 0.625` — an 8:5 of the *article column* — while the other nine used the height
law below. That is invisible until you resize the window, and then the banner **scales down in both
dimensions** instead of only narrowing: 513 tall at 1600 but 292 at 900, against a correct 474.

The designer found it by resizing her browser, twice, across two sessions. The lesson is not "check the
copies," it is that **a behaviour with ten copies has no definition**. If you ever find yourself
about to duplicate a rig, that is the bug.

### THE HEIGHT LAW — constant height, fluid width

**The designer, 16 Aug 2026: "responsive meaning not scaling down in height. not a jump in size, a fluid
change in width,"** then: *"how the header of what is trigger chapter behaves is how i want all of
them to behave. right now the other headers are jumping in size and not fluidly responsive."*

**A banner HOLDS ITS HEIGHT AND ONLY ITS WIDTH FOLLOWS THE WINDOW.** It must never scale as a whole.

```css
:root { --doc-hero-h: clamp(200px, min(57vh, 100vw / 1.9), 515px); }   /* docs-chapter.css */
```

57vh so a short window gets a proportionate band; 515 so a tall one does not get an absurd one; and
`100vw / 1.9`, **inert above about a 975 window**, easing the band down below that so a narrow one is
not handed a strip taller than it is wide. Three terms, no breakpoints, and **nothing that scales
with the article column** — that last part is the whole point.

**This is the only place the header height is written.** Variation B uses the property directly;
variation A's rig reads it back out of a resolved computed style (`headerHeight()`) rather than
recomputing it in JS. A JS copy of the formula is precisely the drift that was removed — do not
reintroduce one, and if you need the number in a test, measure it.

Current, and identical on all twelve header pages (v1 and v2), at a 900-tall window:

```
@1600 1435×513   @1440 1275×513   @1280 1115×513   @1100 935×513
@1000  835×513   @900   836×474   @800   736×736 (square, static, no morph)
```

A wide-composition header should also let its **spread** absorb the width rather than its scale —
see `combo what is trigger`, where the shapes keep one size from 1920 down to ~1100 and only the
gaps between them move.

### THE ONE THING THAT IS PER-CHAPTER: the release anchor

`#chRelease` is where the square stops and hands off — i.e. **where the prose takes over from the
demo**. It is an editorial choice and the only one: `click-hover` releases at its `triggerType`
table, `pointermove` at the named effect example's code block (the designer: "make the sticky stop when
reaching code block of the named effect example"), `config-object` at the demo's own config.

**Pin it by id, never positionally.** Every page used `querySelector('table')` or
`querySelector('.codeblock')` once, which silently grabs whatever now comes first — inserting one
table above it moves the release point with no error anywhere.

Note the asymmetry with the plain sticky-section rule above: a section *closes after* what it
explains, but a morph header *releases at the top of* its anchor. Confirm which is wanted.

### Mobile, and why B exists at all

Below **820px** the page is one column, so there is no left rail for a banner to shrink *into*.
Every header is a **1:1 square in the flow with no scroll animation** (the designer, 16 Aug: *"in mobile, we
dont need the acroll resize animation for the header since the design is one column… lets fix it for
all headers and mark this change going forward every time we design a header."*). Both halves are
shared now — the `@media` block in `docs-chapter.css` and the `MOBILE`/`park()`/`refit()` guard in
the rig. **You need both:** `!important` cannot undo the inline `transform` the rig writes on
`.flow`, which is exactly how v1 config-object ended up dragging its article 82px over the demo.

Variation B exists because the morph needs a **square version of the example to shrink to**.
`what-is-a-trigger`'s board has none: it is one 1837 × 995 composition holding all five triggers at
once, and a 1:1 crop of it is not a smaller version of anything (the designer, 13 Aug: *"remember this
example is a wide header with no shrinking and sticky animations"*). So **assume A**; if an example
has no square form, say so and ask — the answer is B, and B is no code at all.

**Expect a wide composition to letterbox in either variation.** A 1.846 board in a 2.81 frame
renders at `min` of the two axes: at 1435 × 513 it is ~944 wide with ~246 of dot field either side.
That is correct (*a letterboxed tile is a SCALE*) and at this ratio it is the only option — filling
the width would need 777 of height in a 513 frame. If the drawing must be bigger, the K factor or
the ratio changes; do not crop.

**Measuring a header is a trap worth knowing.** `.flow` carries a scroll-linked `translateY` inside
the runway, so reading the anchor's position at scroll 0 gives a number the reader never sees — I
measured a release point 232px off that way. Scroll past the runway first, where the transform is 0.
And in a headless harness, an **offscreen iframe has its rAF throttled**, so the scroll handler never
runs and every row reads as "no morph": put the iframe on screen, or call
`iframe.contentWindow.__chapterHeader.refit()` after setting the scroll, which is deterministic.

**Check the reader can still scroll past it.** A banner that fills most of the fold and contains
a `viewProgress` example forwarding the wheel to an inner scroller *can* trap the page. This one
does not, and it is worth knowing what "does not" looks like: it consumes the wheel only while
its inner container has room and then releases — measured in the chapter at 3 notches of 120px
to drive the spiral's 331px range, page scrolling normally from the 4th, and both rewinding on
the way back up.

**Naming.** Prefer a flat `visual-examples/<trigger>-<object>.html`. The existing
`click example/` folder has a space in its name, which has to be `%20`-escaped in every
`src` that reaches it — do not add more folders like it.

**Every example iframe carries the page's `?v=`.** `src="../visual-examples/foo.html?v=35"`, the same
generation as the page's CSS and JS. The dev server sends `Last-Modified` and **no `Cache-Control`**,
so the browser applies heuristic freshness and an iframe can go on showing a cached copy without
revalidating — a page reload does not reliably refetch it. Until 18 Aug 2026 the examples were the one
asset class with no cache generation at all, and the symptom is brutal to debug from the outside: the
edit is on disk, the edit is in the server's response, and the browser shows the old drawing. The designer hit
it as *"i dont see the changes for some reason. it looks the same to me."* `vx-headers.mjs` now fails
on an unversioned or mismatched example iframe.

Adding the query is safe for the host chrome, which was checked rather than assumed: the injector
gates on `src.indexOf('visual-examples/')` against the raw attribute, so the substring still matches,
and the Code panel's `fetch(src)` and the Full-screen modal both take the query verbatim. Verified
after the change — `Full screen · Code · Replay` still inject on every page.
