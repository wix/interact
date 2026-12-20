# The example brief

The designer's brief for what every example in the docs must show, transcribed from **Figma
`Interact-LP` → Frame 637** (`node-id=1932-3`, file key `RKeBmnQW7lxrsiXb4Zsdk7`).

It lives here because it is a **work queue**, not a design. Read it before proposing or
building any example — it is the source of truth for *what a given example must
demonstrate*. The 493×493 frames elsewhere in that file are the source of truth for what an
example *looks like*; the two are separate inputs.

Each entry below is the brief's own wording, followed by ▸ notes: the chapter it lands in,
current status, and anything about it that needs resolving before it can be built. **The
brief was written 29–30 July 2026** (per the timestamps on its pasted screenshots), so items
addressed since then are marked.

Keep the status column current. If the brief changes in Figma, re-read frame 637 and
reconcile rather than editing from memory.

## Frames come separately — do not go looking

**Frames arrive per item, and later than the brief.** The designer points at them as they are designed, so an
item being briefed does **not** mean it is ready to build: it needs a brief *and* a frame. As of
4 Aug 2026 none of the unbuilt items below had one; several have since landed, each noted in its own
entry with its node id.

Do not search `Interact-LP` for a frame on spec, and do not start designing an example in
code because a frame is missing — that is the step-4 rule in SKILL.md and it holds by
default. If an item is wanted before its frame exists, that is a decision to raise, not one
to make.

**And check the folder before assuming an item is unbuilt.** The designer sometimes delivers a finished file
straight into `visual-examples/` rather than a frame to build from — `first-interaction-welcome-orbit`
and `index-mobile` both arrived that way on 17 Aug 2026. When that happens the job is not to build it
but to **refit it onto the shared design system**: both arrived self-contained, on
`container-type: inline-size` + `cqw`, with their own shell, dot field and tag rules instead of
`visual-example.css`, `--vx-u0` / `--vx-u` and `.vx-*`. Run
[assets/vx-verify.mjs](../assets/vx-verify.mjs) first — a delivered file fails `object present
(.vx-stage)` and `--vx-u0` immediately, and those two failures are the whole diagnosis. The
conversion is arithmetically free: `cqw` and a `--vx-u` multiplier are both 1/100th of a 493 tile, so
every measured number carries over untouched and only the mechanism changes. **The design language is
the thing to check, not the drawing** — the drawing is hers and is already right.

---

## Getting started

**"configuration: simple animation of a few object each one got a name, that i can see in
the code to reference."**
▸ [config-object.html](../../../../chapters/config-object.html) · **not started**
The point is the *naming*, not the motion: several objects, each labelled, so the reader can
match a name in the visual to a `key` in the code beside it. Keep the animation deliberately
plain — the code panel is the subject. This is the cheapest place to establish a shared
labelling convention that the iframe↔code-block examples can then reuse.

**"set up an interaction: use hovering staggered cards - maybe simplify"**
▸ [first-interaction.md](../../../../content/getting-started/first-interaction.md) · **built** ·
`first-interaction-welcome-orbit.html` · **chapter header, sticky for the whole chapter**

**The design superseded this brief line, and by more than "maybe simplify".** The staggered cards
are gone: Figma section **"MY FIRST INERACTION" (2165:276)** answers the same slot with one circle
(labelled *Hover* in the frames, *Click* in the built tile — see below) that opens from 151 to 311
about a fixed centre, uncovering a ring of text reading
WELCOME TO INTERACT that has been turning behind it since load. Two frames, 2179:14598 (closed) and
2179:21734 (open). So there is no stagger and no sequence — one trigger, one effect, one target.

That is a better fit for the chapter than the brief was: a first interaction wants the smallest
complete config, and a stagger needs the `sequences` registry the chapter explicitly defers. The
reveal is done by geometry rather than by a second effect — the ring is a fixed-size child and the
disc is `overflow: clip`, so growing the disc uncovers it. Nothing animates the text.

**The chapter's code was rewritten to match** (the designer, 17 Aug 2026: *"all the code examples should be
updated accordingly"*) — all three entry-point variants build this circle, keyed `welcome-orbit`
with `.orbit-disc` as the target.

**It is a `click`, not the `hover` the frames label it** (the designer, 18 Aug 2026: *"i want to turn the
example from hover triggered to click triggered so it would work with mobile as well"*). Hover cost
the tile a whole device class: with no hover-out to unwind the aperture, it had to carry a
`(hover: hover)` condition, so a reader on a phone got a circle that said *Hover* and did nothing.
`click` + `alternate` makes the second activation the close, so the condition is **deleted** rather
than relaxed and the tile behaves the same on every input. The word in the middle became *Click* with
it — the one thing in the file not taken from the frame, since it is an instruction rather than a
caption. The chapter was moved with the example, per the 17 Aug rule above: `trigger: 'click'` in all
three variants, and the hover-hit-area Warning kept but reframed as one of the two reasons the page
uses click.

Three things that took measuring, all worth knowing before touching this file again:

- **The direction has to be read, not assumed.** Hover knew it from the event; a toggle has one event
  for both. The rate handler reads the sign off the animation and sets only the *magnitude*, so it can
  never fight the library.
- **After one `requestAnimationFrame`, though.** `reverse()` awaits the group's `ready` and then sets
  a *pending* rate the browser applies at the next frame, so for one frame `playbackRate` still reads
  as the previous direction. Setting the rate inside the handler overwrites the direction the library
  just asked for: the aperture opens and then silently refuses to close. Measured that way round
  first.
- **The tab stop is the author's.** `allowA11yTriggers` (default true) maps `click` to `activate` and
  binds `['click', 'keydown']`, but 2.8.8 only assigns `tabIndex` for `interest`'s focusin — so a
  click source that is not natively focusable listens for key events it can never receive. The tile
  carries `role="button" tabindex="0"` and publishes `aria-pressed` itself.

Verified in Chrome with real time (**not** `--virtual-time-budget`, which detaches the animation
clock and reports every move as instant): open 1,192 ms, close 537 ms at `rate=-2.5`, Enter opens,
Space closes, `aria-pressed` follows. The page states, in a Note, the two things the live example adds
beyond the chapter's config: the button semantics and the faster close.

While in there: a stray comment terminator mid-`<style>` had been silently deleting the whole
`.fo-hit` rule, so the source had no `border-radius: 50%` and its square corners were live. Fixed,
and the source now also carries `cursor: pointer`, `-webkit-tap-highlight-color: transparent` and
`touch-action: manipulation`.

The designer delivered the file already built; it was refitted onto the shared design system — it had
arrived using `container-type: inline-size` + `cqw` and its own shell, field and tag rules. K = 1.35.
The legacy `examples/first-interaction-hover-scale.html` is now unreachable: `chapters/` redirects to
`chapters-v2/`, so nothing a reader can open still points at it.

**"final result: example with the full code shown. doesnt need to be too compicated."**
▸ [final-result.html](../../../../chapters/final-result.html) · **not started**
Deliberately modest. Its job is completeness of *code*, so the visual should not introduce
anything not already taught.

## Triggers

**"VIEWENTER: new example - SHOW THESE - show one element with all trigger enter types."**
(pinned to a screenshot of the chapter's `triggerType` table)
▸ [viewenter.html](../../../../chapters/viewenter.html) · **section 1 of 4 built** ·
`viewenter-triangles.html`

The structural blocker is resolved, and the design resolved it: **one scrolling canvas with
four sections**, one per `triggerType`, each firing as the reader scrolls it into view. Not
tabs like the click example — `viewEnter` cannot be switched in place, because the trigger *is*
"came into view". The four labels top-right are **scroll-to buttons**, and the lit one reflects
which section the reader is in.

The invariant is satisfied by keying the **section** as the source and reaching the triangles
with `selector` — never the same element for both. That is what makes `repeat`/`alternate`/
`state` safe here, and it is verified: `once` stays spent across two returns, `repeat` restarts
mid-flight on re-entry.

Built from Figma **frame 657** (node `1973-39332`), which stacks Frame 619 (before) and Frame
616 (after). Its four shapes are `regular-polygon` nodes whose reported bounding boxes are
square and therefore cannot describe a rotated triangle, so the vertices were measured off the
render: all four are equilateral and **all share one rotation**, every apex at −15.72° from its
own centroid. One triangle at four sizes, not four shapes. 99.29% gold agreement with the
render over the triangle region.

**Sections 2–4 reuse section 1's composition** pending frames 658 / 659 / 660 (nodes
`1973-39333`, `1973-39334`, `1973-39336`). They already carry their own `triggerType`, which is
the behaviour difference the chapter teaches, so all four are demonstrable now.

Two things to confirm with the designer: the small triangle is side 84.5 in the *before* frame and 79.8
in the *after* one — treated as imprecision and pinned to the after value; and section 1 fires
on load, since it is in view at scroll 0, so the reader may need Replay to catch it.

**"view enter: real world example not needed."**
▸ **cut.** Do not build; remove if present.

**"new example - header - view enter with multiple elements trigerred by it, add delayes and
longer timlines for animation"**
▸ [viewenter.html](../../../../chapters/viewenter.html) · **not started**
One trigger, several targets, staggered — a `sequence`, per invariant 10. "Longer timelines"
is an explicit licence to exceed the `BEAT * 2` gesture budget here; the subject is the
stagger, which needs room to be seen.

**"EXAMPLE 3 - COUNTER"**
▸ [viewenter.html](../../../../chapters/viewenter.html) · **not started**
A number counting up on entry. Needs a `customEffect` — the count is not a CSS property.

**"click and hover: new example1 - like view enter"**
▸ [click-hover.html](../../../../chapters/click-hover.html) · **partially done**
`click-hexagon.html` covers the four click `triggerType`s and is embedded as the sticky hero
of the Click section. "Like view enter" reads as *also* wanting the multiple-targets-from-one-
trigger treatment — confirm whether the hexagon satisfies this or a second example is wanted.

The **hover** half now has `hover-modes.html`: one file, hash-routed modes, **all four trigger
types built** — `alternate` (the sheet fan), `repeat` (the corner fold), `once` (the ream dealt away
to a sheet reading FIN, from Figma "FIN EXAMPLE" `1967:64355`, frames 529 → 592 → 586 → 587) and
`state` (the same ream blooming into an expanding ring and back, from "Frame 655" `1967:64356`,
frames 594 → 602, a nine-frame palindrome = one cycle of the loop).

**The smiley in the state design's middle frames is deliberately not built** (the designer, 6 Aug: "if
it'll work well we'll add it"). The hole is there for it — the centre 60 × 60 of the frame measures
0% gold at every bloom pose.

Two things `once` and `state` share and the blended modes do not: a square 493 tile (neither has a
wide design) and **no clip on that tile**, because both are meant to leave the frame — see "a
letterboxed tile is a SCALE" in [design.md](design.md).

**It is not embedded in the chapter yet** — that is the next job for this entry, and the Hover
section has no code block pointing at it either.

Three calls across the two new modes were made from majority evidence and are the designer's to overrule:
frame 529 draws its ream 9.348% wider in x than the other three frames (taken as a group
side-handle drag, so the narrower plate won — and the state mode's frame 594 later confirmed it,
drawing the same ream unstretched); the ream sits 19.0 left / 22.9 down of the once flight's
starting plate (the ream's position won, so the last sheet stays where it lay); and the state
design's **sheet count changes between poses** — 14, 15, 12, 16, 16 — so the build uses 14, the
pile's own count, which costs ±4% of gold coverage against her renders and nothing structural.

Separately, the hover half also has `hover-layers.html` — "a card that responds in layers" (renamed
from "a *product* card…" on 9 Aug 2026: the object is a generic card, not a product one),
**rebuilt 6 Aug 2026 and done**. From Figma **"Frame 676"** (`1998-14355`), four 493 states read as
an equal-step storyboard (635 rest → 663 → 664 → 662). The design encodes one rule and it is the
whole animation: **nothing scales and nothing fades, every part opens from ONE edge, and all of
those edges point the same way** — the card grows up from a bottom that never moves, the two round
layers grow up from a bottom that never moves, layer 1 and the bar grow right from a left that never
moves. So the card unfolds out of its bottom-left corner. Geometry verified to ≤0.03px on every
element at both end states; 99.55% / 98.13% gold agreement with the rest and hover renders.

**The motion was signed off on the third pass, and the two rounds of notes are the useful part of
this entry** (the designer, 6 Aug 2026 — "THAT IS WAY BETTER"):

1. *"The animations in general are too slow… the toggle should finish first… its rotation should
   last the entire path… the card should be the last second thing to finish."* Order of completion
   is therefore the spec, not the storyboard: toggle 305ms → layers 1·2·3 → **card 735** → bar and
   its numeral 840. `slide` and `turn` share one window exactly.
2. *"All the eases seem stiff now. I want it to be bouncier and more alive like the alternate
   animation in the hover modes."* The first two builds used easeOutSine, fitted off the frames,
   on the reasoning that a bounded landing rules a spring out. That reasoning was wrong and the
   correction is now a rule — see "when a move lands in a slot" and "many parts: share the START"
   in [motion.md](motion.md). The build runs one spring family at three amplitudes (SNAP 9.8% on
   the card and the rotation, SPRING 4.3%, NUDGE 2.4% on the bar), sized to eight measured gaps
   that hold a 2.8px floor.

The card carrying the *largest* overshoot is what answered "too slow" — a spring arrives early and
finishes late, so it now crosses full height at 284ms of a 748ms window and settles for the rest.
It also buys the sequencing: springing the container clears the layers' row at t = 0.12 instead of
0.27 and the bar's at 0.32 instead of 0.76, which is what lets everything overlap.

Type is **Geist Thin (100)**, not the set's old Inter borrow — see Fonts in [design.md](design.md) —
at **+30% of the design's size** (cap height 46 → 59.8; the designer, 9 Aug 2026). That size is the example's
only departure from the frames' paint, which is why hover-state gold agreement reads 97.47% rather
than 98.13%; the rest state still matches at 99.55%.

**Settled by trying it, so do not re-litigate:** the numerals went 200 → 300 (Light) and back to 100
(Thin), and the +/× glyph's stroke went 2 → 5.8 and back to 2 (the designer, 10 Aug 2026 — "it was better").
Measured Geist stems at this size: 100 → 2.73px, 200 → 4.27, 300 → 5.81, 400 → 7.34. Thin's 2.73 is
the closest of the four to the 2.00 the frames draw, which is the point — **enlarging type here must
not thicken it.** The glyph likewise stays a hairline on `vx-stroke`, sized off the 1px outlines
rather than off the numerals.

Nothing about the motion moved through any of it — the eight clearances, the completion order and
the card's 284ms arrival are byte-identical across every pass.

It is a **single-mode, standalone** example (left plate HOVER, right plate LAYERS at row 1) — not a
fifth mode of `hover-modes.html`, whose right column is the four `triggerType`s. Four things about
it are the designer's to overrule:

- The numerals 1·2·3·4 are **painted content** (confirmed 6 Aug 2026), and they also set the
  stagger. Frame 663 draws layer 2 further along than layer 1, which would say 2·1·3·4; the numerals
  won, because they are the deliberate statement and layers 3 and 4 agree with both readings.
- Frame 664 draws all four numerals at full strength while its bar is only 59% out. In the build
  each numeral arrives as its own shape settles — four numerals appearing on one frame reads as a
  flash.
- **The disc does not grow.** Figma reports its group as 82 in the rest frame and 116 in the other
  three; the render measures 82 in all four, with the centre at the group's reported `x` rather than
  `x + w/2`. The group carries a transform its box does not describe, so the render won.
- It is **embedded** as the Hover section's worked example in
  [click-hover.html](../../../../chapters/click-hover.html) — a plain `.example-block`, **not** a
  sticky hero (the designer, 9 Aug 2026: "this example does not have a sticky scroll"), so the only chapter
  CSS it needs is `#hoverLayersPreview { aspect-ratio: 1 / 1 }` overriding `.example-media`'s 8:5
  default. The Full screen / Code / Replay panel is injected automatically, because
  `docs-example-controls.js` keys off `visual-examples/` appearing in the iframe `src`.
  Its code block is four tabs — Config / Effects / Markup / CSS, the scrollytelling convention.
  It replaced the legacy `examples/click-hover-product-card.html`, which is now **unreferenced**
  and can be deleted whenever the designer wants.

**"product card example - not needed"** / **"mobile menu not needed"** / **"cart drawer not
needed"**
▸ **cut.** All three are real-world composite demos in the click/hover and patterns
chapters. Do not build; do not restyle.

**"maybe we need an example of something triggering something else? nice to have"**
▸ unassigned · **nice to have**
Chaining. Overlaps `animationEnd` below — decide whether it is that example or a distinct one
about source ≠ target.

**"view progress: example 1 - needs to show several effects happening from same trigger of
scroll, should be way more fun and creative. - right now showing digit change and scroll bar.
no sticky"**
▸ [viewprogress.html](../../../../chapters/viewprogress.html) · **done — verify against the
brief**
Superseded by `viewprogress-reading-bar.html`, built after this note: two `customEffect`s off
one `viewProgress` trigger (the meter/readout and the circle deck), and it is now the sticky
hero of the chapter. Both criticisms are answered — several effects from one trigger, and
more than a digit and a bar. Note the closing "no sticky" is ambiguous in the original: it
reads as *describing a lack* ("there is no sticky") rather than forbidding one, and the
sticky hero was built and approved afterwards, so it is treated as satisfied.

**"scrolly telling - change name to sticky lists and position: example - do a sticky example
which is way more engaging than a simple horizontal scroll."**
▸ [viewprogress.html](../../../../chapters/viewprogress.html) `#scrolly` · **example done;
rename still open**
Two separate jobs. (1) **Rename** the section — the heading is still "Scrolly-telling with
lists and position: sticky"; the brief wants it led by *sticky lists and position*. This also
touches the section's pill nav label and the prose that names it. **Not done.** (2) The sticky
example: `viewprogress-scrollytelling.html`, built from the ten designed keyframes in Figma
frame `scrollytelling` (1932-4), riding the section's left rail as a `.sticky-section` demo.

The frames turned out to encode a **spiral**, which is worth knowing before touching it: nine
147px circles, circle 0 fixed at (178,150) as the origin, and every other circle's radius
growing while its angle advances at roughly 20° × its index per keyframe. Frame 596's straight
row is the keyframe where every orbit lands on the horizontal axis at once. So the circles are
interpolated in **polar** coordinates about circle 0 — straight-line tweening would cut chords
across the designed arcs. Verified at 0.00px error against all ten frames, and 99.1–99.8%
gold-pixel agreement with the Figma renders on eight of them.

The other two, frames 594 and 596, sit at 81–83% for one reason: the file paints circle **7**
gold there where the other eight frames paint circle **8**. The build uses circle 8
throughout, so in the row the highlight is on the right rather than the left. Treated as a
slip in the Figma rather than intent — there is no pattern to it, and Figma child order was
independently confirmed as the circles' identity. **Flip `.disc--lead` to the eighth child if
the designer prefers her version.**

The horizontal-scroll gallery it replaced has been **removed** — its demo, its walkthrough
prose and its code block — and the section's code block now documents the new example across
four tabs (Config / Effect / Markup / CSS). The code block is the **last child of `.flow`**, so
the sticky section's bottom edge is the code block's bottom and the square releases exactly as
the code ends. That is the same arrangement as the chapter's hero; it is the only way to make a
sticky demo end at a code block rather than at its start.

**"pointer move: example 1 - named effect, not sure if needed, maybe showing a different
one."**
▸ [pointermove.html](../../../../chapters/pointermove.html) · **built** ·
`pointermove-named-ellipse-stack-no-custom-effect.html`

The brief's doubt is resolved by the design existing: Figma node **1826:33297**, the NAMED EFFECT
row of the POINTER MOVE section, four frames (`2038:14542` / `18443` / `22077` / `25711`, numbered
1·2·4·5 — there is no "named 3"). Three concentric tilted ellipses that drift apart as the pointer
leaves the middle; **one Mouse preset per layer and no animation code in the file at all**, which is
the point of the `-no-custom-effect` name. `SkewMouse` inverted on the hatch, `AiryMouse` on the
ring, `BlobMouse` on the solid — the last chosen over `ScaleMouse` because the frames squash the
ellipse unevenly, and `AiryMouse` over `SpinMouse` because SpinMouse's rest pose is a quarter turn,
not frame 1.

Two structural ideas in it worth reusing. Each layer is an **anchor** (zero-size, the effect's
target, so scale and skew pivot on the stack's centre and there is no box to keep in agreement)
wrapping a **shape** (the tilted ellipse, which no effect touches) — that is what keeps the −49°
rest tilt in plain CSS, since every Mouse preset overwrites the whole `transform` inline. And
`transitionDuration` differing per layer (200 / 320 / 420) *is* the parallax.

**Built off-system and converted onto the shared stylesheet on 11 Aug 2026** ("make the design
coherent with all the examples"). It had its own `--ne-bg/gold/dot`, a hand-rolled dot lattice on
its own pitch, hand-rolled labels, `--ne-u: 100cqw/493` instead of the two units, `overflow: hidden`
on its panel, and `max(1px, 1u)` hairlines. All replaced; `K = 1`, forced rather than chosen,
because the layers travel nearly to the board's corners. Three visible consequences, all intended:
the plates moved to `--vx-edge` / `.vx-row-1` from the frames' own 30.5 / 33.07; the lattice is now
`.vx-field`, fixed to the frame, so a wide frame fills with dots instead of showing bare panel; and
the dot is `--vx-dot` rather than the opaque `#887449` the file had computed by hand. The preset
transforms are **byte-identical before and after** at both the centre and the corner, which is what
says the conversion was cosmetic.

**Embedded as the chapter's HEADER on 11 Aug 2026**, replacing the legacy
`examples/pointermove-tilt-card.html` under "Example: named effect". Header here means the set's one
header component — the wide banner that morphs into the rail square and then pins; see *"HEADER
MEANS ONE SPECIFIC THING"* in [chapter.md](chapter.md), which exists because I built a plain sticky
rail demo twice before the designer spelled it out. Measured on the built page: 1275×453 at scroll 0, square
by the end of the 724px runway, pinned at viewport top 117 for ~3,000px, then **released
top-aligned to the named effect example's `.codeblock`** (the designer: "make the sticky stop when reaching
code block of the named effect example").

The chapter needed four things it did not have: Geist in the font link (for the injected control
labels), the CodeMirror stylesheets (the Code modal), `docs-example-controls.js`, and its assets
bumped `?v=19` → `?v=21`. Its code block is three tabs — Config / Markup / CSS — because the
example owns no animation code, so an Effects tab would have nothing in it.

**Scaled up on wide frames, 11 Aug 2026** (the designer: the design was "too small… in the wide version the
shapes should be bigger", with the 493 size as the FLOOR). `K` could not do it — the board is a
100-unit square and *is* the pointer's coordinate space, so any K above 1 makes it taller than the
frame and puts the reader's reachable extremes off screen. Instead a `--ne-k` factor scales **one
zero-size wrapper at the stack's centre**, which is what makes the travel grow with the shapes: the
presets translate *inside* that box, so a 130-design-px move renders as 130 × k. Scaling the shapes
alone would have left them bigger but no further apart — more crowded, not better composed.

Stepped by `min-aspect-ratio` (1 → 1.15 → 1.30 → 1.45) because `scale` needs a *number* and no
calc() can divide one length by another. The 1.45 ceiling was swept, not guessed: the only binding
edge is the chrome plates' underside, and the worst-corner clearance runs +30px at k=1.28, +16 at
1.40, +3 at 1.50 and **−8 at 1.60**.

That change forced the ring from a bordered div to an **SVG ellipse** — see the new
*"If a CSS `transform` scales an ancestor"* note in [design.md](design.md), which is the reusable
part: `border-width` has a 1px floor Chrome will not go below, and `non-scaling-stroke` does not
neutralise an ancestor CSS transform. Square-frame paint is unchanged (99.53% agreement with the
pre-change render), and the harness still passes at all four shapes.

Still open: the frames give it no "move the pointer" instruction plate, so the tile itself carries
no prompt — the chapter's `.demo-cap` says it instead. Worth raising, since every other example's
second plate either names a mode or tells you what to do.

**"new example - showing a new example that provides an insight of how pointer move works.
should show one element that has two property changes - x axis mouse movement change color
for eg, y axis mouse movement change scale for eg. maybe show numbers that represent location
on screen."**
▸ [pointermove.html](../../../../chapters/pointermove.html) · **not started**
The most fully specified item in the brief. One object, **two axes → two different
properties**, so the mapping is inferable by moving the cursor. The numeric readout is
"maybe" — but it is the same device as the reading bar's percentage, and it is what makes the
mapping provable rather than guessable. `params.axis` and `params.hitArea` matter here.
Watch invariant 6: if the effect scales the object, the hit area shifts — keep the trigger on
a stable parent and target a child.

**"example 2 - show better custom effect, could be anything."**
▸ [pointermove.html](../../../../chapters/pointermove.html) · **not started**
Open brief. `customEffect` on `pointerMove` receives progress per axis.

**"animation end: example - show animation 'timeline' showing one animation ending and
another begins a few times."**
▸ [animationend.html](../../../../chapters/animationend.html) · **not started**
"A few times" means a **chain of at least three** links, so the reader sees the handoff
recur rather than reading it as one composite animation. `params.effectId` names the
preceding effect. A literal timeline drawn as part of the object would make the joins
explicit — worth proposing.

## Effects

**"EFFECTS: ONE EXAMPLE FOR EACH"** (pinned to a screenshot of the chapter's table: Time
Effect / Scrub Effect / State Effect, with their "driven by" and "used with triggers"
columns)
▸ [what-are-effects.html](../../../../chapters/what-are-effects.html) · **not started**
"Each" = the **three effect kinds** in that table, not the preset catalogue. Three small
examples, or one object shown three ways. The latter is stronger: same object, three
drives — fixed duration, scroll progress, state toggle — which is exactly the distinction
the table is making.

**"NAMED EFFECTS: GALLERY EXAMPLE ONE: MAKE THE IFRAME AND CODE BLOCK TALK TO EACH OTHER-
SWITCH EFFECT AND SEE IT IN THE CODE."**
▸ [named-effects.md](../../../../content/guides/named-effects.md) ·
**built: `visual-examples/named-effects-ui.html`, the chapter's static banner header (variation B)**
· the code-block half is **still not started** · ⚠ **that half contradicts a current rule**

The GALLERY is done and it is the largest example in the set: the four preset families down the
right, the catalogue of whichever is selected running through a scrubbable bar, and a live
composition in the stage for every one of the 62 names. Off the 493 grid on purpose — its Figma
frame is 1457 × 547, so it defines its own `--ne-p` and does not link `visual-example.css`. The
harness's `--vx-u0` checks therefore fail by design; run it with `--object .ne-frame`.

Two expected failures, so neither reads as a regression later. `--vx-u0 = min(1vw, 1vh)` at all four
shapes: this file has no such property. And **`object dead-centre` at 500×800 only**, by −20.7px:
that shape is inside the mobile arrangement, where the frame is deliberately top-aligned so the
surplus height lands under it for the control bar. The number is exactly half the surplus
(500/493 → a 758.6-tall frame in an 800 box), which is how you tell the offset from drift. Every
other shape is centred to 0.01px, and the fit and console lines pass everywhere.

**What is NOT built is "see it in the code".** That still needs the iframe to post **outward** so
the chapter can swap or highlight the code block, which the skill still forbids — examples only
*listen*, for `{ type: 'replay' }`. Needs the two-way contract defined first, not an ad-hoc
`postMessage`; see *The iframe ↔ chapter contract* in [chapter.md](chapter.md), which already
sketches the shape to use.

Two decisions inside it worth carrying to the next multi-family example:

- **The Mouse family rests on touch, and it is a DECISION rather than a capability.** Same plate and
  the same words as the three pointerMove examples — the designer, 23 Aug 2026: *"the mouse category on
  mobile should not be operational and should recieve the centered message like the rest of the
  pointermove examples."* The gate is per-FAMILY, not per-file, so both halves read one class on
  `<html>` (`ne-rest-mouse`) rather than each testing its own predicate. And a rested family drops
  its `<interact-element>` along with its interaction: the component looks its key up on insert, so
  a wrapper with nothing created logs on every switch.
- **Its banner is 3/5 on mobile, not the shared 3/4** (`.ch-banner--tall`). It is the only example
  whose own navigation sits at the BOTTOM of its frame, where the injected control bar is. Past the
  design's own 0.659 the frame goes width-bound, so a taller box makes the drawing BIGGER and opens
  a clear band underneath. Shrinking the frame instead was tried and is worse in two ways — see the
  note in the example's arrangement media query.

- **AN OFF-GRID EXAMPLE STILL OWES THE SET ITS CHROME, and this one did not pay it for a while.**
  The designer, 23 Aug 2026: *"on the desktop version, the typography of the labels and the named effect
  label seem weird in location and size compared to the other examples."* They were 14px against the
  set's 18.9 in the identical banner, on a 24.5 plate against 29.1, and their edge insets swung up to
  82px as the window resized. One cause: the chrome rode `--ne-p`, the DRAWING's unit, which scales a
  1457-wide composition and takes the width term in a wide box.

  So `min(1vw, 1vh)` and the set's chrome numbers (18.16 type, 28 plate, 8 pad, 3 radius, 25.35 edge,
  rows 28/66/104/141) are now written into the file, and the plates are `position: fixed` so they
  measure from the IFRAME's edges rather than the drawing's letterboxed frame — which is what
  `.vx-tag--left` and `.vx-row-1` have always done. **The generalisable rule: being off the 493 grid
  buys an example its own coordinates for the DRAWING, and nothing else. Chrome is a house style
  shared by fourteen, it is what a reader compares between two examples, and its unit is the frame's
  short side in every one of them.** Where that contradicts the file's own Figma frame — this one
  specifies 16px labels — the house style wins and the deviation gets written down.

- **A bleeding dot field wants square corners.** `.tg-preview`'s radius falls on empty margin in the
  thirteen examples that inset their drawing; this one runs its field edge to edge, so the curve cut
  through the lattice. `.ch-banner--square` in docs-chapter.css, a modifier and not a change to the
  shared rule. Generalisable: **the radius belongs to the CARD, so an example that has no margin of
  its own has to opt out of it.**

- **CENTRE A COMPOSITION FROM ITS LAYER BOXES, NOT FROM A SCREENSHOT.** The designer, 23 Aug 2026: "some of
  the shapes, especially in mobile, are not alined to the center of the canvas." Two of the four were
  off, and both were the design's own asymmetry rather than the blend's: the arrow's three anchors put
  its union 40.42 stage px left of the stage's middle (183 of margin on the left against 264 on the
  right) and the X's 11.74 left and 11.77 low. Corrected with `--en-cx/--en-cy` and `--on-cx/--on-cy`
  BESIDE the design's tables, never folded into them, so the Figma numbers stay checkable and the
  deviation is one line.

  **The measurement method is the transferable part.** An ink bbox off a screenshot is sampled at
  whatever phase the animation happens to be in — Ongoing loops, Scroll scrubs — and it lied twice in
  a row here, first reporting the X's as centred and then as 11px high after a correction that was in
  fact right. Layout boxes (`offsetLeft`/`offsetTop` accumulated to the stage) are the rest pose and
  no transform touches them. Use pixels only for a composition that is provably still.

  Scroll is left alone deliberately: its cascade rests 17.9 left and 29.5 low, but a scrub's rest pose
  is a starting point rather than a pose, and every legacy preset's travel is fitted against those
  positions on the running page.

- **A parallax is a DIFFERENCE, so everything that separates its layers works against it.** See the
  note at `SC3_OPEN`. Three faults compounded: the widest opening in the table clipped two of the
  three on a phone, the travel started the whole column above the frame (0% of the ink visible at the
  one frame every reader is guaranteed to see), and a `SC3_SEQ` queue put the third layer's range
  entirely past the end of the reader's scroll so it stalled and jumped. The fix is proximity plus one
  shared range plus a real rate ratio — 1 : 1.21 : 1.74 — not more staging.

- **The arrangement switch is a question about the BOX'S SHAPE, not its width.** It was
  `max-width: 768px` and is now `max-aspect-ratio: 1/1`. Width is only a proxy for shape and it
  failed over a real band: the docs go one column at 1280 and the article is 720 wide from there
  down, so every window from ~820 to 1279 gave a 720x456 LANDSCAPE banner that 768 read as "phone"
  and handed the portrait design — a 301x456 strip in a 720 box, navigation docked into the control
  bar. A landscape phone was worse. Worth copying to any other example that has two designs: compare
  the box to the designs, not to a device.

**"KEYFRAME EFFECT: EXAMPLE- BASICALY GO WILD!! it could be anything."**
▸ [keyframe-effects.html](../../../../chapters/keyframe-effects.html) · **not started**
Explicit licence to be expressive. Still inside the design system — the palette, the dot
field, the plates and the movement vocabulary in [motion.md](motion.md) all still hold. "Go
wild" is about the choreography, not the visual language.

**"TRANSITION EFFECTS: BASICALY TOGGLE - STATE 1 STATE 2. IS AND ISNT."**
▸ [transition-effects.html](../../../../chapters/transition-effects.html) · **not started**
`stateAction`, not `triggerType` — never both on one effect. "Is and isn't" wants the two
states equally weighted, neither reading as the default, so the reader sees a toggle rather
than an action and an undo.

**"CUSTOM EFFECTS: THINGS YOU CANT DO WITH REGULAR CSS PROPERTIES. JAVASCRIPT, SHADERS,
STORKE FILL ON TIME..."**
▸ [custom-effects.html](../../../../chapters/custom-effects.html) · **not started**
The selection criterion is the whole point: it must be something CSS genuinely cannot do.
"Stroke fill on time" — animating an SVG path's fill along its length — is a good candidate
and stays inside the set's geometric vocabulary. Shaders would be the first thing in the set
that is not geometric line work; raise before pursuing.

## Interactions

**"WHAT IS INTERACTION: EXAMPLE - CHOOSE ONE TYPE OF INTERACTION SHOW IT IN A COOL WAY
(COULD BE MORE THAN ONE TARGET)."**
▸ [what-is-an-interaction.html](../../../../chapters/what-is-an-interaction.html) · **not
started**
Free choice of trigger. Its job is to make the *shape* of an interaction legible —
source + trigger + effects — so it should probably not reuse a trigger that already has a
strong example.

**"SOURCE AND TARGETING: ALL THE WAYS TO SHOW HOW AN ELEMENT CAN BE REACHED. NOT FOR NOW."**
▸ [source-target.html](../../../../chapters/source-target.html) · **deferred by the brief.**
Do not build until asked.

**"EFFECT ARRAYS: EXAMPLE 1 - ONE TRIGGER MANY TARGETS"**
▸ [effects-array.html](../../../../chapters/effects-array.html) · **not started**
One keyed source, several effects with different `selector`s. Distinct from the viewEnter
header item, which staggers *one* effect across many targets — here the targets get
*different* effects. Worth making that contrast visible.

**"MULTI INTERACTION COMP: EXAMPLE 2 - MULTIPLE EFFECTS FROM DIFFERENT TRIGGERS ON ONE
TARGET"**
▸ [multi-interaction.html](../../../../chapters/multi-interaction.html) · **not started**
The mirror of the above: several interactions, different triggers, converging on one keyed
element. The interesting and hard part is what happens when two fire at once — that is the
"cascading logic" the chapter is named for.

## Lists

**"LISTS: EXAMPLE 1 - WORKS BETTER WITH VIEWPROGRESS - CHANGE LAYOUT TO SHOW IT."**
▸ [what-is-a-list.html](../../../../chapters/what-is-a-list.html) · **not started**
Rebuild the existing list example on `viewProgress` instead of its current trigger, and
change the layout so the scroll drive is legible.

**"EXAMPLE 2 - ADDING AN ELEMENT SHOWS IT GETS SAME ANIMATION FROM THE LIST."**
▸ [using-lists.html](../../../../chapters/using-lists.html) · **not started**
The payoff of lists: a *new* item, added after setup, inherits the interaction. Needs a real
"add" affordance in the example — a button, or an item appended on a timer — and the added
item must visibly run the same animation. This is the one item in the brief whose subject is
DOM mutation, so it will need care with `listContainer` / `listItemSelector`.

## Not in the brief

**`combo what is trigger.html` — the five-trigger board** · **built and embedded**
▸ [what-is-a-trigger.html](../../../../chapters/what-is-a-trigger.html)

No brief entry; it came from the designer as a finished file authored on another machine, off Figma
frame **2088:126251 ("what is trigger combo"), 1837 × 995**. All five triggers on one panel —
pointerMove line across the top, click hexagon left, viewEnter creature through the centre
band, hover card deck lower right, viewProgress spiral lower left — each block kept verbatim
from its own source file, with its own class prefix (`pm-` `ch-` `cr-` `cf-` `sc-`) so it still
diffs against where it came from.

**It is the chapter's header and it does NOT morph** (the designer, 13 Aug: *"remember this example is
a wide header with no shrinking and sticky animations"*) — the one exception in the set, because
it has no square form to dock into. Full write-up in [chapter.md](chapter.md), *The one chapter
that does not morph*. It replaced the legacy `examples/triggers-shapes.html` and the bespoke
`tg-headbar` + modal + CodeMirror tags that page carried for it; `docs-example-controls.js`
injects Full screen · Code · Replay instead, all three verified working from the chapter.
`examples/triggers-shapes.html` is still on disk and still referenced by the
`chapter_Layout_Test/` prototypes, so it was not deleted.

**LINE 66 is not drawn; the rail is.** The designer, 13 Aug: *"POINTER MOVE has a rail the smiley sits on
and it has a line inside the rail. lets remove the rail."* — and, after I got it backwards,
*"the rail you moved was the wrong rail, i asked to [remove] the line inside the rectangle and
not the rectangle."* So Rectangle 479 (1302 × 29, #111 fill, gold hairline outline) **stays**, and
the 30%-gold hairline down its middle is gone. The bead rides an empty rail.

⚠ **"Rail" meant the LINE, not the rectangle** — she is naming the thing the smiley *rides*. The
file's own class names are the opposite way round (`.pm-rail` is the rectangle, `.pm-track` was the
line), which is what made the misreading easy. **Read the word against what the element does, not
against the class it happens to have**, and if a request touches one of two nested shapes, say
which one you are about to remove before doing it.

The travel did **not** change: it is described off "the line's visible span", 287..1555, inset 25
from the rail's own 262..1564 — that is the track the design runs the bead along whether or not a
hairline is painted on it, so only the wording moved. `--pm-line` is kept as the one record of what
that row was painted, and `.pm-label` keeps its no-background (it sits inside an opaque rail, so a
fill would hide nothing).

**The only 1837 × 995 design in the set, and the only one with no type plates.** Two rules had
to be generalised rather than applied — see *A design frame that is not the 493 square* and
*Type that is printed on the object* in [design.md](design.md), and note the harness now skips
the plate checks when an example has no `.vx-tag` rather than failing them.

Brought onto the shared system 13 Aug at the designer's direction ("make the design same as the others
in dot grid and stroke weight, responsive behavior"). Four changes, all verified numerically and
the composition itself untouched — every object still lands on its Figma coordinate to two
decimals at every frame shape (rail 262/154, hex 242.84/238.98, deck 862.95/571.47, tile
1174.42/236.72, swoosh 1595.83/660.36):

- **The frame fills the viewport and the board centres in it.** It used to BE the frame,
  ratio-locked and letterboxing against bare panel. Same scale — `1837 · min(100vw/1837,
  100vh/995)` is identically the old `min(100vw, 100vh · 1837/995)` — different surroundings.
- **`.vx-field` replaces a hand-rolled lattice** that was boxed to Figma's Group 519 (209 / 114,
  1419.21 × 766.29) at an *absolute* 8.7925 × 7.564 px pitch. It held its pixel pitch while the
  drawing scaled, so at a 511-tall frame the board is at 0.514 and the dot count halved. **The
  design's box survives as the creature's travel band**, which is the only thing that ever read
  off it, and it is load-bearing for the run's timing.
  ⚠ **Worth showing the designer:** the family pitch (1.72u0) is *half* the density this frame draws —
  0.8836u0 at 995 tall. The board matches its siblings now and no longer matches its own render.
- **Every stroke is one device px.** Four CSS borders were `max(1px, 1·--u)`, which reads like a
  floor and is really a ceiling-remover: at u > 1 it thickened with the drawing. The knob's ring
  and face were scaling SVG strokes with no `vector-effect` at all. Only one measured weight
  changed — the knob's ring, 1.2 → 1, because it crosses the rail's own outline and read heavier
  than it. The face keeps 1.2: the smile is a drawn feature, not the frame of anything.
- **All five trigger names at 19 units**, VIEW ENTER's size, "as our default size for all
  triggers". The frame set four different sizes (15 / 20.1 / 21.1 / 24.2), each fitted to the
  object it rides. **The 14px floor had to go with it** — the creature's label cannot take a
  floor (SVG viewBox) and SCROLL's must not (it is printed across a shrinking circle and would
  burst it below ~777), so a floor meant two sizes again below ~1353 wide: measured 14px against
  8.65px on a 1275 × 453 header. Cost, stated not hidden: below ~730 the type is under 8px.

**THE COMPOSITION IS STRETCHED TO FILL THE HEADER'S WIDTH** (the designer, 13 Aug: *"it doesnt fit the
composition very well. lets make the composition fit the width of the header better"* — she chose
*spread AND enlarge*, capped). The board is now the design's **content box** (Figma's Group 519,
1419.21 × 766.29 at 209 / 114) rather than its artboard, sizes ride `--u` and every x rides a
second unit `--ux`. At the header `--u` is **+22%** and the layout spreads by **sx = 1.584**, so the
ink went from ~51% of the frame's width to filling it. The full model, the derived constants and
the traps are in [design.md](design.md), *When the frame is much wider than the design*.

**Verified, and these are the checks worth re-running after any change here:**

- **`sx` = 1 exactly at 493 × 493, 500 × 800 and 1837 × 995** — `u` unchanged to five decimals and
  every landmark on its Figma number. The `max(u_design, …)` floor is what buys this; my first
  formulation enlarged those three by 23%.
- **Every landmark inverse-maps to Figma at all five shapes** (rail 262/154 w 1302, hexagon
  242.848/238.998, deck 862.956/571.470, tile 1174.4325/236.7215, knob centre 1059.5/168).
- **The bead's travel endpoints**, which the rest pose *cannot* catch — `REST_T` is solved from the
  same pair, so it lands on 1059.5 even when both ends are wrong. Drive `--pm-t` to 0 and 1: the
  bead must meet the chip's right edge (gap 0.01px) and reach design x 1555. `fitKnob` returns
  448.578 / 1066.922 at sx = 1 and 380.4 / 1149.6 at the header.
- **The stretch never reached the creature's drawing** — the stage's viewBox→screen CTM is uniform
  (ratio 1, zero skew) and the triangle's own designed 0.83036 is identical at every shape.
- **The lead still rides the designer's trail to 0.03 design units**, so the map was applied once,
  to x only, and the arc-length re-solve is exact.
- **It enters and exits fully off-board** at both ends, which is the second half of what the designer asked
  for. The path's own ends land outside the content box once mapped, so `S0` stays 0 — no timeline
  surgery.
- **The resize rebuild** holds the loop's phase across an aspect change (1435 × 511 → 1000 × 800 →
  back: sx 1.584 ↔ 1.000, TOTAL 16.60 ↔ 15.79s, no error) and its 0.002 guard correctly skips when
  only the size changes.

⚠ **The file's own clearance note was wrong and is corrected.** It claimed the trail "stays above
y 505" over the deck; flattened at 2000 steps per segment its lowest point in that window is
**y 553.7** at x 1157.6, against the deck's top edge at 571.47 — **17.8 units**, not 66. Real, but
a tenth of what was written. The stretch improves it to 33.5 (an x-only monotone map preserves every
above/below relation and shrinks the deck's window of the trail).

**Creature speed, measured at the header, for the designer to settle:** 70.2 → 109.6 px/s (**1.56×**) but
only **1.481 → 1.633 body-lengths/s (1.10×)**, because the body grew 22% too and the loop
self-extended 15.79 → 16.60s. The gait is within 10% of the designed cadence, so the 15s `LOOP`
stands; `LOOP = 15 · LEN/LEN(sx=1)` is the one-line alternative if she wants it exact.

**Three follow-up edits, 13 Aug.**

- **The CLICK hexagon and the smiley read thinner than everything else, and the width was not the
  cause.** Measured: *every* outline on the board carries the same ink mass (~1.00), but a CSS
  border peaks at **0.86–0.91** of full gold while a 1-unit SVG stroke peaks at **0.50–0.62**. A CSS
  border lands on the border-box edge and fills one pixel row; an SVG stroke is **centred on the
  path**, so it straddles a boundary and paints two rows at half strength. Same "1px", visibly
  fainter. Alignment is the real fix and is unavailable (both shapes rotate and scale), so the
  widths were raised to **1.5** — swept 1.25 → 0.60/0.74, 1.4 → 0.75/0.81, 1.5 → 0.75/0.87 — which
  puts both inside the borders' range. The face follows at the design's 1.2 : 1, so 1.8. Cost: ~1.5
  ink mass against the borders' 1.0, and the peak drifts with the frame because the subpixel offset
  does. ⚠ **The creature's triangles have the same defect** (peak 0.29) and were left alone, since
  "keep viewenter as is".
- **The rail is 15% narrower** — 1302 → 1106.7, centred on its own former centre so narrowing did
  not shift it. Note its 5.6-unit offset from the content box's centre is the **design's own**: the
  frame draws it 262..1564, centred on 913, where the content box's centre is 918.605. The travel's
  ends moved with it (chip 264 → 361.65, track end 1555 → 1457.35) and `REST_X` stopped being the
  render's absolute 1059.5 — what that measurement fixed is the bead's place **along** the rail
  (61.2519% of it), so the fraction is preserved and lands on 1037.52.
- **The CLICK hexagon moved toward the composition's centre and the creature's trail was redrawn to
  suit** ("if you need to edit the path in order to not touch the other items do it").

⚠ **The hexagon / trail conflict is worth reading before touching either.** The designer's own
placement (left 242.85) clears the trail by **36.0** units — i.e. it sits *exactly* on the limit the
creature allows, which is why it looked isolated. Moving it right runs it straight into the climb:

| hexagon left | trail clearance, redrawn path | at top 311.06 (aligned with SCROLL's centre) |
|---|---|---|
| 313.14 (**shipped**) | 87.6 | 20.7 |
| 350 | 64.8 | 1.7 |
| 442.09 (a *rendered* mirror) | 5.4 | −45.7 |

The path redraw earns its keep — it replaces two of the eight cubics and beats the design on every
measure (clearance 87.6 vs 36.0, steepest slope **1.04 vs 1.96**, deck clearance identical at 554,
crest 345 vs 322) — because the crest does not have to start at 672: it exists to clear the fan, and
the fan opens at x 863, so the climb can finish later and be gentler. Two routes were tried and
rejected first: pushing the trail under the hexagon with the crest unmoved needs slope 3.7, and
lifting the hexagon fails because raising it drops its lower-LEFT edge onto the approach.

**Still not a true mirror as RENDERED, and this is the open item.** At the header CLICK sits 515px
left of the board's centre against SCROLL's 387px right. The cause is structural: positions ride
`--ux` and widths ride `--u`, so a wide object's centre drifts inward as the board stretches, and
SCROLL's tile is 424 against the hexagon's 275. A rendered mirror needs the hexagon at design 442,
where the trail clears by 5.4 — and no route was found that keeps the creature's slope and deck
clearance with the obstacle that central. Resolving it means moving the creature's band, redesigning
its route, or narrowing SCROLL.

Knob rest verified on 1037.52 at 493 / 1435 / 1837 / 2400.

Chapters with no brief entry: `installation`, `html-integration`, `what-is-a-trigger`,
`understanding-conditions`, `responsive-design`, `what-is-a-sequence`, `using-sequences`,
`advanced-topics`, `common-patterns`.

Some of those plainly want an example (`using-sequences`, `understanding-conditions`,
`responsive-design`) and simply are not covered yet. Do not invent briefs for them — ask.

## what-is-a-trigger — MOBILE composition, geometry settled, not yet built

The designer, 18 Aug 2026: the header gets a mobile composition that keeps **CLICK / VIEW ENTER / SCROLL**
and drops **HOVER** and **POINTER MOVE** ("yes it should go"). Figma `WHAT IS TRIGGER mobile`,
node **2179:64945** — four frames, and they are a STORYBOARD of one composition, not four options:
*"these are all frames of the same thing … frame 2 is showimng the composition in the best way."*
Frame 2 is **2179:70314**. The corner plate reads **TRIGGERS**, not the "FIRST INTERACTION" the
frames carry — they were duplicated from the About Interact mobile design and the plate came along.

**Frame is 493 × 642**, so the set's unit is unchanged (`figmaPx / 4.93`, 1 unit = 1% of 493) and
the extra height is simply units past 100. The site's mobile header ratio was changed from 1:1 to
3:4 for this (`--doc-hero-mobile-ar`, docs-chapter.css) — it is the rule now, for every header, not
an exception for this one.

⚠ **The geometry below is MEASURED and settled — do not re-derive it.** `get_metadata` is wrong for
the two rotated groups (it reports pre-transform boxes: chevrons at x 262 where they render at 183).
These came from `get_design_context`, whose `left`/`top` were confirmed to be FRAME coordinates by
measuring the render: the VIEW ENTER plate renders at x 48, y 166 against its stated 47.17, 166.59,
and the filled SCROLL circle at exactly 77, 295 as its metadata says.

| element | keep | frame geometry (493 × 642) |
|---|---|---|
| TRIGGERS plate | ✓ | (25, 29) 177 × 28 — this IS the set's standard `.vx-tag--left .vx-row-1`; only the text changes |
| CLICK hexagon | ✓ | box (285, 22) **189 × 190.595**, unrotated; label centred (379.5, 117.5) |
| VIEW ENTER flag | ✓ | bar **153.752 × 34.397 rotated −37.22°**, bbox (47.17, 166.59) 143.24 × 120.40 |
| VIEW ENTER trail | ✓ | container (142.27, 83.56) 267.54 × 266.77, inner 192.799 × 186.386 **rotated 40.13°** |
| SCROLL circles | ✓ | 9 × d **106.9908**, tops below; the one at (77, 295) is the FILLED one (render: 97% solid) |
| HOVER (`.cf-*`) | ✗ | — |
| POINTER MOVE (`.pm-*`) | ✗ | — |

SCROLL circle tops, frame coords: (153.270, 251) (217.926, 270.465) (235.785, 315.874)
(212.703, 341.346) (183.391, 349.367) (177.527, 389.670) (297.730, 418.799) (220.730, 428.154)
and the filled (77, 295). Label at (86, 342).

**Why it is not built yet, and what the work actually is.** The three kept groups are not equally
movable. `.ch-stage` and `.sc-tile` are absolutely positioned roots carrying their own units — those
are a position override. **`.cr-*` (VIEW ENTER) is not**: `.cr-stage` is `inset: 0` over the whole
panel and the creature, its flag and its trail are raw SVG path data authored in the WIDE banner's
coordinate space (`--cb-x0`, coordinates to ~1596). Moving it into a portrait composition needs a
transform layer, and the trail is scroll-animated, so the path has to be re-checked after the move
rather than assumed. That is the job — not a 30-line override, which is what it looks like until you
open `.cr-stage`.

Also required, and easy to forget: the two dropped triggers must come out of the CONFIG on mobile,
not just be hidden. `pm-slider` uses `hitArea: 'self'` over the whole panel, so a hidden slider still
answers a stray drag.

## introduction — no brief line, but built

▸ [introduction.md](../../../../content/getting-started/introduction.md) · **built** · `index-mobile.html` ·
**chapter hero, variation B, NOT sticky** (the designer, 17 Aug 2026: *"lets insert the intro hero. it should
not be sticky."*)

Delivered finished, like the welcome orbit. Four sheets numbered 1–4 unfold from a stack into a ring
of faces while a ray panel grows, driven by the reader scrolling **the iframe's own 180vh scroller**,
not the chapter's scroll.

**It arrived with no @wix/interact in it at all** — the only one of the set's 14 files without the
library, hand-driven from a `scroll` listener, while its own marquee reads BUILT WITH INTERACT. The designer,
18 Aug 2026: *"i want to convert it to interact obviously. in this example it is okay to use custom
effects, so use it if needed."* Converted: `viewProgress` on the rail, scrubbing a `customEffect` that
publishes progress for the existing frame loop. **The loop stays, and that is not a shortcut** — a
scrub hands over position, and this animation is position *plus* time: the sheets settle on springs
after the scroll stops, the ring surges with scroll velocity, the breath never stops. Interact owns
the trigger and the scroll→progress mapping; the loop owns the physics.

Two things to know before touching it again, both measured in real Chrome over CDP:

- **The range is remapped in the effect, not declared.** On a `customEffect`, 2.8.8 ignores `offset`
  on rangeStart/rangeEnd as thoroughly as it ignores `name: 'contain'` — declared, progress still
  arrived as raw `cover`, 0.3571 → 0.6427, so the unfold played its middle third and never reached
  the ring. Written up in interact.md; the offsets are deleted rather than left in place lying.
- **Verified faithful, not just working.** The pre-conversion file and the converted one were driven
  to the same five scroll offsets and compared on two stable signals: the faces' collective bbox
  contracts 632→298 in both, and the panel rect agrees within 0.2px throughout. Also confirmed
  embedded in the chapter, where the timeline resolves against the iframe's document (travel 410px,
  faces 637→298). Two Figma designs blended by viewport shape: WIDE *"ABOUT INTERACT 1 / 2"*
1457 × 547 and NARROW *"ABOUT INTERACT mobile 1 / 2"* 493 × 642 — and they differ by more than scale
(the wide sheets skew and foreshorten, the narrow ones only translate; the ring swings the other way).

**Only ONE thing about it is exceptional, and it is narrower than it first looks.** Its `--vx-u`
cannot be a CSS expression: the scale is `min(vw/D.W, vh/D.H)` where `D` is itself interpolated
between the two designs, so the target *ratio* moves with the viewport, which neither the default
`min(1vw, 1vh)` nor the `combo what is trigger` form (`min(100vw/W, 100vh/H)`, a fixed ratio) can
state. It is marked `data-vx-object` so `vx-verify` measures it in place of `.vx-stage`.

**That is the whole exception. Everything else is the shared system, and I got this wrong first
time** — I read the unit as licence to leave the rest self-contained, and the designer caught three
divergences by eye on the built page (*"it looks a bit different in some areas - dot grid, scroll car
showing and shouldnt, etc."*). None of them had anything to do with the blended ratio:

- **The dot lattice was re-implemented and scaled with the stage** — pitch `D.dot.px * scale`, so the
  ground came out ~7.7px in the chapter banner, ~6.2px at a 1200 window and finer still on a phone,
  against the set's fixed 8.82px. The lattice is a texture: `.vx-field` and nothing else, density
  fixed by `--vx-u0`, gaining dots rather than shrinking them. Now shared, and measured at 8.8236px
  and 5.6072px against the harness's expectation at both.
- **The scrollbar was showing.** No other tile has one, so it reads as a broken frame rather than an
  affordance — the artwork already says SCROLL DOWN. Hidden the way
  `viewprogress-scrollytelling` hides its `.viewport`, applied to the document because this file
  scrolls the document. Verified `innerWidth - clientWidth == 0` at every shape.
- **Hairlines were not 1 device px.** `#stage` carries a CSS `transform: scale(k)`, so every
  authored `1` rendered as k: measured **0.875px** in the banner, **0.710px** at a 1200 window,
  **0.420px** at the mobile square — and 1.000px only at 493 × 642, the design's own size, i.e. the
  single case design.md warns cannot fail. Fixed per the documented pair; see the note added to
  design.md's stroke section, since this is the first case where the ancestor scale lives in JS.
  Now 1.000px at all six shapes tested, including scaled UP at 1837 × 995.

It also now links `visual-example.css` and takes its palette from `--vx-bg` / `--vx-gold`, with two
documented overrides: `html, body` get their scrolling back (the shared
`height: 100%; overflow: clip` would delete the animation outright) and the scrollbar is hidden.
**`vx-verify` passes all checks at all four shapes.** The lesson worth keeping: an example needing one
part of the system restated is not an example exempt from the rest of it.

**The scroll hand-off is measured, not assumed** — this is the trap chapter.md warns about. In the
513-tall banner the inner scroller offers exactly **410px**, and the unfold reaches its end precisely
as that is exhausted, so the hero consumes about four wheel notches and then hands scrolling back to
the page. At the ≤820 square the blend goes narrow and letterboxes (326 × 258) rather than cropping,
so the mobile-square rule costs this design nothing.

**Open question for the designer:** the hero is scroll-driven but the banner is not sticky, so a reader who
scrolls with the pointer anywhere other than over the hero never sees the unfold. It still responds
to click/tap on the faces, so it is not inert — but the animation is opt-in by pointer position.
