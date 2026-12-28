# Building with @wix/interact-canvas: pain points

Notes from building the examples in `examples/`: the kampos showcase, the landing page, and the
Lumen Valley scroll journey. They are input for the package's docs and skills, so the focus is on
what will trip up the next person, not on any one effect.

Part 1 covers the scroll journey: one three.js world, 13 setters, 21 interactions. Part 2 covers
problems met across all the pages. Each entry says what happened, why, what the examples do, and
what the docs, the skill or the API should do. The API ideas are collected at the end.

The journey was verified in Chromium, Firefox and WebKit (Playwright) and in real Safari 27.2.
Holds land exactly on station values, moves ease with `ease-in-out`, every trigger delivers its
value, and every panel scene is ready at its station.

---

## Part 1: a scroll journey on one scene

The shape of the journey, for reference:

- **One world scene with 13 setters:** `leg1`–`leg4`, `dusk`, `time`, `lookX`, `lookY`, `reveal`,
  `glow`, `lanterns`, `rings`, `aurora`.
- **The interactions that feed the world:**
  - Five `viewProgress` interactions on the page-long runway, one per value: `dusk`, then
    `leg1`–`leg4`.
  - A `viewEnter` clock on the world layer drives `time`.
  - `pointerMove` with `hitArea: 'root'` drives `lookX` and `lookY`.
  - A held `viewEnter` entrance drives `reveal`.
  - `click` on a button drives `glow`.
  - `viewEnter` on the lake station drives `lanterns`.
  - `hover` on the observatory card drives `rings`.
  - `viewEnter` `alternate` on the summit drives `aurora`.
- **Four panel scenes:** three kampos effects and one 2d effect, each with its own pointer and
  clock interactions.
- **At most 4 contexts held** at a time.

### 1. Holds and eased moves: one effect per move

**What happened.** The first version used a single scroll effect,
`travel: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]`, where repeated stops mean "stay". It worked, but it had
two problems:

- **Holds tied to layout:** stops are evenly spaced, so every hold took exactly as much scroll as
  every move. The runway's height had to mirror the stop count.
- **Linear moves:** values move linearly between stops, so the camera started and stopped
  abruptly. The effect eased the moves in code (`smoothstep`).

An effect's own `easing` doesn't help here. It applies to the effect's whole timeline, which is
the entire runway. Easing a single `travel` effect warps where the holds fall: ease-in-out makes
the first and last holds take more scroll and the middle ones less, while each move stays linear.

**What works.** One effect per move:

- **Its own range:** each move has its own `rangeStart` / `rangeEnd` over just its stretch of the
  runway.
- **Its own easing:** each move sets `easing: 'ease-in-out'`.
- **Clamped ends:** each move uses `fill: 'both'`, so it holds 0 before its range and 1 after.
- **Its own value name:** each move writes its own value, `leg1`…`leg4`, from 0 to 1.
- **The scene adds them up:** `travel = leg1 + leg2 + leg3 + leg4`.

Holds are now just the gaps between leg ranges, so they can be any length. The easing lives in
config, and the scene does no easing of its own. Verified in all three engines: each hold sits
exactly on its station, a quarter of the way into a move reads 0.129 (CSS `ease-in-out`), and
jumping from the top straight to the bottom lands on exactly 4.

**Why separate names.** If every leg wrote to `travel`, a fast scroll across several legs would
update them all in the same frame and the last write would win. With separate names, each leg
holds its own clamped value and the sum is always right.

**For docs and skills.** Make this the recipe for scroll paths with stops:

- One effect per move, each with its own range, easing and value name; the scene sums them.
- Range offsets for a `contain` range are `segmentIndex / segmentCount × 100%`.
- The runway's height in the HTML has to match the segment plan. Generate the offsets from the
  same station list that drives the layout.

**API idea.** A built-in way to sum or chain values (`travel: { legs: [...] }`), so scenes don't
each re-implement the sum.

### 2. Value-only effects in one interaction compete

**What happened.** The first version of the legs put all five scroll effects (`dusk` and
`leg1`–`leg4`) in one interaction. Only `leg4` ever ran. The other four effects were silently
never created, and the runway element carried a single animation.

**Why.** Within one interaction, effects that share a target compete: the last one whose media
conditions hold wins. The rule exists so that CSS effects on the same element don't fight over
the same properties. Value-only canvas effects don't touch CSS at all, but the rule still applies.

**What the example does.** It gives each scroll effect its own interaction (same key, same
trigger). Separate interactions don't compete. Effects that target a different element,
through `selector` or `key`, don't compete either.

**For docs and skills.**

- State the rule plainly: several value effects for one scene need separate interactions or
  separate targets.
- A config that drives one scene from many effects will hit this almost immediately.

**API idea.** Exempt effects that only carry `customEffect` values from competition, or have the
validator warn when effects in one interaction share a target and only the last can apply.

### 3. Sticky panels only approximately line up with holds

**What happened.** Panels are `position: sticky` inside a two-segment station block. A panel
enters during the previous move, pins while its block passes, and leaves during the next move.
That reads naturally, but the pinned stretch is the block height minus the panel height, not
exactly the hold.

**For docs and skills.** Present "panel arrives during the move, pins at the station, leaves
during the next move" as the recommended rhythm, rather than promising exact alignment.

### 4. A value does nothing until its interaction first fires

**What happened.** Lanterns glowed on the lake from the very first frame, before the lake
station's `viewEnter` effect ever ran. A scene value only exists once some interaction has sent
it, so until then each object keeps whatever its constructor set.

**What the examples do.** The world declares a starting value for every setter and applies them
all in `setup`, before the first frame.

**For docs and skills.** This is the most likely mistake in a big scene: every setter needs an
explicit initial value, applied in `setup`.

### 5. `render(values)` receives every value, every frame

**What happened.** The plugin hands `render` the scene's accumulated values on each frame, and a
running clock means a frame every animation frame. Re-applying all 13 setters each time is wasted
work. Some of them touch many objects.

**What the example does.** It keeps the last applied value per name and only calls a setter when
its value changed.

**For docs and skills.** Put the diff in the effect template, or have the plugin report what
changed (see the API ideas).

### 6. All of a scene's values share one flat namespace

**What happened.** Every interaction that targets a scene writes into the same set of names, and
nothing stops two interactions from overwriting each other's value. It only works here because
the names were chosen carefully.

**For docs and skills.** Name each setter after the interaction that owns it. A validator warning
for two interactions writing the same name to the same scene would catch accidents.

### 7. A fixed background scene always holds a context

**What happened.** The world lives in a `position: fixed` layer, so its observers always report
it as visible. It is `running` for the whole visit, and the manager can never release it.

**For docs and skills.** A fixed background scene costs one context for the whole visit. Budget
the remaining scenes with that in mind.

### 8. Effects on one scene can come from anywhere on the page

**What happened (works well).** A button (`click`), a card (`hover`), a station (`viewEnter`
once), the summit (`viewEnter` alternate) and the whole page (`pointerMove`) all drive the world,
even though none of them is the world element. Each effect targets the world element
(`key: 'world'`), so its values are dispatched from there, and the scene takes them.

**For docs and skills.** This is the headline pattern for immersive pages: one scene, with each
trigger placed on the content that motivates it.

### 9. Waiting for a heavy scene before its entrance

**What happened.** The world is ready about 2 seconds after load in headless Chromium. It builds a
260×260 terrain, around 1,800 trees, 240 crystals, about 1,000 points, and shaders. The arrival
fade must not start before it exists. Putting `$canvas: { sceneId: 'world' }` on the entrance
effect holds that interaction until setup, and Interact replays the entry. With `reveal: 0` as
the starting value, the scene stays black until then rather than popping in.

**For docs and skills.** Teach the pair together: hold the entrance with a `$canvas` reference,
and start the faded value at its hidden state.

### 10. Framing the scene next to HTML panels couples CSS and effect code

**What happened.** Panels alternate sides, so each station shifts the camera's view the opposite
way. The panel side is decided by CSS but the shift lives in the effect. On phones the panels are
centered and the shift must be off, so the effect checks for a landscape canvas, duplicating a
CSS breakpoint in JavaScript.

**For docs and skills.** Keep framing data next to the station list, and tie it to orientation
rather than to a pixel breakpoint.

---

## Part 2: across all the pages

### Contexts and browsers

#### 11. Browsers limit and evict WebGL contexts differently

**What happened.**

- **Chromium and Safari** keep 16 live WebGL contexts per page and evict past that. Chromium
  evicts the oldest; Safari evicts the least recently used. Firefox didn't evict any of 40.
- **`loseContext()`** frees a slot right away in Chromium and Firefox. In Safari a lost context
  keeps its slot until it is garbage-collected, so creating and dropping contexts made Safari
  evict contexts that were on screen.
- **Recreating a context on the same canvas** with `restoreContext()` is fragile everywhere: the
  `webglcontextlost` event must be `preventDefault()`-ed, the restore only works one task later,
  and `getExtension()` returns null while the context is lost.

**What the package does.** It never relies on lose/restore. Released canvases go into a pool with
their contexts and are remounted for the next scene of the same type, so no more than
`maxContexts` contexts ever exist.

**For docs and skills.** Explain why the manager reuses contexts instead of recreating them, so
nobody "fixes" it back. State the per-browser numbers.

#### 12. More visible scenes than contexts means some visible scenes stay blank

**What happened.** A gallery with 12 visible tiles and a limit of 8 left four visible tiles
without a context. That is correct behavior, but it contradicted the page's own copy. The fix was
layout: two columns, so at most six tiles are on screen at once.

**For docs and skills.** Size layouts so the number of scenes on screen stays under the limit.
State plainly that the limit counts visible scenes too.

#### 13. Mixing context types splits the pool

**What happened.** kampos scenes use `webgl`, three.js needs `webgl2`, and 2d scenes use `2d`.
Pooled contexts are only reused for the same type and attributes. On a page that mixes types, a
scene of a new type may force the manager to discard a pooled context of another type.

**For docs and skills.** Prefer one context type per page. When mixing, expect fewer reusable
contexts.

#### 14. Other code on the page can take the browser's budget

**What happened.** With other code holding WebGL contexts, the browser evicted the manager's
contexts. Counting that as a failure would eventually lock scenes out, and simply recreating
the context would loop. The manager lowers its own limit to the number of contexts the browser
left it, and doesn't count the eviction as a failure.

**For docs and skills.** `maxContexts` is a ceiling, not a guarantee. Third-party WebGL on the
page reduces it.

### Driving effects with Interact

#### 15. Custom effects and finished or seeked animations

**What happened.** Motion's `CustomAnimation` (which runs every `customEffect`) had three bugs
that broke canvas scenes. All three are fixed on the branch:

- **Fill lost on finish:** in Firefox, WebKit and Safari, a finished animation with no keyframes
  is auto-removed, which cancelled the custom effect and dropped its `fill`.
- **No scrubbing in Firefox:** Firefox has no `ViewTimeline`, and the scroll fallback sets
  `currentTime` without ever calling the custom effect.
- **Wrong scroll range:** `rangeStart` / `rangeEnd` were set on the wrapper instead of the inner
  animation, so scroll ranges were ignored.

**For docs and skills.** Any change to custom effects must be tested in Firefox and Safari, not
only Chromium.

#### 16. Continuous animation needs a finite clock

**What happened.** `duration: Infinity` doesn't work for a custom effect, because its progress
stays 0. Clocks are long linear effects instead (`duration: 600000`, `time: [0, 600]`), which
reach their end after ten minutes.

**For docs and skills.** Document the clock recipe and its ceiling.

#### 17. A paused animation sends nothing

**What happened.** When an Interact state effect pauses, the custom effect simply stops being
called, so a scene can't tell "paused" from "nothing changed". Scenes therefore render only when
a value changes. A scene that shows video then freezes unless something keeps sending values. The
examples add an unbound "frame" clock purely to keep video frames flowing.

**For docs and skills.** Explain the render-on-change model up front. Show the frame-clock recipe
for video sources.

#### 18. Pointer custom effects need the `CustomMouse` preset

**What happened.** `pointerMove` with a `customEffect` only works once `CustomMouse` from
`@wix/motion-presets` is registered (`Interact.registerEffects({ CustomMouse })`). Without it
nothing happens and nothing says why.

**For docs and skills.** Make the registration part of the plugin's setup instructions.

**API idea.** Have the canvas plugin register what it needs, or have Interact warn when a pointer
custom effect has no preset.

#### 19. Validator rules written for CSS effects

**What happened.** Two validator rules fire on canvas configs:

- `SAME_ELEMENT_RETRIGGER` requires a separate target for `viewEnter` with `state` or
  `alternate`. So every clock needs `selector: '.media'`, even though a value can't move its
  element out of view.
- `RECOMMENDED_FILL_BOTH` asks for `fill: 'both'` on scrubbed and state effects. That one is
  right for scene values too, because without it a value can snap back.

**For docs and skills.** Explain which rule matters for scenes and why. Include
`selector: '.media'` and `fill: 'both'` in every template.

#### 20. Async plugins and cleanup

**What happened.** Interact only registers an async plugin's cleanup once its promise settles. If
the declaring `$canvas` waited for the scene to be ready, a scene that never became ready would
leak its observers. That is why declaring a scene is synchronous, and waiting is a separate
`$canvas: { sceneId }` reference on an effect.

**For docs and skills.** Explain the two forms of `$canvas` and when to use each.

### Effects and libraries

#### 21. Media must load before setup, and Safari loads lazily

**What happened.** Video-backed effects wait for `loadeddata` in `setup`. In Safari, videos
outside the viewport load lazily, so setup takes up to about 350 ms after a scene scrolls near.
Cross-origin media needs `crossOrigin = 'anonymous'` and CORS headers, or WebGL refuses it as a
texture.

**For docs and skills.** Budget for setup latency (the prepare margin exists for this). Set
`crossOrigin` before `src` for any media used as a texture.

#### 22. Rendering libraries bring their own context handling

**What happened.**

- **kampos** calls `getContext` itself. It gets the context the manager created (the first call's
  attributes win), and on context loss it replaces the canvas with a clone.
- **three.js** needs the context passed in, needs WebGL2, and needs `resetState()` on a reused
  context.

An adapter has to destroy the library's instance before the manager releases the context, or the
library fights the manager.

**For docs and skills.** For each supported library, give an adapter template that:

- declares the context type and attributes the library expects,
- hands over the canvas or context,
- resets state on reuse,
- destroys the library instance in `destroy`.

#### 23. Pixel ratio and resizing are the effect's job

**What happened.** The plugin sizes the canvas once, when it is mounted, at the full
`devicePixelRatio`, and never follows later window resizes. A full-screen three.js scene at 2× is
heavy, so the world caps its pixel ratio and runs its own `ResizeObserver`.

**API idea.** A `maxPixelRatio` on the scene declaration, plus plugin-driven resizes that call the
effect and then render.

#### 24. Plugin values cross the Interact boundary as DOM events

**What happened (by design).** Interact sends value stops as an `interact:customeffect` event from
the effect's target, and the plugin listens on the element that declares the scene, taking the
values of targets that are the scene's container or contain it. This keeps Interact free of canvas
code, and it works from shadow roots because the event is `composed`. Scene ids are still global
to the page, for waiting on a scene and for the context manager: two scenes with the same id
collide, and the later registration replaces the earlier one.

**For docs and skills.** Scene ids must be unique per page. For repeated components, derive the id
from the instance.

### Testing and tooling

#### 25. Test values, then look at pixels

**What happened.** Value checks prove the wiring: record `interact:customeffect` events in an init script,
and read scene states from the manager. They can't prove an effect is visible. A shader trail
that worked by every value check was invisible in screenshots, because its effect was too subtle
on bright footage. Both checks are needed.

**For docs and skills.** Ship a small value-recording helper. Pair it with one screenshot per
scene.

#### 26. Playwright WebKit is not Safari

**What happened.**

- **Context eviction:** WebKit under Playwright and real Safari evicted contexts differently, and
  only real Safari showed the true behavior.
- **Automation quirks:** automated Safari opens at a different window size unless one is set,
  times out long async scripts, and throttles in-page timers. Each of these once made a correct
  page look broken.

**For docs and skills.** Verify context-heavy pages in real Safari (`safaridriver`). Set an
explicit window size, and drive scrolling step by step from the test rather than in a long
in-page loop.

#### 27. Test pages must be in standards mode

**What happened.** A page fragment served without `<!doctype html>` ran in quirks mode. There
`documentElement.clientHeight` is the document height, so Firefox's scroll fallback computed
progress from the wrong height and scrubbing looked broken.

**For docs and skills.** Every example and test page starts with `<!doctype html>`.

#### 28. Example dependencies

**What happened.** kampos and three.js aren't dependencies of the package, and while building,
the npm registry couldn't be reached to add them. The examples load both from jsdelivr at pinned
versions, with environment variables for local copies, and stream the demo videos from the kampos
repository at a pinned commit. Without real types, `three` uses a module shim, and its type
positions are written as `InstanceType<typeof THREE.X>`.

**For docs and skills.** When the docs show a library integration, list its type package (for
example `@types/three`) next to it.

---

## API ideas

| Idea                                                         | Removes                      |
| ------------------------------------------------------------ | ---------------------------- |
| Exempt value-only effects from competition, or warn          | silently dropped effects (2) |
| Built-in sum or chain of values                              | per-scene leg sums (1)       |
| Initial values on the scene declaration or the effect        | wrong first frames (4, 9)    |
| `render(values, changed)`                                    | per-effect diffing (5)       |
| Warn on two interactions writing one name to a scene         | silent overwrites (6)        |
| Elapsed-time value source                                    | ten-minute clocks (16)       |
| Register `CustomMouse` with the plugin, or warn when missing | silent pointer effects (18)  |
| Skip `SAME_ELEMENT_RETRIGGER` for value-only effects         | extra selectors (19)         |
| `maxPixelRatio` and plugin-driven resize                     | per-effect sizing (23)       |
