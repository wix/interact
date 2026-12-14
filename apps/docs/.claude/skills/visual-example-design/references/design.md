# Visual example design system — the look

Everything that decides how an example *looks*. Read this before styling anything. The shared
stylesheet, `visual-examples/visual-example.css`, owns every value that appears in more than
one example — **link it and use its classes, never restate its values**.

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="visual-example.css" />   <!-- path relative to the file -->
<style>
  /* ONLY this example's object goes here */
</style>
```

## The design origin

Every example is derived from a Figma frame in **Interact-LP**, designed at
**493 × 493**. Convert measurements by dividing the Figma pixel value by **4.93**,
which yields a number in `--vx-u` / `--vx-u0` units — i.e. percent of the design's
side. Always record the Figma pixel value in a trailing comment:

```css
height: calc(var(--vx-u0) * 5.6795);   /* 28 */
```

Sample colours off the render and match them back to the tokens rather than
leaving loose hex. When a measurement disagrees with the Figma metadata, trust the
render and say so in a comment.

### Getting geometry out of a Figma frame, in the order that works

`get_metadata` is an index, not a measurement. **A rotated, skewed or scaled node reports a box
that is not what you see** — its pre-transform size, and sometimes a y that is off by tens of
pixels. Two exports and one calculation get you the truth:

| Ask for | Returns | Use it for |
|---|---|---|
| `get_design_context` on the **group** | one SVG per child *plus* each child's true rendered `left`/`top` and its CSS transform | positions, and the transform the designer actually used |
| `get_design_context` on a **single vector/group** | an SVG URL whose paths are **flattened** — every ancestor transform baked into the coordinates | shape, in the group's own coordinate space |
| `get_screenshot` | a PNG | confirming both, by measuring extremes in pixels |

The group's SVG origin is the group's own box, so `path coordinate + group x/y` is a frame
coordinate — **verify that on one node before trusting it on forty** (the `once` ream was checked
against its render at all four extremes: 86.2/403.8/198.3/343.5 predicted against 87/403/197/343
measured).

**Two poses of one shape are usually an affine map, and you can recover it exactly.** Solve
`M · (upright vertices, centred) = (flat vertices, centred)` from two side vectors, then decompose
into `rotate` / `skewX` / `scaleY`. If the numbers come out near-round — and they will, because the
designer used a transform handle — you have found the construction rather than approximated it:
the hover `once` sheet gave `rotate(-26.5649°) skewX(7.1248°) scaleY(0.99228)`, reproducing all
four vertices to 0.0005px, against the `-26.57 / 7.13 / 0.99` Figma independently reports. Build
the animation on the decomposition, not on two hand-tweened outlines — then the motion is that
transform unwinding, which is what the design means.

Finally: **a name is not an address.** These tools resolve nodes by id only, and Figma keeps a
name on a duplicate, so two frames can share one. Ask for a link to the frame rather than
searching an id space; probing neighbouring ids and dumping the page both fail (the page dump is
depth-capped and silently stops short of the newer frames).

## The two units — the whole responsive model

| | | |
|---|---|---|
| `--vx-u0` | `min(1vw, 1vh)` — never grows past the square | **chrome**: type, plates, dot lattice, edge insets |
| `--vx-u` | `min(1vw, <K>vh)`, defaults to `--vx-u0` | **the object** |

Chrome is furniture around the object, so it must look identical whatever shape
the frame is. The object may grow into a wide frame. On a square or taller frame
the two units are equal and the composition is byte-for-byte the design.

Set `K` per example in a `body` or `:root` block — objects of different proportions
need different framing. Current values: hexagon `1.45` (48.244u square → ~70% of
the frame height), viewProgress rectangle `1.28` (40.84u tall → ~52%), and
scrollytelling `1` — see the rule immediately below.

**`K = 1` is a legitimate answer, and you must check for it.** A composition drawn
edge-to-edge vertically has no headroom to scale into, and forcing one clips it. Derive
the ceiling rather than guessing: with the object's content spanning design rows
`yTop … yBottom` of the 493 side, a centred stage of side `s` in a frame of height `H`
needs `(H − s)/2 + s·yTop/493 ≥ 0` and `(H − s)/2 + s·yBottom/493 ≤ H`. The tighter of
the two binds. For the scrollytelling square the top circle sits at y = 3.4 (0.68%
clearance), which caps `s` at `1.0138 H` — so `K = 1`, and on a wide frame the
composition holds its designed size and simply gains dot field either side. Say so in
the comment, with the numbers.

```css
body {
  /* say WHY this K: what the object measures and where it lands */
  --vx-u: min(1vw, 1.45vh);
}
```

Three rules constrain `K`, and they are not negotiable:

1. **The object must never overflow the height.** Check the largest plausible
   frame, not just 1:1.
2. **The object stays dead-centre** — use `.vx-stage`, which does
   `top: 50%; left: 50%; translate: -50% -50%`. An object that drifts off centre
   as the frame changes shape reads as broken. This is the one thing most likely
   to be got wrong; verify it numerically — see [verify.md](verify.md).
3. **Chrome stays on `--vx-u0`.** If chrome grows with the object, the type ends
   up competing with it.

### A design frame that is not the 493 square

`--vx-u` defaults to 1% of the largest square that fits, because every design in the set was
drawn at 493 × 493. One is not: `combo what is trigger` is a **1837 × 995** board. There, `K` has
nothing to scale — the design has its own two axes — so the object's unit is written from them:

```css
--vx-u: min(100vw / 1837, 100vh / 995);   /* ONE DESIGN PX of this frame, not 1% of a side */
--u: var(--vx-u);                         /* the file's own shorthand, so every calc() reads
                                             `calc(<the number Figma reports> * var(--u))` */
```

That is the same thing `K` does — hold the aspect, take whichever axis binds — stated for a
frame the default cannot describe. **`--vx-u0` is left alone**, so the dot field still keeps its
density while the drawing scales, and the harness's `min(1vw, 1vh)` check still passes.

Two consequences worth knowing before reaching for this:

- **The unit's granularity changes.** On a 493 design one unit is 1% of the side; here it is one
  design pixel. Both are right; do not convert a file's numbers to the other convention, and say
  in the comment which one is in force.
- **Do not ratio-lock the frame to the design.** A `.shell` with `aspect-ratio` and
  `width: min(100vw, 100vh · W/H)` produces exactly the same scale and letterboxes against bare
  panel — see *a letterboxed tile is a SCALE* below. Let the frame fill the viewport, put
  `.vx-field` on it, and centre the board in it with `.vx-stage`.

### When the frame is much wider than the design: STRETCH THE LAYOUT, NOT THE SHAPES

The rule above holds the aspect, so a 1.85 composition in a **2.81** frame letterboxes — and if
the design also has its own margins, very little of the frame is ink. That is what happened to the
combo board as a chapter header: the drawing spanned **51% of the width**. The designer: *"it doesnt fit
the composition very well."*

The fix is a **second unit for horizontal position only**. Sizes stay isotropic so nothing
distorts; positions spread so the composition reaches both edges.

```css
--cb-x0: 209; --cb-y0: 114;                                     /* the content box's origin */
--cb-u-design: min(100vw / 1837, 100vh / 995);                  /* THE FLOOR — see below    */
--cb-cap: calc((100vh - 6 * var(--vx-u0)) / 766.29);            /* fill the content HEIGHT  */
--cb-wid: calc((100vw - 5 * var(--vx-u0)) * 0.79407 / 1419.21); /* what the WIDTH affords   */

--vx-u: max(var(--cb-u-design), min(var(--cb-cap), var(--cb-wid)));   /* every SIZE */
--ux: max(var(--u), min(calc((100vw - 5 * var(--vx-u0)) / 1419.21),
                        calc(var(--u) * 4.2337 - var(--cb-u-design) * 3.2337)));  /* every x */
```

Then: an **x** is `calc((<Figma x> − var(--cb-x0)) * var(--ux))`, a **y** is
`calc((<Figma y> − var(--cb-y0)) * var(--u))`, a **horizontal span** is
`calc(<Figma w> * var(--ux))`, and **everything else** — sizes, radii, insets, type, strokes, both
axes of anything square or circular — stays on `--u`.

Four things make this work rather than merely compute:

- **The board becomes the design's CONTENT box, not its artboard.** Then the object's box is the
  ink's box: `.vx-stage` centring is exact, `data-vx-extent` is unnecessary, there is no separate
  origin to get wrong, and a pointerMove hit area covers the whole drawing.
- **`max(u_design, …)` is the floor and it is load-bearing.** Without it, driving `--u` off the
  content box enlarges the composition on *square and tall* frames too — 23% at 493 × 493, a silent
  regression on shapes nobody asked to change. With it, `--u` can only grow, and only on a frame
  wider than the design's own aspect. Both the floor and the ceiling then fall out for free: `sx`
  clamps to exactly 1 on square/tall frames and saturates on very wide ones.
- **Derive the constants, do not fit them.** `0.79407 = 1419.21 / (1837 − 5·9.95)` makes the width
  arm equal the design's own scale *at* the design's own frame — round it **down** so `max()` picks
  the floor there and the identity is exact by construction.
- **Assert the identity numerically.** Baseline first, then confirm `u` and `sx` are unchanged to
  five decimals at every shape where `sx` should be 1, and that every landmark still inverse-maps
  to its Figma coordinate. That check is what caught the missing floor.

**A non-uniform x-map must be applied UPSTREAM of any arc-length, simulation or local-frame maths
— never to the drawing.** On that board the creature's trail is a flattened Bézier feeding an
arc-length parametrisation, a heading measured off a chord, a triangle scaled in its own rotated
frame, and a Verlet cloth of rest *lengths*. All of those assume isotropic space. The map goes on
the **sampled points** and nowhere else — a cubic Bézier is affine-invariant, so mapping the
samples is identical to mapping the control points, and arc length, headings, durations and baked
keyframes all re-solve off the remapped curve with no further edits. Prove it with the shape's own
CTM: the stage's viewBox→screen mapping must have ratio 1 and zero skew, and every deliberately
anisotropic child must report the *same* ratio at every frame shape.

Two costs to plan for. **Anything solved from the path's length becomes a function of the frame**,
so a resize needs a rebuild — hold the loop's phase across it and re-seed through the existing
stall path. And **a percentage of the board silently changes meaning** when the board's box does:
convert every one of them in the same edit, or they keep computing and quietly move.

### Frames that widen

An object whose frame is a rectangle may also stretch horizontally rather than
letterboxing. Keep the design's side margins and cap the aspect so a very wide
frame stops growing the object and simply centres it in more dot field:

```css
--win-h: calc(var(--vx-u) * 40.84);                                  /* 201.32 */
--win-w: min(calc(100vw - var(--vx-u) * 10.28),  /* the design's 5.14u margins */
             calc(var(--win-h) * 3.6));          /* aspect ceiling             */
```

At 1:1 `100vw - 10.28u` resolves to exactly the design width — that identity is
what keeps the square case honest.

### A letterboxed tile is a SCALE, not a window — do not clip to it

When an example has only a square design, the honest fallback on a wide frame is to keep the
object square and let it centre in more dot field. That box exists to fix one design pixel against
`min(100vw, 100vh)`, and **that is all it is for.** If the object's motion is designed to leave the
frame, clipping to the tile cuts it off at an edge the reader cannot see — on a 1435×511 frame the
square tile's right edge lands mid-screen, and departing sheets died there. It reads exactly like a
mask, which is how the designer described it.

So: clip to the tile only when the object is meant to stay inside it (the sheet fan's stack is —
its own comment says the clip is what stops it spilling). When things are meant to leave, let them
out and let the **window** do the clipping; `body` is already `overflow: clip`, and chrome later in
the DOM still paints over them. Then size the travel to clear the *window* at any aspect: whichever
way it is stretched, one of the tile's own edges IS a window edge — full height on a wide frame,
full width on a tall one — so clearing the further of those two tile edges is sufficient everywhere.

This is checkable without pixels, because hit-testing honours `overflow`: scan points beyond the
tile edge for the object's own shapes, then force the clip back on and scan again. If the second
scan is not zero, the check is measuring the wrong thing (671 hits against 0 in the once mode).

### Content inside a widening frame

Express content positions as **fractions of the frame's width**, not in `--vx-u`,
so the composition spreads instead of bunching against one edge — and so gaps
between repeated items open up rather than leaving dead space:

```css
left: calc((100vw - var(--win-w)) / 2 + var(--win-w) * var(--zigf));
```

Take the fractions from the Figma frame: `(figmaX − frameLeft) / frameWidth`.

## Colour

Use the variables; never re-declare the hex.

| Variable | Value | Use |
|---|---|---|
| `--vx-bg` | `#111111` | canvas, and every type plate |
| `--vx-gold` | `#ffd882` | active type, the object's strokes and fills |
| `--vx-dim` | `#584d33` | inactive type (gold @ 30% over bg) |
| `--vx-hover` | `rgba(255,216,130,.65)` | link hover — deliberately between dim and active, so a hover never impersonates the active item |
| `--vx-dot` | `rgba(255,216,130,.5)` | the lattice |
| `--vx-hairline` | `rgba(255,216,130,.7)` | frame borders, meter tracks |

The distinction that matters: **a frame's border is `--vx-hairline` (70%), the
object's own strokes are full `--vx-gold`.** The frame recedes; the object does not.

## The dot lattice

`<div class="vx-field"></div>` — nothing else. Never re-implement it.

It is a texture, not part of the object: pitch `1.72u0` (8.48 @ 493), dot a fixed
`1.1px`, and it **stretches to the frame** inset `3u0 / 2.5u0`. So its density is
identical at every frame shape and it simply gains more dots as the frame grows —
it is never stretched, and never confined to a centred square.

## Type plates

All type sits on a plate: `.vx-tag`. Geist Bold, `max(9px, 3.6836u0)` (18.16 @
493), line-height 1.08, tracking −0.03em, uppercase, gold on an **opaque** `#111`
plate 28 tall with a 3 radius.

Opaque matters — plates read as holes punched in the dot field, not as a tint over
it. `max()` not `clamp()`: a ceiling freezes the type while the plates and object
carry on, leaving small letters adrift in a wide plate.

**Padding is always the hug: 8 either side, never a fixed width.** This is the
CLICK plate's padding and it is the default for every label in the set.

```html
<span class="vx-tag vx-tag--left vx-row-1">CLICK</span>
<p    class="vx-tag vx-tag--centre vx-row-1">Scroll down <span aria-hidden="true">↓</span></p>
```

| Class | Effect |
|---|---|
| `vx-tag--left` / `vx-tag--right` | anchors `--vx-edge` (5.14u0 ≈ 25.35) off that frame edge |
| `vx-tag--centre` | centred on the frame |
| `vx-tag--dim` | inactive colour |
| `vx-row-1` … `vx-row-4` | the design's row tops: 28 / 66 / 104 / 141 |

Left and right share one inset, so the two text columns are mirror images at every
frame shape. Add only *placement* locally; never restate the plate.

If tracking closes a gap before a trailing glyph, give that glyph its space back
rather than loosening the whole label:

```css
.eyebrow span { margin-left: .3em; letter-spacing: 0; }
```

### Type that is PRINTED ON the object rides `--vx-u`, not `--vx-u0`

"All type sits on a plate" and "chrome stays on `--vx-u0`" are the same rule seen twice, and both
assume the type is furniture *around* the object. **One design in the set has no plates at all** —
`combo what is trigger`, whose five labels are set inside the hexagon, across the top card, on the
leading circle, in the rail and on the towed banner. Each one belongs to the drawing it names, so
it must scale with it; pinned to `u0` it would slide off its shape as the frame changed.

So: read the frame. **A label with a `#111` plate under it is chrome — `.vx-tag`, `u0`. A label
drawn on top of a shape is part of that shape — the object's unit.** The harness now reports
`type plates — none` instead of failing when an example has no `.vx-tag`, so this is a supported
shape, not a workaround.

And **a floor on object type is not free.** `max(9px, …)` is right for a plate, which hugs its own
text and can grow. It is wrong for a word printed *across* a fixed shape: freeze the word and the
shape keeps shrinking under it until the word overflows it. On that board a 14px floor pushed
SCROLL outside its circle below a ~777-wide render, and — worse — could not be applied to the one
label set inside an SVG `viewBox` at all, because there is no way to opt a single length out of the
viewBox transform. The result was two type sizes on a board whose whole point was one. If some
labels cannot take the floor, **none of them should have it.**

## The message plate — the set's one way of speaking in words

The designer, 18 Aug 2026: *"i like how the message of scroll down looks in the viewenter header. lets make
this how the message looks on mobile. same text style same location."*

`.vx-hint` (`visual-example.css`) is that plate, promoted out of `viewenter-triangles` where it began
as "Scroll to see behaviour". Anything the set says **to the reader** — as opposed to labelling a
part of the composition — uses it, and nothing copies its values into a local rule again.

It differs from `.vx-tag` in five ways, each deliberate: **dead centre** (`fixed`, 50/50) because a
message is addressed to the reader rather than attached to a thing; **11 not 18.16** so it reads as
an instruction and not as one more label; a **hairline border**, the only plate in the set with an
edge; **sentence case**, not the enforced caps; **weight 400** against the plates' 700. Everything
else is the shared plate — same height, radius, opaque `--vx-bg` hole in the lattice, and a hug
rather than a fixed width. It paints *over* the composition.

Keep messages **short**: the 8px floor plus `nowrap` is what holds one on a single line in a small
frame. Measured, 43 characters is 173px at the floor, which still fits a 320 frame inside its
`--vx-edge` insets.

### `.vx-hint--nohover` — the example that cannot run on this device

An example that rests on touch switches itself off with a `(hover: hover)` condition; without a
message it just sits there looking broken. Five examples do this: the two hover ones and the three
pointerMove ones.

**The gate marks a decision, not a capability, and the two are not the same question.** `hover` and
`interest` genuinely have no touch equivalent — there is no hover-out to unwind on, the same reason
`first-interaction` moved from hover to click. `pointerMove` is not in that category: the library
binds plain `pointermove`, a touch drag emits it, and driven over CDP on an emulated phone a drag
walked every pointerMove composition across **both** axes to the coordinates a mouse reaches. It was
ungated on that evidence for three days and worked. It is gated again anyway — the designer, 23 Aug 2026:
*"i dont want the pointermove examples to work on mobile. lets give them the same treatment as hover,
with the same message."* A pointer roams a field; a finger has to be pressed down to be anywhere, and
that is a different gesture teaching a different thing.

So: **do not remove a gate because you proved the trigger works on touch** — that is not what the
gate answers, and the proof is already in those files' config comments. Ask. And do not *add* one on
the assumption a trigger cannot work: say which trigger and why, because this page once asserted
pointerMove could not, and was wrong for months.

```html
<script src="vx-host.js?v=37"></script>
<p class="vx-hint vx-hint--mobile">This trigger type is not supported on mobile</p>
```

Three rules, each of which has already been got wrong once:

- **Only when the example is ENTIRELY gated.** If some of its triggers work on touch and some do not
  — `combo what is trigger`, whose fan is gated but whose `activate` / `pointerMove` / `viewProgress`
  parts are not — it stays as it is. The designer, same message: *"examples that imclude some triggers that
  works on mobile and some that dont keep as is for now."* A blanket "not supported" over an example
  the reader can half-use is a lie.
- **The message keys off the site's PHONE BREAKPOINT, the example's resting keys off HOVER.** Two
  different questions, deliberately. The designer, 18 Aug 2026: *"this messege should appear only on the
  mobile brekpoint and not on desktop."* `@media (hover: none)` was the first attempt and it is not
  the same thing — a desktop is never `hover: none` at any width, so narrowing a desktop browser to
  the phone layout showed nothing, which is how the message came to be invisible in review.
- **And it cannot be a width query inside the example.** An example is an iframe, so its own width
  is the *demo's* width. Measured: at a 1281px desktop the demo iframe is **359px**, and on a 390px
  phone it is **359px** — the same number, opposite answers. `vx-host.js` reads the host page's
  width and sets `vx-mobile` on `<html>`; link it from any example carrying the message. It is the
  only thing that can tell the two apart.
- **The composition stays fully visible, and it must actually REST.** Gate the interaction in the
  config with `(hover: hover)` so it comes to a stop on a complete drawing (frame 1, not a
  half-applied pose). This matters for `interest` especially, which resolves to hover on a pointer
  device and to a tap/long-press on a touch one — so a hover example runs on a phone unless it is
  gated, and the message would sit over something visibly working. The designer, 18 Aug 2026, on the two
  hover examples: *"make them rest."*

## Stroke weight

Hairlines are **1 device px, always**, however far the object scales.

For SVG: author `stroke-width: 1` in the shape's own viewBox — size the viewBox so
1 unit = 1 design px — and add `class="vx-stroke"`
(`vector-effect: non-scaling-stroke`) to every stroked shape. Without it, scaling
the object multiplies the unit and thickens every outline. For CSS borders just
use `1px`.

**`max(1px, calc(1 * var(--u)))` is the trap to watch for, and it is not a floor.** It reads like
one — "at least a pixel" — but `--u` exceeds 1px on any frame larger than the design, so the max()
picks the scaled arm and the hairline thickens with the drawing. It is a ceiling-remover written
as a floor. Four borders on `combo what is trigger` carried it and were 1.63px on a 3000 × 1700
frame. `1px` is already the floor; write `1px`.

Check the SVG shapes too, not just the borders: two of that board's strokes had no `vector-effect`
at all and were invisible at the design size, where the CTM happens to be 1. **Measure at a frame
larger than the design** — `stroke-width × Math.hypot(ctm.a, ctm.b)` unless
`vectorEffect === 'non-scaling-stroke'` — or you are testing the one case that cannot fail.

### If a CSS `transform` scales an ancestor, both of those stop working

**Measured on `pointermove-named-ellipse-stack`,** which scales its whole composition with one
`scale` on a wrapper so the travel grows with the shapes. Everything inside a scaled ancestor is
multiplied, hairlines included, and the two obvious fixes both fail:

- **`border-width` cannot be compensated. Chrome clamps it to a 1px floor** — `calc(1px / 1.45)`
  *and* a literal `0.6897px` both compute to `1px`, then render at 1.45 device px. Verified with a
  probe element, so do not spend time on arithmetic here.
- **`non-scaling-stroke` alone does not rescue it.** It neutralises the element's own viewBox
  mapping, **not** a CSS transform on an ancestor outside the SVG — the wording above invites that
  assumption and it is wrong. Measured at 1.5px on a wide frame with `.vx-stroke` applied.

What works is the pair, and it is the reason to reach for SVG at all here:

```css
.ring { stroke-width: calc(1 / var(--k)); }   /* .vx-stroke takes the viewBox out; this takes
                                                 the ancestor scale out. No 1px floor on
                                                 stroke-width, unlike border-width. */
```

Gradient stops behave like `stroke-width`, not like `border-width` — no floor — so a
`repeating-linear-gradient` hairline compensates with `calc(1px / var(--k))` directly.

**So: a shape that must keep a hairline while an ancestor scales has to be SVG.** A bordered div
cannot do it. Check the rendered ink rather than the computed style, since the clamp happens at
computed-value time and the style will read `1px` while the paint is thicker.

**Second case, and the scale came from JS: `index-mobile` (the About Interact hero).** Its `#stage`
is scaled by `layout()`, not by a CSS variable, so there was no `--k` to divide by and every hairline
in the file rendered at the stage's scale — 0.875px in the chapter banner, 0.710 at a 1200 window,
0.420 on a phone, and 1.000 only at the design's own size. Two things generalise from the fix:

- **Publish the scale as a custom property from wherever it is computed** —
  `stage.style.setProperty('--k', scale)` — and then author the widths in CSS as
  `calc(1 / var(--k, 1))`. Do not divide in JS: the widths then have to be re-written every time the
  scale changes, in the right order relative to whatever else recomputes, whereas CSS re-evaluates
  itself. That file had a face whose stroke was pre-divided in JS by its own inner scale and so
  needed dividing by *both*; as CSS it is one expression, `calc(1 / (var(--s, 1) * var(--k, 1)))`.
- **Chrome reports the result wrapped: `getComputedStyle(el).strokeWidth === "calc(1.14274px)"`.**
  A bare `parseFloat` returns `NaN`, which reads as a zero-width stroke and looks like the fix
  failing. Strip the wrapper before parsing — this cost me a wrong conclusion mid-verification.

## Structure

```html
<body>
  <div class="vx-frame">                 <!-- fixed, fills the frame -->
    <div class="vx-panel">               <!-- opaque bg -->
      <div class="vx-field"></div>       <!-- dot lattice -->
      <interact-element data-interact-key="…">
        <div class="vx-stage …">…</div>  <!-- the object, dead-centre -->
      </interact-element>
      <span class="vx-tag …">…</span>    <!-- chrome LAST, so it paints over -->
    </div>
  </div>
</body>
```

`vx-frame` / `vx-panel` are optional for simple examples — `.vx-field` is `fixed`
and needs no positioned ancestor — but keep the order: field, object, chrome.

## Fonts

**Geist, and nothing else. "We do not use Inter in the visual examples" — the designer,
6 Aug 2026.** The stylesheet sets Geist 400/700 for chrome type; an example that
needs a weight outside that loads the whole axis and scopes it to its own
elements:

```html
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap" rel="stylesheet" />
```

Geist covers 100–900, so there is no case for a second face. `hover-layers` draws
its hairline numerals at weight 200 this way, and it matched the Figma render
*better* than the Inter 150 it replaced (gold agreement 97.98% → 98.13%).

**Size type off a measured CAP HEIGHT, not off the Figma text box.** The box is a
line box, and two faces lead differently, so transcribing it changes the glyph
size. Measure the numeral's ink height in the render and divide by the face's cap
ratio — Geist's is 0.70, so the design's 46 gives 65.7. That reproduced 46
exactly; the box (68.59) would not have.

⚠ **`viewprogress-reading-bar.html` still loads Inter** for its 150-weight circle
numerals, from before this rule. It needs converting to Geist and re-checking
against its frames; not done, and not a licence to add more Inter meanwhile.

## Commenting

These files carry their reasoning. Match that: say what a number is in Figma
terms, and why a choice was made where a reader would otherwise wonder — the
`cover`-not-`contain` workaround, why chrome and object use different units, why a
stroke is non-scaling. Prefer one clear paragraph over scattered fragments, and
delete a comment the moment the code stops matching it.
