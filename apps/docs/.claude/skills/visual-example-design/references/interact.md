# Interact wiring

Load the interactor skill for anything non-trivial. The house pattern:

```js
import { Interact, generate } from 'https://esm.sh/@wix/interact@2.8.8/web';
const config = { interactions: [...], effects: {...} };
const style = document.createElement('style');
style.textContent = generate(config, /* useFirstChild: web */ true);
document.head.appendChild(style);
Interact.create(config);
```

Prefer `activate` / `interest` over `click` / `hover` — they cover keyboard too,
which is what `role="button"` + `tabindex="0"` on the stage is there for.

## A `viewEnter` composition paints one frame before its effect exists

`fill: 'both'` cannot reach backwards over the frame *before* the animation is created,
and with `viewEnter` there is always one: the trigger is an IntersectionObserver, whose
first callback is asynchronous **by specification**. Insert a fresh clone and the browser
lays it out and paints it, and only then does the callback run and the effects come into
being. So for ~16ms the reader sees the composition exactly as the stylesheet draws it —
which, following the at-rest-paint-in-CSS rule above, is the *finished* pose.

Measured on `named-effects-ui`, with a sampler installed before the document loaded:

```
t=644   hatch  x 683.9  w 139.1  opacity 1     <- the finished drawing
t=658   hatch  x 753.5  w   0    opacity 0     <- keyframe 0, at last
```

All eight entrance presets sampled did it. It gets *reported* on the ones whose keyframe 0
is geometrically far from rest — a clip that collapses to a centre line jumps the box 70px
and reads as a glitch, where the same flash before a fade reads as nothing.

**Arm the board hidden and reveal it once the animations exist.** Three details, each of
which is the reason a simpler version fails:

- `visibility: hidden`, never `opacity: 0` — opacity is a property these presets animate, so
  writing it fights them and changes what a Fade *is*. Visibility is animated by none of them.
- Never `display: none` — the observer measures geometry, so a hidden board must stay in
  layout or the trigger does not fire on time.
- **Always a frame ceiling.** If the effects never arrive — reduced motion, a failed import, a
  preset with nothing registered — a board waiting for them waits for ever, and an invisible
  composition is far worse than a one-frame flash. Ten frames, then reveal regardless.

Scope the check to the board (`board.getAnimations({ subtree: true })`), not
`document.getAnimations()`, or unrelated chrome animations read as the effect having started.

## Scroll-driven examples

Six things bite, all learned the hard way:

1. **`overflow: clip`, never `hidden`.** `hidden` establishes a scroll container
   and silently kills the ViewTimeline. Applies to `html`/`body` too.
2. **`rangeStart` / `rangeEnd` are ignored on a `customEffect`** by `@wix/interact@2.8.8` —
   the scrub runs on `cover 0% → 100%` regardless, `name: 'contain'` included. Keyframe and
   named effects honour them. To map a scroller's full range, inset the
   timeline subject from both ends of the content by exactly one scrollport
   height; then the default `cover 0% → 100%` lands precisely on
   `scrollTop 0 → max`.
   ```css
   .span { position: absolute; left: 0; right: 0; top: 100vh; bottom: 100vh; }
   ```
   **`offset` is ignored too — the whole range declaration is.** Measured on
   `index-mobile` in real Chrome over CDP: with
   `rangeStart: { name: 'cover', offset: { value: 35.714, unit: 'percentage' } }` and a matching
   `rangeEnd`, progress still arrived as raw `cover 0% → 100%`, running **0.3571 → 0.6427** across
   the travel instead of 0 → 1 — the animation played its middle third and never reached its end
   state. So treat a `customEffect` scrub as *always* raw `cover`, and when the travel is not one scrollport,
   **remap inside the effect** rather than declaring a range the runtime discards:
   ```js
   const P0 = PORT_VH / (RAIL_VH + PORT_VH);   // raw cover progress at scrollTop 0
   const P1 = RAIL_VH / (RAIL_VH + PORT_VH);   // raw cover progress at scrollTop max
   customEffect: (el, p) => { if (p !== null) draw(clamp((p - P0) / (P1 - P0), 0, 1)); }
   ```
   Delete the ignored `rangeStart`/`rangeEnd` when you do — leaving them in is worse than never
   writing them, because the next reader will believe them.

   **Why the inset-subject trick could not be used there**, which is the case that forces this: it
   maps a travel of *exactly one scrollport*, because a zero-height subject's cover range **is** the
   port height. A hero that deliberately travels **less** than a screen cannot be expressed that way
   — it would need a subject of negative height.

3. **A SCROLL-DRIVEN EXAMPLE SCROLLS AN INNER ELEMENT, NEVER ITS OWN DOCUMENT.** `.viewport` is
   `position: fixed; inset: 0; overflow-y: auto; overflow-x: clip`, with the tall rail inside it, and
   `html, body` keep the shared sheet's `height: 100%; overflow: clip`. Both scroll-driven examples in
   the set are built this way; `index-mobile` was not, and it cost a day.

   **Why it matters, beyond tidiness.** Scrolling the document means every `position: fixed` element —
   in that file the dot field and both marquees — becomes a fixed layer ABOVE A SCROLLING DOCUMENT.
   Nest that in an iframe and the compositor can show the layer's own bounds as faint light rectangles
   at the top and bottom. The designer saw them in the chapter and in the Full-screen modal and **never on the
   file opened on its own**, which is the tell: standalone there is no subframe nesting.

   It is also a trap for the person debugging it. Every probe I ran measured the example standalone —
   the one context that works — and found nothing, twice, while shipping two fixes that could not
   possibly have addressed it. **Reproduce an embedded artifact in the embedded case.**

   Two smaller things fall out of the same change:
   - **Never declare `overflow-x` alone on `body`.** Per the overflow spec, when one axis is `visible`
     and the other is not, the `visible` axis computes to `auto` — so `body { overflow-x: clip }` makes
     BODY A SCROLL CONTAINER, giving you two nested scrollports and the same fixed-over-scrolling
     problem. That file carried it for no reason: measured at four frame shapes, `scrollWidth` always
     equalled `clientWidth`, so there was never any horizontal overflow to clip.
   - The velocity/anchor reads move from `window.scrollY` to `viewport.scrollTop`. Grep for both when
     converting; missing one leaves a scroll-speed effect permanently reading zero.

4. **Verify a scrub in REAL Chrome with REAL waits.** `--virtual-time-budget` advances timers but
   does **not** advance ViewTimelines or `requestAnimationFrame` deltas, so a scroll-driven example
   reads as completely frozen and a spring-based one never integrates. On `index-mobile` that
   produced a flat progress column and a before/after comparison in which *neither* file animated —
   findings about nothing. The real defect (item 2) only became visible under real time. Drive it the
   way `vx-verify` does —
   `Target.createTarget` + `Target.attachToTarget` for a page session (the endpoint Chrome prints is
   the *browser* target and has no `Runtime` domain), then `window.scrollTo` and a real `wait(1200)`
   per sample. And **sample a stable node**: a file that reparents its shapes between z-layers as
   the animation runs will hand `querySelector` a different element at each progress, which looks
   exactly like a broken animation.
5. **No `overscroll-behavior: contain`.** An example that traps the wheel strands
   the reader when it is the hero at the top of a chapter.
6. **Preserve progress across a resize, not the pixel offset.** Scroll geometry is
   viewport-relative, so a resize changes the scroll range while the browser holds
   `scrollTop` — which silently moves the reading position. The pre-resize position
   must come from a `scroll` listener: by the time `resize` fires, the timeline has
   already re-reported progress against the new geometry, so that value is the
   number you are trying to correct.
   ```js
   let anchor = 0;
   const range = () => Math.max(0, rail.offsetHeight - viewport.clientHeight);
   viewport.addEventListener('scroll', () => {
     const m = range(); anchor = m > 0 ? viewport.scrollTop / m : 0;
   }, { passive: true });

   let pending = 0;
   window.addEventListener('resize', () => {
     if (pending) return;
     const held = anchor;                    // capture BEFORE the relayout lands
     pending = requestAnimationFrame(() => {
       pending = 0;
       const m = range();
       if (m > 0) viewport.scrollTop = held * m;
       redraw(held);
     });
   });
   ```

## Accessibility

- `role="button"` + `tabindex="0"` on an interactive object, with an
  `aria-label` describing what the interaction does.
- Focus rings come from the stylesheet (`.vx-stage:focus-visible`,
  `a.vx-tag:focus-visible`). Do not restyle them.
- Decorative SVG gets `aria-hidden="true"`; so do glyphs like `↓`.
- Coarse-pointer tap targets are handled for `a.vx-tag`. For anything else, make
  targets **contiguous** rather than merely large — a 44px floor on 28-tall plates
  10 apart overlaps the neighbouring row and causes mis-taps.
