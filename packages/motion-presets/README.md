<!-- AI: full docs index at https://wix.github.io/interact/llms.txt -->

# @wix/motion-presets

Ready-made animation presets for @wix/motion — entrance, scroll, pointer, loop, and background effects.

[![npm version](https://img.shields.io/npm/v/@wix/motion-presets.svg)](https://www.npmjs.com/package/@wix/motion-presets)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@wix/motion-presets)](https://bundlephobia.com/package/@wix/motion-presets)
[![license](https://img.shields.io/npm/l/@wix/motion-presets.svg)](https://github.com/wix/interact/blob/master/LICENSE)

## What's Included

75 exported animation presets across 5 categories:

| Category                                             | Count | Description                                      |
| ---------------------------------------------------- | ----- | ------------------------------------------------ |
| [Entrance](#entrance)                                | 19    | Play once when an element enters the viewport    |
| [Scroll](#scroll)                                    | 19    | Progress tied to the element's scroll position   |
| [Ongoing](#ongoing)                                  | 13    | Continuous looping animations                    |
| [Mouse](#mouse)                                      | 12    | Real-time response to cursor position            |
| [Background scroll](#background-scroll-experimental) | 12    | Experimental scroll effects for background media |

## Install

```bash
npm install @wix/motion-presets
```

`@wix/motion` is included as a dependency — no separate install needed.

### Browser bundle

`@wix/motion-presets/browser` is a self-contained ES module with `@wix/motion` inlined, for loading the presets straight from a CDN without a bundler or an import map:

```js
const presets =
  await import('https://cdn.jsdelivr.net/npm/@wix/motion-presets@1/dist/browser/motion-presets.js');
```

With a bundler, keep importing from `@wix/motion-presets`.

## Quick Start — Registration

Presets are passive modules. Register them with `registerEffects()` from `@wix/motion` before calling `getWebAnimation()`, `getScrubScene()`, or `generate()`.

### Register all presets

```typescript
import { registerEffects } from '@wix/motion';
import * as presets from '@wix/motion-presets';

registerEffects(presets);
```

### Register selectively

Import only the presets you use to keep your bundle smaller:

```typescript
import { registerEffects } from '@wix/motion';
import { FadeIn, SlideIn, ParallaxScroll } from '@wix/motion-presets';

registerEffects({ FadeIn, SlideIn, ParallaxScroll });
```

## Usage with @wix/interact

Pass a `namedEffect` to any effect in an [`@wix/interact`](https://github.com/wix/interact/tree/master/packages/interact) config. Call `registerEffects()` before `generate()` and `Interact.create()`.

```typescript
import { Interact, generate } from '@wix/interact/web';
import * as presets from '@wix/motion-presets';

Interact.registerEffects(presets);

const config = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [{ effectId: 'fade-in' }],
    },
  ],
  effects: {
    'fade-in': {
      duration: 800,
      easing: 'ease-out',
      namedEffect: { type: 'FadeIn' },
      triggerType: 'once',
    },
  },
};

const css = generate(config, true);
const instance = Interact.create(config);
```

## Usage with @wix/motion

### Time-based entrance

```typescript
import { getWebAnimation, registerEffects } from '@wix/motion';
import * as presets from '@wix/motion-presets';

registerEffects(presets);

const animation = getWebAnimation(document.getElementById('hero'), {
  namedEffect: { type: 'FadeIn' },
  duration: 800,
  easing: 'ease-out',
});

animation.play();
```

### Scroll-driven

```typescript
import { getScrubScene, registerEffects } from '@wix/motion';
import * as presets from '@wix/motion-presets';

registerEffects(presets);

const scrollRoot = document.getElementById('scroll-root')!;

const scenes = getScrubScene(
  document.getElementById('card'),
  {
    namedEffect: { type: 'FadeScroll' },
    startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
    endOffset: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
    fill: 'both',
    easing: 'linear',
  },
  { trigger: 'view-progress', element: scrollRoot },
);
```

## Preset Categories

### Entrance

Animations optimized for when an element enters the viewport. Used with the `viewEnter` trigger (intersection observer), but can be wired to any trigger.

**Presets (19):** ArcIn, BlurIn, BounceIn, CurveIn, DropIn, ExpandIn, FadeIn, FlipIn, FloatIn, FoldIn, GlideIn, RevealIn, ShapeIn, ShuttersIn, SlideIn, SpinIn, TiltIn, TurnIn, WinkIn

Entrance presets default to `fill: 'backwards'`, so the first keyframe applies during the delay. Set `fill` on the effect to override it.

→ [Entrance Preset Reference](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/entrance-presets.md)

### Scroll

Animations driven by an element's scroll progress through the viewport via ViewTimeline. Used with the `viewProgress` trigger.

**Presets (19):** ArcScroll, BlurScroll, FadeScroll, FlipScroll, GrowScroll, MoveScroll, PanScroll, ParallaxScroll, RevealScroll, ShapeScroll, ShrinkScroll, ShuttersScroll, SkewPanScroll, SlideScroll, Spin3dScroll, SpinScroll, StretchScroll, TiltScroll, TurnScroll

→ [Scroll Preset Reference](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/scroll-presets.md)

### Ongoing

Continuous looping animations that run indefinitely until stopped. Used with any trigger — typically `viewEnter` or `hover`.

**Presets (13):** Bounce, Breathe, Cross, Flash, Flip, Fold, Jello, Poke, Pulse, Rubber, Spin, Swing, Wiggle

→ [Ongoing Preset Reference](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/ongoing-presets.md)

### Mouse

Animations driven by pointer position in real time. Transform values respond to the cursor's `(x, y)` coordinates. Used with the `pointerMove` trigger.

> Mouse presets may behave differently on touch devices.

**Presets (12):** AiryMouse, BlobMouse, BlurMouse, BounceMouse, CustomMouse, ScaleMouse, SkewMouse, SpinMouse, SwivelMouse, Tilt3DMouse, Track3DMouse, TrackMouse

`CustomMouse` has no visual of its own: it runs a pointer-driven `customEffect` callback. Keep it registered when you use `customEffect` with the `pointerMove` trigger.

→ [Mouse Preset Reference](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/mouse-presets.md)

### Background scroll (experimental)

> Not production-ready. These presets are exported but not covered by the preset rules files, and the agent guidance below does not apply to them.

Scroll-driven effects for background media: BgCloseUp, BgFade, BgFadeBack, BgFake3D, BgPan, BgParallax, BgPullBack, BgReveal, BgRotate, BgSkew, BgZoom, ImageParallax.

They animate inner elements marked with `data-motion-part`: `MEDIA_CLIP`, `MEDIA_WRAPPER` and `MEDIA`. Each preset lists the parts it uses in its `parts` export. Before 1.0.9 these were named `BG_LAYER`, `BG_MEDIA` and `BG_IMG`.

## Choosing a Preset

| Intent                       | Category | Example Presets                        |
| ---------------------------- | -------- | -------------------------------------- |
| Reveal content on scroll     | Entrance | FadeIn, SlideIn, FloatIn               |
| Animate through the viewport | Scroll   | FadeScroll, ParallaxScroll, MoveScroll |
| Draw continuous attention    | Ongoing  | Pulse, Breathe, Wiggle                 |
| Respond to cursor position   | Mouse    | TrackMouse, Tilt3DMouse, BlurMouse     |

For selection by tone and atmosphere (playful, elegant, bold, soft, dramatic, modern, etc.), see the [Selection by Atmosphere](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md#selection-by-atmosphere) guide.

## Parameter Conventions

### `from`, `direction` and `pivot`

Entrance presets use `from` — the side the element comes from. `pivot` names the edge or corner the element rotates around. The accepted values depend on the preset:

| Values                                   | Example Presets                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `'top' \| 'right' \| 'bottom' \| 'left'` | `from`: SlideIn, FloatIn, RevealIn; `direction`: SlideScroll; `pivot`: FoldIn    |
| `'horizontal' \| 'vertical'`             | `direction`: FlipIn, WinkIn, ArcScroll, FlipScroll, Flip                         |
| `'clockwise' \| 'counter-clockwise'`     | `direction`: SpinIn, SpinScroll, Spin                                            |
| `0–360` (degrees, number)                | `from`: GlideIn, ExpandIn; `direction`: MoveScroll                               |
| Corner values                            | `pivot`: TurnIn (`'top-left'`, `'top-right'`, `'bottom-left'`, `'bottom-right'`) |

**Angle convention:** entrance presets follow the CSS convention — `0° = right`, `90° = bottom`, `180° = left`, `270° = top`. Other presets use `0° = right (east)`, with angles increasing counter-clockwise.

### Distance units

Entrance movement lengths are named `travel`. Prefer the `{ value, unit }` object notation:

```typescript
namedEffect: {
  type: 'GlideIn',
  travel: { value: 120, unit: 'px' },
}
```

Supported units: `px`, `em`, `rem`, `vh`, `vw`, `vmin`, `vmax`, `percentage`.

### `iterationDelay` (ongoing only)

Adds an idle pause between loop cycles. Set on the `namedEffect`:

```typescript
namedEffect: { type: 'Bounce', iterationDelay: 1000 } // 1 s pause after each cycle
```

Available on all ongoing presets.

### `suffix`

Every preset honors the `suffix` animation option from `@wix/motion`: it is appended to the preset's `@keyframes` and custom property names, so the same preset can appear several times in one stylesheet with different parameters. Set it on the `@wix/motion` animation options, not on `namedEffect`. `@wix/interact` sets it for you.

For full parameter standards and the coordinate system reference, see [Parameter Standards](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md#parameter-standards) in `presets-main.md`.

## Accessibility

With `@wix/interact`, every effect follows a [`reducedMotionPolicy`](https://github.com/wix/interact/blob/master/packages/interact/README.md#reduced-motion) under `prefers-reduced-motion: reduce`. The default, `'collapse'`, jumps finite effects to their end state and drops looping (ongoing), scroll and mouse effects, so most presets need no extra work. For a high-risk entrance preset, name a calmer effect from the config's `effects` map as the policy:

```typescript
effects: [{ effectId: 'spin-in', reducedMotionPolicy: 'fade-in' }],
```

Use `'cancel'` to skip an effect entirely, or `'ignore'` for motion that is essential. With `@wix/motion` alone there is no policy: check `prefers-reduced-motion` yourself and pass `{ reducedMotion: true }` as the options of `getWebAnimation()` (or `true` as the last argument of `getAnimation()`), which plays single-iteration time presets in 1 ms and skips repeating ones.

See [Accessibility](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md#accessibility) in `presets-main.md` for full guidance and LLM principles.

### Preset risk levels

| Risk       | Presets                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| High       | SpinIn, Spin, BounceIn, Bounce, ArcIn, ArcScroll, FlipIn, FlipScroll, Spin3dScroll, Tilt3DMouse, Flash, Jello, Wiggle |
| Medium     | TurnIn, ParallaxScroll (at high speed values)                                                                         |
| Low / safe | FadeIn, FadeScroll, BlurIn, BlurScroll, Pulse, Breathe                                                                |

### Reduced-motion fallbacks (subset)

| Original                     | Suggested `reducedMotionPolicy`                                                |
| ---------------------------- | ------------------------------------------------------------------------------ |
| BounceIn, SpinIn             | The effectId of a `FadeIn` effect                                              |
| ArcIn, FlipIn, TurnIn        | The effectId of a `FadeIn` effect                                              |
| Spin, Bounce, Wiggle         | Default `'collapse'` (looping effects are dropped)                             |
| Flash                        | Default `'collapse'`; if kept with `'ignore'`, stay under 3 flashes per second |
| ParallaxScroll, other scroll | Default `'collapse'` (scroll effects are dropped)                              |
| All mouse presets            | Default `'collapse'` (pointer effects are dropped)                             |

A replacement must be the same kind of effect: replace an entrance (time) effect with another time effect, not with a scroll or mouse one.

## AI & Agent Support

**Rules files** ship with the package under [`rules/presets/`](https://github.com/wix/interact/tree/master/packages/motion-presets/rules/presets) — point your agent at them:

| File                                                                                                                           | Contents                                                       |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| [`presets-main.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md)         | Overview, parameter standards, atmosphere guide, accessibility |
| [`entrance-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/entrance-presets.md) | Entrance preset parameters and defaults                        |
| [`scroll-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/scroll-presets.md)     | Scroll preset parameters and defaults                          |
| [`ongoing-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/ongoing-presets.md)   | Ongoing preset parameters and defaults                         |
| [`mouse-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/mouse-presets.md)       | Mouse preset parameters and defaults                           |

**Generation constraints** for agents:

- Use only the entrance, scroll, ongoing and mouse preset names listed in this README as `namedEffect.type` values — do not invent types, and don't use the experimental background-scroll presets.
- When uncertain about a preset's parameters, omit them — the defaults will apply.
- Always call `registerEffects()` before `generate()` and `Interact.create()` (or before `getWebAnimation()`/`getScrubScene()`) when using `namedEffect`.
- Presets are JSON-serializable config objects.

## Related Packages

- [`@wix/motion`](https://github.com/wix/interact/tree/master/packages/motion) — the animation engine; provides `registerEffects()`, `getWebAnimation()`, and `getScrubScene()`
- [`@wix/interact`](https://github.com/wix/interact/tree/master/packages/interact) — declarative interaction layer; the recommended way to use presets in production

## License

[MIT](https://github.com/wix/interact/blob/master/LICENSE)
