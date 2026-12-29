# Preset catalog (@wix/motion-presets)

The production presets, by category, with parameters and defaults — plus an
accessibility risk guide and an "atmosphere → preset" selection map. A preset is
referenced as `namedEffect: { type: 'Name', ...params }`. The `type` string must
exactly match a name below (PascalCase). Register presets before use:

```ts
// Preferred in bundled apps (Vite/Webpack/Next): import only the presets you use,
// so the bundler tree-shakes the rest out.
import { FadeIn, ParallaxScroll, Tilt3DMouse } from '@wix/motion-presets';
Interact.registerEffects({ FadeIn, ParallaxScroll, Tilt3DMouse });

// Convenient for quick-start / CDN / when you use many presets (no tree-shaking benefit there):
import * as presets from '@wix/motion-presets';
Interact.registerEffects(presets);
```

Default to the selective form in bundled apps; reach for `import *` only for
CDN/quick-start or when you genuinely use most of the catalog.

**No bundler:** `@wix/motion-presets/browser` is a self-contained ES module with
`@wix/motion` inlined, so it loads straight from a CDN without an import map:

```js
const presets =
  await import('https://cdn.jsdelivr.net/npm/@wix/motion-presets@1/dist/browser/motion-presets.js');
Interact.registerEffects(presets);
```

With a bundler, keep importing from `@wix/motion-presets`.

## Two parameter layers (don't confuse them)

- **Animation options** go on the **effect** (outside `namedEffect`): `duration`, `delay`, `easing`, `iterations`, `alternate`, `fill`, `reversed`; for scroll add `rangeStart`/`rangeEnd`, `transition*`.
- **Preset parameters** go **inside `namedEffect`**: the per-preset knobs below (`from`, `direction`, `travel`, `blur`, …).

**If you don't know a param's name/type, omit it — defaults apply.** Guessing
produces silently-wrong output. Never invent a `type`.

## Hard exclusions

- **Never emit `DVD`** — it exists in the TypeScript types but is _not_ registered, so it warns and no-ops at runtime.
- **Never emit `Bg*` or `ImageParallax`** (the "background-scroll" category: `BgCloseUp`, `BgFade`, `BgFadeBack`, `BgFake3D`, `BgPan`, `BgParallax`, `BgPullBack`, `BgReveal`, `BgRotate`, `BgSkew`, `BgZoom`, `ImageParallax`). They are **experimental, not production-ready** — the source and docs explicitly forbid using them, even though they're importable. For a background-parallax look, use the public **`ParallaxScroll`** on the image element with `viewProgress`.

## Conventions

- **Suffix encodes category:** `…In` = entrance, `…Scroll` = scroll, `…Mouse` = mouse, **no suffix** = ongoing.
- **`from` / `direction` / `pivot` are overloaded** — the accepted set depends on the preset (cardinal `top/right/bottom/left`, `+back`, two-sided `left/right`, corners, 8-way, 9-way, axis `horizontal/vertical`, rotation `clockwise/counter-clockwise`, or a `0–360` number). Use the value set listed per preset.
- **Entrances use `from` — the edge the element comes _from_**, not where
  it heads. `from: 'bottom'` starts the element **below** its resting place and
  drifts it **upward** into position; `'left'` starts it to the left and moves it
  right. So the everyday "fade **up** into place" is `from: 'bottom'` — picking
  `'top'` gives you the opposite, a downward drift. `pivot` names the fixed edge or
  corner an entrance rotates around (`FoldIn`, `TurnIn`).
- **The clip-based entrances anchor their mask differently from each other** — don't
  assume the movement rule carries over. `RevealIn` uncovers **from** the named edge
  (`'left'` → the mask opens at the left edge and sweeps right). `SlideIn` is the
  opposite: with `'left'` the content translates in from the left while its mask opens
  from the **right** edge, which is what makes it read as sliding out from behind a
  fixed edge rather than being wiped on. If the exact reveal geometry matters, check
  the emitted `--motion-clip-start` polygon rather than reasoning from the name.
- **Angle convention** (numeric angles): entrances (`GlideIn`, `ExpandIn` `from`) use the CSS convention — `0° = right`, increasing **clockwise** → `90° = bottom`, `180° = left`, `270° = top`; the angle points at the edge it enters from. Other presets: `0° = right`, increasing **counter-clockwise** → `90° = top`.
- **Distances** use `{ value, unit }` with unit ∈ `px | em | rem | vh | vw | vmin | vmax | percentage`. Strings like `'120px'` also parse. Entrance movement lengths are `travel`.

---

## Entrance — for `viewEnter` (time-based)

`triggerType: 'once'` for the classic entrance. Default easing is per-preset; `FadeIn`,
`FloatIn`, `CurveIn` and `BounceIn` use a fixed easing and ignore the effect's `easing`.
For a slide with no fade, use `GlideIn` — `SlideIn` also fades.

In a staggered sequence, give `SpinIn` a `scale` above `0` (e.g. `0.1`). Its fade lasts
`duration × scale`, so at the default `0`, with `generate()`'s CSS on the page, every
target after the first stays invisible. The validator doesn't catch this.

For per-char or per-word text entrances, use the `$splitText` plugin to split
text into spans, then stagger them with a sequence — see `plugins.md`.

| Preset       | Params (default)                                                                             | Look                                    |
| :----------- | :------------------------------------------------------------------------------------------- | :-------------------------------------- |
| `FadeIn`     | —                                                                                            | transparent → opaque                    |
| `GlideIn`    | `from` 0–360 \| cardinal (`180`/left), `travel` (`{100,'percentage'}`)                       | glides in from off-screen — **no fade** |
| `SlideIn`    | `from` cardinal (`'left'`), `start` 0–1 (`0`)                                                | slides in behind a clip mask + fade     |
| `FloatIn`    | `from` cardinal (`'left'`)                                                                   | gentle drift + fade                     |
| `RevealIn`   | `from` cardinal (`'left'`)                                                                   | clip-path reveal from an edge           |
| `ExpandIn`   | `scale` 0–1 (`0`), `from` number\|cardinal (`270`/top), `travel` (`{120,'percentage'}`)      | expands from a point + fade             |
| `BlurIn`     | `blur` px (`6`)                                                                              | blurred → sharp + fade                  |
| `FlipIn`     | `direction` `horizontal\|vertical` (`'vertical'`), `angle` deg (`90`), `perspective` (`800`) | 3D flip into place                      |
| `ArcIn`      | `from` cardinal (`'right'`), `depth` (`{100,'px'}`), `perspective` (`800`)                   | swings in along a 3D arc                |
| `ShuttersIn` | `from` cardinal (`'left'`), `shutters` (`12`), `staggered` (`true`)                          | shutter strips open — **no fade**       |
| `CurveIn`    | `from` cardinal (`'right'`), `depth` (`{900,'px'}`), `perspective` (`200`)                   | 180° swing arc                          |
| `DropIn`     | `scale` ≥1 (`1.6`)                                                                           | shrinks from larger to natural size     |
| `FoldIn`     | `pivot` cardinal (`'top'`), `angle` deg (`-90`), `perspective` (`800`)                       | unfolds at a hinged edge                |
| `ShapeIn`    | `shape` `circle\|ellipse\|rectangle\|diamond\|window` (`'rectangle'`)                        | expanding clip-path shape               |
| `TiltIn`     | `from` `left\|right` (`'left'`), `depth` (`{100,'px'}`), `perspective` (`800`)               | 3D tilt + clip reveal                   |
| `WinkIn`     | `direction` `horizontal\|vertical` (`'horizontal'`)                                          | expands from the center axis            |
| `SpinIn`     | `spins` (`0.5`), `direction` `clockwise\|counter-clockwise` (`'clockwise'`), `scale` (`0`)   | spins + scales in                       |
| `TurnIn`     | `pivot` corner (`'top-left'`)                                                                | rotates around a corner pivot           |
| `BounceIn`   | `from` cardinal\|`back` (`'bottom'`), `travel` (`{50,'px'}`), `perspective` (`800`)          | elastic bounce in                       |

---

## Scroll — for `viewProgress` (ViewTimeline)

**All share `range: 'in' | 'out' | 'continuous'`** (in = animate in on enter, out =
animate out on exit, continuous = pass through idle across the full range; prefer
`'continuous'`) — **except `ParallaxScroll`**. Use `fill: 'both'`.

> **Two different "range"s — don't confuse them.** The `range` above is a **preset
> option** that lives _inside_ `namedEffect` (e.g. `namedEffect: { type: 'FadeScroll',
range: 'continuous' }`). It is unrelated to the effect-level **`rangeStart`/
> `rangeEnd`** (the ViewTimeline scroll _window_, a `RangeOffset` — see
> `config-schema.md`). Every `viewProgress` effect — including `ParallaxScroll` —
> still takes `rangeStart`/`rangeEnd` to define its scroll window; `ParallaxScroll`
> just doesn't accept the `range` _option_ (it uses `speed` and `center`).

| Preset           | Params (default)                                                                                                                                                  |
| :--------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FadeScroll`     | `opacity` (`0`), `range` (`'in'`)                                                                                                                                 |
| `RevealScroll`   | `direction` cardinal (`'bottom'`), `range` (`'in'`)                                                                                                               |
| `ParallaxScroll` | `speed` (`0.7159`, 1 = moves with the page), `center` 0–1 (`0.5`) — **no `range`**                                                                                |
| `MoveScroll`     | `direction` deg it moves towards (`-60`), `travel` (`{400,'px'}`), `range` (`'in'`)                                                                               |
| `SlideScroll`    | `direction` cardinal it moves towards (`'top'`), `range` (`'in'`)                                                                                                 |
| `GrowScroll`     | `pivot` 9-way (`'center'`), `scale` (`0.25`; out goes to `1/scale`), `speed` (`1`), `range` (`'in'`)                                                              |
| `ShrinkScroll`   | `pivot` 9-way (`'center'`), `scale` (`1.2`; out goes to `1/scale`), `speed` (`1`), `range` (`'in'`)                                                               |
| `TiltScroll`     | `direction` `clockwise\|counter-clockwise` (`'counter-clockwise'`), `speed` (`1`), `perspective` (`400`), `range` (`'in'`)                                        |
| `PanScroll`      | `direction` `left\|right` it moves towards (`'right'`), `distance` (`{400,'px'}`), `startFromOffScreen` (`true`), `range` (`'in'`)                                |
| `BlurScroll`     | `blur` (`6`), `range` (`'in'`)                                                                                                                                    |
| `FlipScroll`     | `direction` `vertical\|horizontal` (`'horizontal'`), `angle` deg (`240`), `perspective` (`800`), `range` (`'continuous'`)                                         |
| `SpinScroll`     | `direction` `clockwise\|counter-clockwise` (`'clockwise'`), `spins` (`0.15`), `scale` (`1`), `range` (`'in'`)                                                     |
| `ArcScroll`      | `direction` `vertical\|horizontal` (`'horizontal'`), `perspective` (`500`), `range` (`'in'`)                                                                      |
| `ShapeScroll`    | `shape` (`'circle'`), `start` 0–1 (`0.667`), `range` (`'in'`)                                                                                                     |
| `ShuttersScroll` | `direction` cardinal (`'right'`), `shutters` (`12`), `staggered` (`true`), `range` (`'in'`)                                                                       |
| `SkewPanScroll`  | `direction` `left\|right` it moves towards (`'left'`), `skew` deg (`10`), `range` (`'in'`)                                                                        |
| `Spin3dScroll`   | `angle` deg (`100`), `speed` (`1`), `perspective` (`1000`), `range` (`'in'`)                                                                                      |
| `StretchScroll`  | `stretch` -1–1 (`0.6`), `range` (`'out'`)                                                                                                                         |
| `TurnScroll`     | `direction` `left\|right` it moves towards (`'left'`), `spin` `clockwise\|counter-clockwise` (`'clockwise'`), `angle` deg (`45`), `scale` (`1`), `range` (`'in'`) |

---

## Ongoing — continuous loops, any trigger

Run with `iterations: Infinity` (or large) for a perpetual loop, or attach to a
trigger. **All accept `iterationDelay`** (ms, default `0`) inside `namedEffect` — an
idle pause appended after each cycle.

| Preset    | Params (default)                                                                                         |
| :-------- | :------------------------------------------------------------------------------------------------------- |
| `Pulse`   | `scale` (`0.93`)                                                                                         |
| `Spin`    | `direction` `clockwise\|counter-clockwise` (`'clockwise'`)                                               |
| `Breathe` | `direction` `vertical\|horizontal\|center` (`'vertical'`), `travel` (`{25,'px'}`), `perspective` (`800`) |
| `Bounce`  | `travel` (`{49,'px'}`)                                                                                   |
| `Wiggle`  | `angle` deg (`25`), `travel` (`{25,'px'}`)                                                               |
| `Flash`   | — (only `iterationDelay`)                                                                                |
| `Flip`    | `direction` `vertical\|horizontal` (`'horizontal'`), `perspective` (`800`)                               |
| `Fold`    | `pivot` cardinal (`'top'`), `angle` deg (`15`), `perspective` (`800`)                                    |
| `Jello`   | `skew` deg (`12.25`)                                                                                     |
| `Poke`    | `direction` cardinal (`'right'`), `travel` (`{62.5,'px'}`)                                               |
| `Rubber`  | `stretch` ±0.64 (`0.08`)                                                                                 |
| `Swing`   | `pivot` cardinal (`'top'`), `angle` deg (`20`)                                                           |
| `Cross`   | `direction` 8-way (`'right'`)                                                                            |

---

## Mouse — for `pointerMove`

Cursor-position-driven transforms (`x:0.5, y:0.5` = center). **All share `inverted`
boolean (`false`)**; where present, `direction` ∈ `both | horizontal | vertical`
(default `'both'`). Use a scrub effect with `fill:'both'` and **no**
`rangeStart`/`rangeEnd` (those are `viewProgress`-only; the pointer drives progress);
gate with a `(hover: hover)` condition.

| Preset         | Params (default)                                                                                                  |
| :------------- | :---------------------------------------------------------------------------------------------------------------- |
| `TrackMouse`   | `travel` (`{200,'px'}`), `direction` (`'both'`) — element follows the cursor                                      |
| `Tilt3DMouse`  | `angle` deg (`5`), `perspective` (`800`) — 3D tilt toward cursor                                                  |
| `Track3DMouse` | `travel` (`{200,'px'}`), `angle` deg (`5`), `perspective` (`800`), `direction` (`'both'`)                         |
| `SwivelMouse`  | `angle` deg (`5`), `perspective` (`800`), `pivot` (`'center-horizontal'`)                                         |
| `AiryMouse`    | `travel` (`{200,'px'}`), `angle` deg (`30`), `direction` (`'both'`)                                               |
| `ScaleMouse`   | `travel` (`{80,'px'}`), `scale` (`1.4`), `direction` (`'both'`)                                                   |
| `BlurMouse`    | `travel` (`{80,'px'}`), `angle` deg (`5`), `scale` (`0.3`), `blur` px at corners (`16.57`), `perspective` (`600`) |
| `SkewMouse`    | `travel` (`{200,'px'}`), `angle` deg (`25`), `direction` (`'both'`)                                               |
| `BlobMouse`    | `travel` (`{200,'px'}`), `scale` (`1.4`)                                                                          |
| `BounceMouse`  | `travel` (`{80,'px'}`), `direction` (`'both'`) — elastic follow                                                   |
| `SpinMouse`    | `direction` (`'both'`)                                                                                            |

> Advanced: `CustomMouse` is a 12th mouse export — a programmatic escape hatch that
> needs a `customEffect(target, progress)` callback you supply. Not config-only; use
> only when no preset fits.

---

## Choosing a preset — atmosphere guide

When the user describes a _feel_ rather than a named effect, map it:

| Atmosphere            | Entrance                                    | Scroll                                           | Ongoing                     |
| :-------------------- | :------------------------------------------ | :----------------------------------------------- | :-------------------------- |
| Playful / energetic   | `BounceIn`, `SpinIn`                        | `SpinScroll`, `GrowScroll`                       | `Bounce`, `Jello`, `Wiggle` |
| Elegant / refined     | `FadeIn`, `FloatIn`, `RevealIn`             | `FadeScroll`, `RevealScroll`                     | `Breathe`, `Pulse` (subtle) |
| Bold / dramatic       | `FlipIn`, `ArcIn`, `CurveIn`                | `FlipScroll`, `ArcScroll`, `Spin3dScroll`        | `Flip`, `Swing`             |
| Soft / calm           | `FadeIn`, `BlurIn`, `FloatIn`               | `BlurScroll`, `FadeScroll`                       | `Breathe`                   |
| Modern / clean        | `SlideIn`, `GlideIn`                        | `SlideScroll`, `MoveScroll`, `ParallaxScroll`    | `Pulse`                     |
| Creative / unexpected | `ShuttersIn`, `ShapeIn`, `WinkIn`, `TurnIn` | `ShuttersScroll`, `ShapeScroll`, `SkewPanScroll` | `Cross`, `Fold`             |

"Give me the scroll version of X" — same root name with the `Scroll` suffix where
one exists (`FadeIn`↔`FadeScroll`, `SlideIn`↔`SlideScroll`, `RevealIn`↔`RevealScroll`,
`FlipIn`↔`FlipScroll`, `SpinIn`↔`SpinScroll`, `ArcIn`↔`ArcScroll`, `ShapeIn`↔`ShapeScroll`,
`ShuttersIn`↔`ShuttersScroll`).

---

## Accessibility & reduced motion

Every `@wix/interact` effect follows a `reducedMotionPolicy` when the user prefers
reduced motion. The default, `'collapse'`, already covers most presets: finite
entrances jump to their end state; looping (ongoing), scroll and mouse effects are
dropped; sequence staggers collapse. Set the policy on an effect, sequence or
interaction (most specific wins), or per instance via `Interact.setup()` /
`Interact.create()` — never on the config root. Full semantics: "Reduced motion" in
`config-schema.md`.

Go beyond the default **only when the user asks** for "accessible" / "reduced-motion
safe" / "subtle" / "tone it down", or when a high-motion preset deserves a gentler
swap — don't limit creativity by default.

- **High-risk** (spin/bounce/flash/3D/large parallax): `SpinIn`, `Spin`, `SpinScroll`, `Spin3dScroll`, `BounceIn`, `Bounce`, `ArcIn`, `ArcScroll`, `FlipIn`, `FlipScroll`, `Tilt3DMouse`, `Flash`, `Jello`, `Wiggle`.
- **Safe**: `FadeIn`, `FadeScroll`, `BlurIn`, `BlurScroll`, `Pulse` (subtle), `Breathe`, `SlideIn`/`GlideIn` (subtle).

| Original                                          | `reducedMotionPolicy`                                                               |
| :------------------------------------------------ | :---------------------------------------------------------------------------------- |
| `BounceIn`, `SpinIn`, `ArcIn`, `FlipIn`, `TurnIn` | The effectId of a `FadeIn` effect (same kind: time)                                 |
| `Spin`, `Bounce`, `Wiggle` (looping)              | Default `'collapse'` — looping effects are dropped                                  |
| `Flash`                                           | Default `'collapse'`; if kept with `'ignore'`, stay under 3 flashes a second        |
| `ParallaxScroll`, other `*Scroll`                 | Default `'collapse'` — scroll effects are dropped; or swap in a `FadeScroll` effect |
| Mouse presets                                     | Default `'collapse'` — pointer effects are dropped                                  |

Swap pattern — one interaction, the policy picks the gentler effect:

```ts
{ interactions: [
    { key: 'hero', trigger: 'viewEnter', effects: [{ effectId: 'spin-in', reducedMotionPolicy: 'fade-in' }] },
  ],
  effects: {
    'spin-in': { duration: 800, fill: 'backwards', namedEffect: { type: 'SpinIn' }, triggerType: 'once' },
    'fade-in': { duration: 400, fill: 'backwards', namedEffect: { type: 'FadeIn' }, triggerType: 'once' },
  } }
```

Do **not** duplicate interactions behind `(prefers-reduced-motion: …)` media
conditions to swap presets — the policy does it. A fallback gated manually behind
`(prefers-reduced-motion: reduce)` collapses too (scroll/mouse ones are dropped)
unless it sets `reducedMotionPolicy: 'ignore'`. Media conditions remain for other
gates (viewport size, `(hover: hover)`).

## Duration guidance

Functional UI feedback < 500ms · decorative entrances up to ~1200ms · hero / showcase
moments up to ~2000ms. Don't combine two presets that touch the same CSS property
(e.g. two `transform` effects) on one element — prefer nested wrapper elements, and
remember later effects override earlier on shared properties.

## Placement rules

- Don't put entrance presets (anything starting at opacity 0) on first-fold `<h1>` / above-the-fold hero text — it's invisible on load.
- No scroll-in animations in the first fold (nothing has scrolled yet) and no scroll-out animations in the last fold (can't scroll past).
