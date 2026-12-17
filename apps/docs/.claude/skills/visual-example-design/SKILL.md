---
name: visual-example-design
description: Design, animate, build or review a visual example in visual-examples/ for the @wix/interact docs. Routes to the design system (units, colour, dot lattice, type plates), the motion vocabulary, the designer's per-chapter brief for what each example must demonstrate, mode/tab handling, chapter embedding, the interact wiring, and the CDP verification harness. Use whenever adding a new example, animating one, restyling or reviewing one, or deciding what to build next.
---

# Visual examples

The examples in `visual-examples/` are one family. They share a stylesheet,
`visual-examples/visual-example.css`, which owns everything appearing in more than one
example — **link it and use its classes, never restate its values.**

**Scope: `visual-examples/**` only.** The older `examples/` folder is legacy — it uses
`docs-tokens.css`, Inter, an 8:5 ratio and no dot field. Never restyle it from this skill.

## Where things are

This file is the router and the authoring procedure. Open a reference when you reach its job —
they are written to be read one at a time, not all at once.

| Read | When |
|---|---|
| [references/brief.md](references/brief.md) | **Deciding what to build.** The designer's brief per chapter, with status and known blockers. Read before proposing or building anything. |
| [references/design.md](references/design.md) | **Styling anything.** The two units and `K`, colour, dot lattice, type plates, stroke weight, structure, fonts, commenting. |
| [references/motion.md](references/motion.md) | **Writing any effect.** The beat, the two easings, choreography, scrub rules, per-trigger motion shapes, reduced motion. |
| [references/interact.md](references/interact.md) | **Wiring @wix/interact.** The house pattern, scroll-driven gotchas, accessibility. |
| [references/modes.md](references/modes.md) | **Only for a multi-mode example.** Tab navigation and the mode-switching sequence. |
| [references/chapter.md](references/chapter.md) | **Embedding in a chapter.** Host chrome, the iframe↔chapter contract, sticky sections. |
| [references/verify.md](references/verify.md) | **Before declaring done.** The harness, its flags, and what it cannot check. |

| Run | For |
|---|---|
| [assets/vx-verify.mjs](assets/vx-verify.mjs) | Every check. `node vx-verify.mjs <file.html>` |
| [assets/vx-refmask.mjs](assets/vx-refmask.mjs) | Building a paint baseline from Figma renders, once per design |
| [scripts/vx-headers.mjs](../../../scripts/vx-headers.mjs) | **After touching any chapter header.** Static, no browser: proves every header is one of the two shared variations and carries no geometry of its own. Run `yarn test:docs` from the repo root. |

**Two source-of-truth inputs, and they are separate: the brief says what an example must
teach; the 493×493 frames say what it looks like.** Neither substitutes for the other, and an
example needs both before it can be built.

## Building a new example

The order matters: each step constrains the next, and getting the concept wrong makes every
later decision wrong too.

1. **Find the brief.** Look the chapter up in [references/brief.md](references/brief.md).
   It gives the concept, the status, and any known blocker. If there is no entry, ask —
   do not invent one.

2. **Name the ONE library behaviour the example teaches.** Write it in a sentence. An
   example that demonstrates two things demonstrates neither, and this sentence is what
   later decisions get checked against. Several items in the brief also imply a
   *contrast* with a neighbouring example — note it, because it constrains both.

3. **Check the concept is buildable as written.** Some briefs are not: the viewEnter
   "one element, all trigger types" item cannot work with one element, because `repeat`
   on a self-triggering element loops forever. Walk the interactor invariants now, not
   after building. Raise a genuine blocker before spending design work on it.

4. **Get the design.** Is there a 493×493 frame for it in Figma `Interact-LP`? If yes,
   derive from it — every measurement is `figmaPx / 4.93`, recorded with the Figma value
   in a trailing comment. **If there is no frame, say so and ask before designing in
   code.** Every example in the set so far came from a designed frame; inventing one
   silently is not the same job.

5. **Interrogate the design before transcribing it.** A multi-frame design is rarely a list
   of arbitrary positions — it usually encodes a *rule*, and transcribing coordinates without
   finding the rule produces something that matches every frame and still animates wrong.
   Measure first:

   - Which elements never move? One of them is probably the origin the others are measured
     against.
   - Express the rest **relative to that origin, in polar as well as cartesian.** Look for
     monotonic growth, and for angles advancing at a constant rate.
   - Do the rates relate to each other? A rate proportional to an element's index means the
     design is a spiral, a fan or a wave, not a scatter.
   - Does a frame that looks like a special case fall out of the rule? In the scrollytelling
     design the straight row turned out to be the keyframe where every orbit aligns on one
     axis — not a separate idea to hand-place.

   Then **interpolate in the space the design was authored in.** That design tweens in polar
   coordinates about its fixed circle; tweening x/y would cut chords across every arc and
   flatten the spiral — while still hitting all ten frames exactly, so verification would
   pass and the motion would be wrong.

   And **know what frames cannot encode, so a measurement does not become a ceiling.** They
   fix poses and therefore a rate; they are silent on anything that lives *between* poses —
   an overshoot above all, which no designer draws and none of these files contains. Silence
   is not evidence of zero. `hover-layers` fitted easeOutSine off its four states, verified
   clean against every one of them, and read stiff to the designer; the frames could not have told
   you. Fit the rate, then choose the spring on top — [motion.md](references/motion.md).

6. **Expect the design file to be internally inconsistent, and resolve it with data.** Ten
   hand-built frames will disagree somewhere. Do not silently pick, and do not follow the
   file blindly either:

   - Prefer the reading most frames support, and *test* it. Identity in the scrollytelling
     design was settled by scoring every alternative assignment for monotonicity — as-drawn
     won 156 to 251–310, so Figma child order *is* identity.
   - Read paint off the **render**, not the node tree. The frames' metadata could not say
     which circle was gold; sampling the whole disc could, because two same-size circles
     cannot nest, so only the filled one drawn on top has an unbroken disc.
   - Record it in the sidecar's `knownDeviations` and **tell the designer** which frames differ and
     what you chose. It is her file; the call is hers.

7. **Choose the object,** if it is not already designed. It must sit inside the set's
   movement vocabulary ([motion.md](references/motion.md)) and be buildable as inline SVG or
   divs — geometric line work, no imagery. Prefer an object whose *shape* carries the
   concept: nested rings for staged rotation, a scroll deck for progress.

8. **Pick `K`** for `--vx-u` — [design.md](references/design.md). State why in a comment.
   Check whether the answer is `1`; for a composition drawn edge-to-edge it will be.

9. **Write the chrome.** Left plate names the trigger or concept; a right-hand column holds
   modes if there are any; a centre or right plate tells the reader what to do
   (`CLICK`, `SCROLL ↓`). All of it on `--vx-u0`.

10. **Wire the interaction and choreograph it** — [motion.md](references/motion.md), then
    [interact.md](references/interact.md). Multi-mode? [modes.md](references/modes.md).

11. **Verify numerically** — [verify.md](references/verify.md). For a keyframe-derived
    example that means `--poses` against a sidecar, not just the frame checks.

12. **Embed it in the chapter** — [chapter.md](references/chapter.md).

## The things you cannot get wrong

Each is expanded in its reference; these are the ones whose failure is silent.

- **The object stays dead-centre at every frame shape.** An object that drifts as the frame
  changes shape reads as broken. Verify it numerically, never by eye.
- **Chrome scales on `--vx-u0`, the object on `--vx-u`.** Type, plates, dot lattice and edge
  insets must look identical whatever shape the frame is.
- **`overflow: clip`, never `hidden`** — anywhere, including `html`/`body`. `hidden`
  establishes a scroll container and silently kills any ViewTimeline. One exception, and it is
  the element that *is* a timeline's source: on a deliberate scroller, `overflow-x: clip` with
  `overflow-y: auto` is not a valid pair and **Chrome computes the `clip` back to `hidden`** —
  measured, so do not read that back as a broken rule. It costs nothing there, because the
  scroll container is the thing you wanted.
- **`Interact.destroy()` when tearing a mode down.** `remove(key)` is not a substitute: it
  leaves the registry populated, so a second `create()` for the same key does not replace the
  first and every later mode inherits the first one's playback semantics.
- **`registerEffects()` before `generate()` / `create()`**, and `generate(config, true)` for
  the `<interact-element>` entry point. Backwards fails quietly.
- **`fill: 'both'` on every effect**, with at-rest paint in CSS rather than the first keyframe.
- **Never build Full screen / Code / Replay in the example.** That is host chrome, injected by
  the chapter page.
- **Examples must work standalone.** Any message to the parent is an enhancement, never a
  dependency.
- **A chapter header is one of two shared components, and you write neither.** Variation A =
  shrink + sticky (`.ch-runway` + one `mountChapterHeader()` call); variation B = static wide
  banner (`.ch-banner`, no script). **No per-page header CSS, no per-page scroll handler, and no
  JS copy of the height** — the height is `--doc-hero-h` in `docs-chapter.css` and nothing else.
  The designer, 17 Aug 2026: *"there are only two variations, with shrink and sticky, and without. thats
  it. i do not want to edit this again in the future."* This rule exists because the rig was once
  pasted into ten pages and one copy's height scaled with the article column — invisible until you
  resized the window. See [chapter.md](references/chapter.md).

## Keeping this skill honest

Add to it from each new example, but **not everything you learned** — the test is *would this
change what I do on a different example?* Rules → here. Enforceable checks → the harness, as
code. Per-example status and decisions → [brief.md](references/brief.md). Facts about one
example → that example's own comments. Most of what feels like a lesson is one of the last two,
and putting it here is what causes bloat.

Two habits that matter more than adding:

- **Rewrite rules rather than bolting on exceptions.** The `K` rule was written from two
  examples and assumed every object *can* scale up; the third proved otherwise, so the rule
  gained the arithmetic instead of a footnote.
- **Track how much evidence a rule has.** [motion.md](references/motion.md) marks which of its
  rules rest on a single example. A rule from `n = 1` is a hypothesis; do not let it read as
  settled.
