# Verifying

Screenshots are not enough. What breaks these examples is numeric — an object that drifts off
centre as the frame changes shape, chrome that scales when it should not, a rule silently lost
in a refactor, the wrong shape filled. **Do not hand-roll a harness; there is one.**

```bash
node .claude/skills/visual-example-design/assets/vx-verify.mjs "visual-examples/<file>.html" --click
```

Zero dependencies — it drives your real Chrome over CDP via Node's global `WebSocket`. It
runs 493×493, 1435×511, 2400×500 and 500×800 by default and asserts:

- the object is **dead-centre** (±1px) and never overflows the frame
- `--vx-u0` resolves to `min(1vw, 1vh)`, and **type size and dot pitch track it only**
- plate type is still `uppercase`, and left/right edge insets mirror
- the dot field stretches to the frame
- `overflow` is not `hidden`
- the console is clean
- with `--click`, a **real** `Input.dispatchMouseEvent` changes the object's paint

Useful flags:

| | |
|---|---|
| `--object <sel>` | the object's root, when it is not `.vx-stage`. Better: mark it `data-vx-object` in the markup and the harness finds it. |
| `data-vx-extent` | markup, not a flag. Two boxes answer two different questions: **centring** is about the object's frame, which may be deliberately larger than the viewport with its content inset; **fitting** is about what actually paints. Mark the painted content with this when the two differ — the viewEnter stage is 115% of the frame with the triangles inside it, and without this the fit check reads a legitimate design as an overflow. |
| `--shapes WxH,…` | override the frame shapes |
| `--baseline f` / `--diff f` | record geometry, then diff after a change |
| `--poses f` | check the example against the **design** — see below |
| `--json` | machine-readable |

## Checking the example against the design

The checks above cover the frame and its chrome. They do not check whether the example
reproduces the *design*, which is where the real errors are. For an example built from
designed keyframes, write a sidecar `visual-examples/<example>.baseline.json` and run:

```bash
node …/vx-verify.mjs "visual-examples/<example>.html" --poses "visual-examples/<example>.baseline.json"
```

It adds two checks per keyframe:

- **pose fidelity** — scrub to `progress = i/(n−1)` and assert every item sits on the design's
  coordinates for keyframe `i`. This also proves the scroll range maps onto 0…1 the way the
  example assumes, so it subsumes a separate range test.
- **paint** — compare the rendered gold mask against the design's. Geometry cannot see the
  wrong shape filled, a lost stroke, or a z-order swap. Build the mask once with
  **`assets/vx-refmask.mjs`** from the Figma renders, then **throw the PNGs away** — it stores
  RLE runs over a row band, 56KB against 490KB of PNG, and regenerates if the design changes.
  Exclude bands that are *meant* to differ: re-worded labels, and the host control panel.

Take the `poses.frames` array **out of the example itself** when generating the sidecar rather
than re-typing it, so the two cannot drift apart.

### Pose fidelity for a KEYFRAME animation — seek, do not sample

`--poses` scrubs, so it only fits a `viewProgress` example. A time-driven animation can be checked
just as exactly, and in a one-off probe rather than the harness: pause every animation and **set
`currentTime` yourself**, then measure.

```js
for (const a of document.getAnimations()) { a.pause(); a.currentTime = offset * CYCLE; }
```

Sampling by wall clock cannot do this — 10ms of jitter is tens of pixels on a fast move, which is
why an earlier probe's "five sheets in the air" check kept flickering. Seeking removed the jitter
entirely: the hover `state` bloom came back within **0.249px on all eleven keyframes**, and the
residual error turned out to be a ~1ms seek rounding rather than anything geometric.

Fit a shape to the result rather than comparing coordinate by coordinate where the design has one:
that bloom's fourteen sheets were checked by least-squares circle per keyframe (centre, radius,
worst residual), which is three numbers instead of twenty-eight and states the design's actual rule.

`knownDeviations` names frames the design is inconsistent about, so a low score there reads as
expected instead of as a regression. It is not a way to silence a failure — every entry needs a
reason, and the designer needs to know about it.

Two things it deliberately does not decide for you. **Drift is not automatically a
failure** — an intended change shows up in `--diff` too; read the list. And it cannot check
*behaviour*, only that something moved.

**Before restyling, write a baseline.** `--baseline` then `--diff` is what catches the quiet
losses — the `text-transform: uppercase` that lived in a rule I deleted, which showed up
only as a label going 163px → 133px wide.

## Holding a built frame against a designed one, and checking a spring

`--poses` scrubs a timeline, so it does not reach an example driven by hover or click. For those,
**freeze the clock rather than waiting on it**:

```js
document.getAnimations().forEach((a) => { a.pause(); a.currentTime = T; });
```

An exact `T`, no timing race, and the built frame can be screenshotted and held against the
designed one directly. A fixed `wait()` samples a random point instead and tells you nothing. This
is what showed `hover-layers` was on the wrong easing — its t = 400ms frame was visibly ahead of
the storyboard's second state.

The same loop, stepped across the whole timeline, is the only way to check a **spring**:

- **Sample every gap an overrun could close** — each element's `getBoundingClientRect` against its
  neighbours' — and report the *minimum* over ~80 steps with the time it occurred. `hover-layers`
  runs eight such gaps and holds a 2.8px floor. Peak overshoot happens between any two frames you
  would think to look at, so eyeballing it is not a check.
- **Derive the amplitude from the measured headroom**, then confirm; do not confirm by eye and
  call it derived.
- **Read the completion order off the running animation**, not off the config — the first sample at
  which each part stops changing. That is what proves "the toggle lands first, the card second to
  last" rather than asserting it.

Both are ~40 lines of CDP over the same launch the harness already does. Worth writing per example
until enough of them need it to justify a flag.

## What the harness cannot check

- **Mode behaviour across repeated clicks.** See *Switching mode safely* — this is where
  the worst class of bug lives, and it only appears when you arrive at a mode by *clicking
  a tab*, never by deep-linking.
- **The path between keyframes.** `--poses` samples *at* the poses. Proven by negative test:
  skewing the segment easing leaves every pose exact, because any sane easing still maps
  0 → 0. So chords instead of arcs, a stutter, or an element taking the long way round all
  pass. **This is the gap that matters most** — the interpolation is the animation.
- **Whether the motion reads.** Whether a reader can tell what the library is doing is a
  judgement call. Look at it.

**Measurements settle before they are taken.** An example with a `viewEnter` trigger starts
animating the moment it loads, so a fixed delay samples it at a random point mid-flight — and
`SNAP` overshoots past its end value. That inflated one composition's measured extent by 10px
and read as an overflow when the geometry was exact. The harness now polls until nothing
finite is still running, with a ceiling so an infinite `state` loop cannot hang it. If you
write your own probe, do the same.

A negative test that fails to fail is telling you the *test* is wrong. When `--poses` was
first written, "shift the origin by 2px" looked like a good regression and reported 0.00px —
because the origin is used to convert both to polar and back, so it cancels. Perturb a
*coordinate*, not a parameter that round-trips.

## Two traps when probing a wheel or scroll gesture

Both cost real time on `named-effects-ui`, and neither announces itself.

**Drive the wheel with TRACKPAD deltas, not just mouse notches.** They are different orders of
magnitude — ~120px every ~230ms against ~9px every ~16ms — and code that hands a raw delta to
anything distance-shaped will behave completely differently on each. Measured: the scroll
family stepped through all nineteen presets perfectly on 120px notches and **deadlocked on the
first one for ever** on 9px deltas, because a notch happened to be worth one slot of rail and a
trackpad delta was worth a twelfth of one. A mouse-only probe reports a clean pass on a feature
that is unusable on every laptop. Run both; the trackpad case is the one that finds bugs.

**`Page.navigate` to a URL that differs only in the hash does NOT reload the document.** These
examples read their hash once, at load (a `hashchange` listener would fight the scroll handler),
so a probe that walks `#scroll/a` → `#scroll/b` → `#scroll/c` in one tab is measuring the FIRST
one three times. It fails silently and looks like a pass — a 19-preset sweep came back with
nineteen byte-identical rows, which is the tell. Navigate to `about:blank` first, or give each
load a unique query (`?t=<n>#…`).
