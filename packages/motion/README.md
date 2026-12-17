# @wix/motion

Low-level, web-native animation engine — WAAPI, CSS, scroll-driven, and pointer-tracking animations with a single dependency.

[![npm version](https://img.shields.io/npm/v/@wix/motion.svg)](https://www.npmjs.com/package/@wix/motion)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@wix/motion)](https://bundlephobia.com/package/@wix/motion)
[![license](https://img.shields.io/npm/l/@wix/motion.svg)](https://github.com/wix/interact/blob/master/LICENSE)

## Why Motion?

- **Native-first** — Built directly on the Web Animations API and CSS Animations.
- **ViewTimeline** — First-class scroll-driven animations via the ViewTimeline API, with a scrub fallback when the API is unavailable.
- **Pointer-driven** — `pointer-move` animations map cursor `(x, y)` progress to effects, with optional transition smoothing.
- **Custom effects** — Plug in programmatic render callbacks — no preset registration required.
- **Dual rendering** — Choose CSS for declarative effects or WAAPI for fine-grained control, using the same options shape.
- **Performance** — `fastdom` batches DOM reads/writes; no `requestAnimationFrame` loop (except for customEffect callbacks).
- **Pluggable presets** — `registerEffects()` accepts any effect module. Use [`@wix/motion-presets`](https://github.com/wix/interact/tree/master/packages/motion-presets) or create your own.

## Install

```bash
npm install @wix/motion
```

## Quick Start

### Time-based animation (WAAPI)

```typescript
import { getWebAnimation } from '@wix/motion';

const animation = getWebAnimation(document.getElementById('hero'), {
  keyframeEffect: {
    name: 'fade-up',
    keyframes: [
      { opacity: 0, transform: 'translateY(20px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
  },
  duration: 600,
  easing: 'ease-out',
});

animation.play();
```

### Scroll-driven (ViewTimeline)

```typescript
import { getWebAnimation } from '@wix/motion';

const scrollRoot = document.getElementById('scrollRoot')!;

const animation = getWebAnimation(
  document.getElementById('parallax'),
  {
    keyframeEffect: {
      name: 'parallax',
      keyframes: [{ transform: 'translateY(80px)' }, { transform: 'translateY(-80px)' }],
    },
    startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
    endOffset: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
  },
  { trigger: 'view-progress', element: scrollRoot },
);
```

### Scroll-driven (polyfill / custom scrubbing)

```typescript
import { getScrubScene } from '@wix/motion';

const scrollRoot = document.getElementById('scrollRoot')!;

const scenes = getScrubScene(
  document.getElementById('parallax'),
  {
    keyframeEffect: {
      name: 'parallax',
      keyframes: [{ transform: 'translateY(80px)' }, { transform: 'translateY(-80px)' }],
    },
    startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
    endOffset: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
  },
  { trigger: 'view-progress', element: scrollRoot },
);
// Drive each scene's `effect(scene, progress)` from your own scroll/IO listener
// when ViewTimeline is unavailable.
```

Quickstart examples use `keyframeEffect` (inline keyframes) so they run without registering presets.

## Animation Modes

| Mode           | Driver                        | API                                            |
| -------------- | ----------------------------- | ---------------------------------------------- |
| Time-based     | Duration + easing             | `getWebAnimation()` / `getCSSAnimation()`      |
| Scroll-driven  | ViewTimeline / external scrub | `getScrubScene()` with `view-progress` trigger |
| Pointer-driven | Mouse / touch position        | `getScrubScene()` with `pointer-move` trigger  |

## Core API

| Function                           | Purpose                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `getWebAnimation()`                | Create WAAPI-backed animations (time- or scroll-linked)                                                     |
| `getCSSAnimation()`                | Generate CSS animation descriptors for stylesheet injection; each carries a `part` (see below)              |
| `getScrubScene()`                  | Build scroll-polyfill or pointer-driven scrub scenes                                                        |
| `prepareAnimation()`               | Pre-measure / mutate DOM via `fastdom` before animating                                                     |
| `getAnimation()`                   | Auto-select CSS (if present) or WAAPI path                                                                  |
| `getElementAnimation()`            | Wrap the animations on an element (and its parts) whose id starts with an `effectId` in an `AnimationGroup` |
| `getElementCSSAnimation()`         | Wrap the CSS animations a named effect already applied to an element (and its parts) in an `AnimationGroup` |
| `getSequence()`                    | Coordinate staggered groups with easing-based offsets                                                       |
| `registerEffects()`                | Register named effect modules into the global registry                                                      |
| `getRegisteredEffect(name, warn?)` | Look up a registered effect module; returns `null` (and warns unless `warn` is `false`) if missing          |

See [`docs/api/`](https://github.com/wix/interact/blob/master/packages/motion/docs/api/README.md) for full signatures and options.

### Parts and suffixes

- **Parts** — a named effect module can declare `parts`, the names of inner elements it animates. Mark those elements, the target itself or its descendants, with `data-motion-part` (space-separated, so one element can be several parts), e.g. `<div data-motion-part="MEDIA_WRAPPER">`. Each descriptor returned by `getCSSAnimation()` has a `part` field: the part's name, or `undefined` for the element itself. Build the CSS selector yourself, e.g. `` `${selector} [data-motion-part~="${part}"]` ``.
- **`suffix`** — an animation option appended to a named effect's generated `@keyframes` and custom property names, so the same preset can be emitted more than once on a page with different parameters.

## Custom Effects

Three ways to define what an animation does:

1. **Inline keyframes** — pass `keyframeEffect: { name, keyframes }` directly. Zero registration.
2. **Custom callback** — pass `customEffect: (element, progress) => void` for full programmatic control per frame.
3. **Named presets** — pass `namedEffect: { type: '…', …params }` referencing effects you've registered via `registerEffects()` (use [`@wix/motion-presets`](https://github.com/wix/interact/tree/master/packages/motion-presets) or your own modules).

## Sequences and Staggering

`getSequence()` plays multiple animations with staggered start times. Pass `offset` (ms between each start) and an optional `offsetEasing` to shape how the offsets are distributed across the sequence.

```typescript
import { getSequence } from '@wix/motion';

const sequence = getSequence(
  { offset: 150, offsetEasing: 'quadIn' },
  Array.from(document.querySelectorAll('.card')).map((el) => ({
    target: el,
    options: {
      duration: 600,
      easing: 'ease-out',
      keyframeEffect: {
        name: 'fade-up',
        keyframes: [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
    },
  })),
);

sequence.play();
```

Add a `sequenceId` to stagger CSS-rendered animations too: `getCSSAnimation()` accepts the same options and
emits a single rule whose delay is a `calc()` over `--motion-<sequenceId>-index`, which the `Sequence` then
sets per element. See [CSS-Driven Stagger](./docs/api/sequence.md#css-driven-stagger).

See [`docs/api/get-sequence.md`](https://github.com/wix/interact/blob/master/packages/motion/docs/api/get-sequence.md) for the full stagger model.

## ViewTimeline and Polyfills

Motion is built around progressive enhancement:

- **Native path** — when `window.ViewTimeline` is available, `getWebAnimation()` with a `view-progress` trigger returns a WAAPI animation linked to the scroll timeline.
- **Polyfill path** — `getScrubScene()` with `view-progress` returns `ScrubScrollScene[]` objects exposing `start`, `end`, `viewSource`, and `effect(scene, progress)`. Drive these from your own IntersectionObserver/scroll listener. If using `@wix/interact`, its bundled scroll polyfill - [`fizban`](https://github.com/wix-incubator/fizban) - handles this automatically.
- **Pointer smoothing** — `ScrubPointerScene` accepts `transitionDuration` and `transitionEasing` so pointer-tracking effects don't snap to the cursor.

## Performance Notes

- `prepareAnimation()` runs `fastdom` measure/mutate phases before the animation starts, avoiding layout thrash.
- The CSS rendering path (`getCSSAnimation`) offloads work to the compositor thread.
- No `requestAnimationFrame` loop runs unless a `customEffect` callback is used.

## Browser Support

Modern evergreen browsers with Web Animations API support (Chrome, Edge, Firefox, Safari). The ViewTimeline API is used where available; pair `getScrubScene()` with an external driver for older browsers.

## Related Packages

Motion is the engine layer. The other packages in this repo build on top of it:

- [`@wix/interact`](https://github.com/wix/interact/tree/master/packages/interact) — declarative, config-driven interaction layer built on Motion.
- [`@wix/motion-presets`](https://github.com/wix/interact/tree/master/packages/motion-presets) — ready-made effect catalog (entrance, ongoing, scroll, mouse, background-scroll).

## Documentation

- [Getting Started](https://github.com/wix/interact/blob/master/packages/motion/docs/getting-started.md)
- [Core Concepts](https://github.com/wix/interact/blob/master/packages/motion/docs/core-concepts.md)
- [API Reference](https://github.com/wix/interact/blob/master/packages/motion/docs/api/README.md)
- [Guides](https://github.com/wix/interact/blob/master/packages/motion/docs/guides/README.md) — custom effects, SSR/CSS generation, performance

For the ready-made effect catalog (entrance, ongoing, scroll, mouse presets), see [`@wix/motion-presets`](https://github.com/wix/interact/tree/master/packages/motion-presets).

## License

[MIT](https://github.com/wix/interact/blob/master/LICENSE)
