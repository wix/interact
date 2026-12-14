# Building a scroll journey on one canvas scene

Notes from building `examples/journey` (Lumen Valley). It is a single three.js world in a fixed
full-screen layer. Scroll walks the camera through five stations and holds at each one. Each
station has a content panel with its own smaller canvas scene. Everything is driven by Interact
through `@wix/interact-canvas`: no scroll listeners and no animation loop of its own.

Each entry says what happened, why, what the example does about it, and what the docs, the skill
or the API should do. The entries are grouped by where the problem lives. Each group is ordered
by how much it cost to find.

The final shape, for reference:

- **One world scene with 10 setters:** `travel`, `dusk`, `time`, `lookX`, `lookY`, `reveal`,
  `glow`, `lanterns`, `rings`, `aurora`. The station framing is derived from `travel`.
- **The interactions that feed the world:**
  - `viewProgress` on the page-long runway drives `travel` and `dusk`.
  - A `viewEnter` clock on the world layer drives `time`.
  - `pointerMove` with `hitArea: 'root'` drives `lookX` and `lookY`.
  - A held `viewEnter` entrance drives `reveal`.
  - `click` on a button drives `glow`.
  - `viewEnter` on the lake station drives `lanterns`.
  - `hover` on the observatory card drives `rings`.
  - `viewEnter` `alternate` on the summit drives `aurora`.
- **Four panel scenes:** three kampos effects and one 2d effect, each with its own pointer and
  clock interactions.
- **17 interactions in all.** The page held at most 4 contexts at a time.

Verified in Chromium, Firefox and WebKit (Playwright) and in real Safari 27.2. Holds land
exactly on station values, every trigger delivers its value, and every panel scene is ready at
its station.

---

## Holding the camera at a station ("sticky" scroll)

### 1. Holds come from repeated stops, and stops are evenly spaced

**What happened.** A station hold is expressed as a repeated stop in the scroll-driven values:
`travel: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]`. Each pair of equal stops is a hold, and each step
between pairs is a move. This works and needs no new API. But stops are always evenly spaced, so
every hold takes exactly as much scroll as every move. A longer hold means repeating the stop
more times (`[0, 0, 0, 1, …]`), which changes the segment count for every station at once.

**Why it hurts.** The HTML runway has to mirror that segment count. With a `contain` range,
progress runs over `runwayHeight - viewportHeight`, so 10 stops (9 segments of one viewport
each) need a runway of `9 × 100vh + 100vh = 1000vh`. Adding a station means changing the stop
list and the CSS together, and nothing warns when they drift apart. Drift shows up as the camera
arriving before its panel does.

**What the example does.** It generates the stops with `holdAndTravel(STATIONS)`, sizes each
station block to two segments (`--segment: 100vh`, block height `2 × segment`), and keeps
`STATIONS` and the station blocks in sync by hand.

**For docs and skills.**

- Teach the hold pattern explicitly: repeated stops mean "stay".
- Teach the runway formula next to it: for a `contain` range,
  `runway = (stops - 1) × segment + viewport`.
- Name the coupling between the stop count and the HTML layout as the thing to re-check whenever
  a station is added or removed.

**API idea.** Optional stop offsets would let a hold be longer than a move without changing the
layout, the same way keyframes take an `offset`. For example `travel: [[0, 0], [0, 0.2], [1, 0.3]]`
or a parallel `offsets` array.

### 2. Moves between stops are linear

**What happened.** Values are interpolated linearly between stops, so the camera starts and stops
abruptly at each station. The effect has to ease the fractional part of `travel` itself
(`smoothstep`) to get a gentle arrive and depart.

**For docs and skills.** The effect owns easing between stops. The effect's `easing` applies to
the whole timeline, not to each segment.

**API idea.** Per-segment easing for values: an `easing` per stop, or an `easing` that applies
within each segment.

### 3. Sticky panels only approximately line up with holds

**What happened.** Panels are `position: sticky` inside a two-segment station block. A panel
enters during the previous move, pins while its block passes, and leaves during the next move.
That reads naturally, but the pinned stretch is the block height minus the panel height, not
exactly the hold. Getting a panel to pin for exactly the hold would mean sizing blocks per
station and changing the stop spacing, which runs into entry 1.

**For docs and skills.** Present "panel arrives during the move, pins at the station, leaves
during the next move" as the recommended rhythm, rather than promising exact alignment.

---

## One scene, many setters

### 4. A value does nothing until its interaction first fires

**What happened.** Lanterns glowed on the lake from the very first frame, long before the lake
station's `viewEnter` effect ran. A scene value only exists once some interaction has sent it, so
until then each three.js object keeps whatever its constructor set. Here that was a point
material at full opacity.

**What the example does.** The world declares a starting value for every setter
(`reveal: 0, glow: 0, dusk: 0, lanterns: 0, rings: 0, aurora: 0, time: 0`) and applies them all
in `setup` before the first frame.

**For docs and skills.** This is the most likely mistake in a big scene: every setter needs an
explicit initial value, applied in `setup`. Never rely on the first trigger to put an object in a
sensible state.

**API idea.** Let a scene declaration carry initial values (`$canvas: { …, values: { lanterns: 0 } }`),
or let a canvas effect export `defaults` that the plugin applies before the first render.

### 5. `render(values)` receives every value, every frame

**What happened.** The plugin hands `render` the scene's accumulated values on each frame, and a
running clock means a frame every animation frame. Re-applying all 10 setters each time is wasted
work. Some setters loop over many objects (`rings`, `dusk` touching lights, fog and several
materials).

**What the example does.** It keeps the last applied value per name and only calls a setter when
its value changed.

**For docs and skills.** Put the diff in the effect template, or have the plugin pass only the
values that changed since the last render (see the API idea below).

**API idea.** `render(values, changed)`, where `changed` holds only the names that changed since
the last frame.

### 6. All of a scene's values share one flat namespace

**What happened.** Every interaction that targets `sceneId: 'world'` writes into the same bag of
names. Nothing stops two interactions from both writing `time` or `glow` and silently overwriting
each other. In this build the names were chosen carefully. The panel scenes use different scene
ids, so `pointerX` in the sky panel can't collide with `lookX` in the world.

**For docs and skills.** Give every setter on a big scene a name that says which interaction owns
it. The validator could warn when two interactions write the same name to the same scene, except
deliberately (for example, scroll and a click both nudging `glow`).

### 7. Clocks are finite

**What happened.** Continuous animation (water, fireflies, ring spin, aurora) uses a clock effect:
`duration: 600000, easing: 'linear', customEffect: { time: [0, 600] }`. `duration: Infinity`
doesn't work, because the custom effect's progress stays 0. After ten minutes the clock reaches
its end and holds there.

**For docs and skills.** Document the clock recipe and its ceiling. For long-lived pages, use
`iterations: Infinity` with a shader that tolerates the wrap, or choose a duration far beyond the
expected visit.

**API idea.** A time-based value source whose output is elapsed seconds rather than progress.

---

## Triggers on a scene that never leaves the screen

### 8. A fixed world layer is always "visible"

**What happened.** The world canvas lives in a `position: fixed` layer, so its intersection
observers always report it as visible, and its should state is `running` from load to unload. The
prepare margin has no meaning for it. That is the right result here, but it means the context
manager can never release the world. It permanently takes one of the 8 slots.

**For docs and skills.** A fixed background scene costs one context for the whole visit. Budget
the remaining scenes with that in mind.

### 9. Validator rule for `viewEnter` with `state` / `alternate` on the same element

**What happened.** `viewEnter` with `triggerType: 'state'` or `'alternate'` on the element it
observes triggers `SAME_ELEMENT_RETRIGGER`. The rule exists because a CSS effect can move its
element out of view and cause loops. A scene value can't move anything, but the rule still
applies, so every clock needs `selector: '.media'` and the summit's aurora targets
`key: 'summit-panel'`.

**For docs and skills.** For canvas scenes, always target a child (`selector`) or another key with
state/alternate `viewEnter` effects.

**API idea.** Skip the rule for effects that only carry `customEffect` values.

### 10. Effects on the world can come from anywhere on the page

**What happened (works well).** The resonate button (`click`), the observatory card (`hover`),
the lake station (`viewEnter` once) and the summit (`viewEnter` alternate) all drive the world,
even though none of them is the world element. Each effect dispatches its values from its own
target, and the scene listens on `document` and routes by `sceneId`.

**For docs and skills.** Make this the headline pattern for immersive pages: one scene, with
triggers placed on the content that motivates them. Two things to call out:

- The `sceneId` routing works across the whole page.
- A target inside a shadow root still reaches the scene, because the event is `composed`.

### 11. Waiting for a heavy scene before its entrance

**What happened.** The world is ready about 2 seconds after load in headless Chromium. It builds a 260×260 terrain,
around 1,800 trees, 240 crystals, about 1,000 points, and shaders. The arrival fade (`reveal`)
must not start before the world exists. Putting `$canvas: { sceneId: 'world' }` on the entrance
effect holds that interaction until the world is set up, and Interact replays the entry. With
`reveal: 0` as the starting value (entry 4), the scene stays black until then rather than popping
in.

**For docs and skills.** Teach the pair together: hold the entrance with a `$canvas` reference,
and start the faded value at its hidden state.

---

## three.js inside the plugin

### 12. three.js needs WebGL2 and a reset state

**What happened.** Current three.js releases render only through WebGL2, so the effect declares
`type: 'webgl2'`. Contexts are pooled by type and attributes, so the world never shares a pool
with the kampos panels (`webgl`) or the 2d sky panel. A pooled context can carry another
renderer's GL state, so the effect calls `renderer.resetState()` right after creating its
`WebGLRenderer({ canvas, context })`.

**For docs and skills.**

- Include a three.js effect template with `type: 'webgl2'`, the `context` hand-off,
  `resetState()`, and `renderer.dispose()` in `destroy`.
- Explain that mixing context types on one page splits the pool, so a page of kampos scenes plus
  one three.js scene keeps separate pools.

### 13. Pixel ratio and resizing are the effect's problem

**What happened.** The plugin sizes the canvas once, when it is mounted, at the full
`devicePixelRatio`. A full-screen three.js world at 2× is heavy, and the canvas never follows
later window resizes. The world effect re-sizes the renderer itself with a pixel ratio capped at
1.5. It also runs its own `ResizeObserver` on the container and redraws directly, outside the
plugin's render scheduling.

**API idea.** Give the scene declaration a `maxPixelRatio`, have the plugin resize mounted canvases
when their container resizes, and have it call the effect (for example `resize(width, height)`)
followed by a render with the current values.

### 14. Framing the scene next to HTML panels couples CSS and effect code

**What happened.** Panels alternate sides, so each station shifts the camera's view the opposite
way (`camera.setViewOffset`), interpolated with `travel`. The panel side is decided by CSS, but
the shift lives in the effect, so the two have to agree by hand. On phones the panels are
centered and the shift must be off. The effect now checks for a landscape canvas, which
duplicates a CSS breakpoint in JavaScript.

**For docs and skills.** Keep framing data next to the station list, and tie it to orientation
rather than to a pixel breakpoint.

**API idea.** Let a station's framing be a scene value too (`shift: [0, 0, 0.3, 0.3, -0.3, …]`),
so the layout and the framing live in the same config.

### 15. Types for three.js

**What happened.** three.js publishes its types separately (`@types/three`), and the registry was
unreachable while building. A shorthand `declare module 'three'` shim makes every value `any`, but
`THREE.Color` used as a type fails to compile. The example writes those positions as
`InstanceType<typeof THREE.Color>`.

**For docs and skills.** List `@types/three` next to `three` in the setup steps.

---

## Testing a scene you can't introspect

### 16. Assert on values, not on pixels

**What happened.** Screenshots catch composition problems: black trees, a camera stuck against
the slope, lanterns that are visible too early. But they can't prove triggers work. The reliable
check was to record every `interact:scene` event for `sceneId: 'world'` in an init script and
assert on the values:

- `travel` sits exactly on each station during its hold.
- `glow`, `rings` and `aurora` toggle.
- `lanterns` and `reveal` reach 1.

Scene states come from the `contextManager` exposed on `window`.

**For docs and skills.** Ship this harness pattern. A small test helper that records scene values
would make it one line.

### 17. Real Safari is the browser to check

**What happened.** The journey passed in Playwright WebKit and in real Safari 27.2. Earlier work on
this plugin showed that the two can differ for WebGL context limits and eviction. Automated
Safari also throttles background windows, and its default window size differs from the requested
one unless it is set explicitly. That once made a correct page look broken.

**For docs and skills.** Verify context-heavy pages in real Safari with an explicit window size
before trusting a WebKit-only result.

---

## Summary of API ideas

| Idea                                                  | Removes                     |
| ----------------------------------------------------- | --------------------------- |
| Stop offsets for values                               | holds tied to layout (1, 3) |
| Per-segment easing for values                         | hand-written easing (2)     |
| Initial values on the scene declaration or the effect | wrong first frames (4, 11)  |
| `render(values, changed)`                             | per-effect diffing (5)      |
| Warn on two interactions writing one name to a scene  | silent overwrites (6)       |
| Elapsed-time value source                             | ten-minute clocks (7)       |
| Skip `SAME_ELEMENT_RETRIGGER` for value-only effects  | extra selectors (9)         |
| `maxPixelRatio` and plugin-driven resize              | per-effect sizing (13)      |
