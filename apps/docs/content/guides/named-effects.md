---
pills:
  categories: Categories
  register: Registering
  configure: Options
  entrance: By trigger
  a11y: Accessibility
---

::: square-banner

[NAMED EFFECTS](../../visual-examples/named-effects-ui.html "A navigation bar of named-effect names beside four trigger families; the selected preset plays in the stage")

:::

# Named effects

Named effects are pre-built animations from the [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets) package. They let you add polished motion to an interaction by name (`FadeIn`, `Pulse`, `ParallaxScroll`…) without writing keyframes. Under the hood they run on [@wix/motion](https://github.com/wix/interact/tree/master/packages/motion), so they are GPU-friendly and consistent across browsers.

You use one by giving an effect a `namedEffect` payload instead of a `keyframeEffect` or `customEffect`:

```ts
// inside interactions[].effects[]
{ namedEffect: { type: 'FadeIn' }, duration: 800 }
```

## Categories {#categories}

Presets come in four categories, each built for a particular kind of motion, and therefore a particular kind of trigger:

::: columns name text desc default

| Category | Built for | Typical trigger | Count |
| --- | --- | --- | --- |
| **Entrance** | An element appearing. | `viewEnter` (also `hover`, `click`, `animationEnd`) | 19 |
| **Scroll** | Motion tied to scroll position. | `viewProgress` | 19 |
| **Ongoing** | A continuous, looping animation. | Any **time-based** trigger (`viewEnter`, `hover`, `click`, `animationEnd`), with `iterations: Infinity` | 13 |
| **Mouse** | Real-time response to the pointer. | `pointerMove` | 11 |

### All available named effects

- **Entrance (19):** `ArcIn`, `BlurIn`, `BounceIn`, `CurveIn`, `DropIn`, `ExpandIn`, `FadeIn`, `FlipIn`, `FloatIn`, `FoldIn`, `GlideIn`, `RevealIn`, `ShapeIn`, `ShuttersIn`, `SlideIn`, `SpinIn`, `TiltIn`, `TurnIn`, `WinkIn`
- **Scroll (19):** `ArcScroll`, `BlurScroll`, `FadeScroll`, `FlipScroll`, `GrowScroll`, `MoveScroll`, `PanScroll`, `ParallaxScroll`, `RevealScroll`, `ShapeScroll`, `ShrinkScroll`, `ShuttersScroll`, `SkewPanScroll`, `SlideScroll`, `Spin3dScroll`, `SpinScroll`, `StretchScroll`, `TiltScroll`, `TurnScroll`
- **Ongoing (13):** `Bounce`, `Breathe`, `Cross`, `Flash`, `Flip`, `Fold`, `Jello`, `Poke`, `Pulse`, `Rubber`, `Spin`, `Swing`, `Wiggle`
- **Mouse (11):** `AiryMouse`, `BlobMouse`, `BlurMouse`, `BounceMouse`, `ScaleMouse`, `SkewMouse`, `SpinMouse`, `SwivelMouse`, `Tilt3DMouse`, `Track3DMouse`, `TrackMouse`

> [!NOTE]
> `CustomMouse` provides the runtime for a [custom pointer effect](custom-effects.md#pointer). Register it before `Interact.create()` and supply your callback in `customEffect`. Leave `namedEffect` off that effect.

> [!WARNING]
> `@wix/motion-presets` also exports a set of experimental background-scroll presets — `BgCloseUp`, `BgFade`, `BgFadeBack`, `BgFake3D`, `BgPan`, `BgParallax`, `BgPullBack`, `BgReveal`, `BgRotate`, `BgSkew`, `BgZoom` and `ImageParallax`. They are marked **not production ready** in source, are unsupported, and may change or disappear without notice. Register individual presets to keep these experimental effects out of the registry.

For each preset's specific options (from, direction, travel, range, and so on), see the [@wix/motion-presets source](https://github.com/wix/interact/tree/master/packages/motion-presets).

## Registering named effects {#register}

Named effects are opt-in: Interact resolves a `namedEffect` by looking its `type` up in the effects registry, and the registry starts empty. Three steps, in this order.

### 1. Install the package

```bash
npm install @wix/motion-presets
```

### 2. Register the presets you use

Import and register the presets your config uses. This keeps unused presets out of the bundle. For mouse presets, see [Working with presets](pointermove.md#presets).

```ts
import { Interact } from '@wix/interact';
import { FadeIn, BounceIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn, BounceIn });
```

> [!WARNING]
> `Interact.registerEffects()` must run **before** both `generate()` and `Interact.create()`. Each of them reads the effects registry at the moment it runs, and a `namedEffect` whose `type` was never registered does not animate.

If you pre-render CSS, register first and then call `generate()`. Pass `useFirstChild` explicitly: it defaults to `true`, which is correct only for the `@wix/interact/web` custom-elements entry point. A bare `generate(config)` in a vanilla or React integration emits `> :first-child` selectors that never match anything.

```tsx {partial}
import { Interact, generate } from '@wix/interact';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

// Vanilla and React: the keyed element is the animated element.
const css = generate(config, { useFirstChild: false });

// @wix/interact/web: the keyed element is <interact-element>, so target its first child.
const cssForCustomElements = generate(config, { useFirstChild: true });
```

### 3. Reference the preset by name

Set `type` inside the `namedEffect` object to the preset's name.

```tsx React
// React — @wix/interact/react
import React, { useEffect } from 'react';
import { Interact, Interaction, type InteractConfig } from '@wix/interact/react';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [{ namedEffect: { type: 'FadeIn' }, duration: 1000, fill: 'backwards' }],
    },
  ],
};

function App() {
  useEffect(() => {
    const instance = Interact.create(config);
    return () => instance.destroy();
  }, []);

  return (
    <Interaction tagName="div" interactKey="hero">
      <h1>Welcome</h1>
    </Interaction>
  );
}

export default App;
```

```ts Web Components
// Custom elements — @wix/interact/web
import { Interact, type InteractConfig } from '@wix/interact/web';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [{ namedEffect: { type: 'FadeIn' }, duration: 1000, fill: 'backwards' }],
    },
  ],
};

Interact.create(config);
```

```ts Vanilla JS
// Vanilla — @wix/interact
import { Interact, add, type InteractConfig } from '@wix/interact';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [{ namedEffect: { type: 'FadeIn' }, duration: 1000, fill: 'backwards' }],
    },
  ],
};

Interact.create(config);

// Bind the element to its key after it exists in the DOM.
// add() is a standalone export, not a method on the instance.
const hero = document.querySelector('.hero');
if (hero instanceof HTMLElement) add(hero, 'hero');
```

> [!RESULT]
> Wrap the hero in `<interact-element data-interact-key="hero">` for the web version. In vanilla JS, use an element with the `.hero` class. With [generated CSS](../getting-started/html-integration.md#fouc) in place, the hero stays hidden until it enters the viewport, then fades in over one second.

## Configuring a named effect {#configure}

There are **two distinct groups of options**, and mixing them up is the most common mistake.

**Animation options** live on the **effect**, next to `namedEffect`. They control timing and playback, and apply to any effect type:

```ts
// inside interactions[].effects[]
{
  namedEffect: { type: 'FadeIn' },
  duration: 800,        // ms
  delay: 100,           // ms
  easing: 'ease-out',
  iterations: 1,        // or Infinity for ongoing presets
  fill: 'backwards',
  triggerType: 'once',
}
```

**Preset options** live **inside** the `namedEffect` object alongside `type`. They are specific to that preset — a direction, a distance, a scroll range, and so on:

```ts
// inside interactions[].effects[]
{
  namedEffect: { type: 'SlideIn', from: 'bottom' }, // from is a preset option
  duration: 600,
  fill: 'backwards',
}
```

## Do not guess preset options {#guess}

Option names and accepted values differ per preset, and an unrecognised key is silently ignored at runtime — the preset falls back to its default and you get motion you did not ask for. TypeScript does not catch it either: `namedEffect` accepts any extra keys. [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) does. It checks each `namedEffect`'s options against the schema of the preset registered under its `type`, and reports an option the preset does not declare as `NAMED_EFFECT_UNKNOWN_PARAM` (a warning) and a value of the wrong type, enum value, range or length/angle format as `NAMED_EFFECT_INVALID_PARAM` (an error). The schemas come from the registry, so call `Interact.registerEffects()` before you validate.

If you are unsure, **omit the option and rely on the preset's default**. Never invent a key, and never copy an option name from one preset to another without checking it. The authority is the preset's own type in [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets).

Two cross-preset conventions are worth knowing:

- **from, pivot and direction are three different options.** Entrance presets take `from`, the side the element comes from: `SlideIn`, `FloatIn` and `RevealIn` take cardinal values (`'top'`, `'right'`, `'bottom'`, `'left'`); `TiltIn` takes a side (`'left'`, `'right'`); `GlideIn` and `ExpandIn` take an angle in degrees (a plain number — `0` is the right, `90` the bottom) or one of the four cardinal values. `pivot` names the edge or corner the element rotates around: `FoldIn` takes cardinal values; `TurnIn` takes corners (`'top-left'`, `'top-right'`, `'bottom-left'`, `'bottom-right'`). `direction` is overloaded — it means something different in almost every preset that takes it: `WinkIn` and `FlipIn` take an axis (`'horizontal'`, `'vertical'`); `SpinIn` takes `'clockwise'` or `'counter-clockwise'`; `SlideScroll` takes the cardinal side the element moves *towards*. Check the preset before you set it.
- **Lengths use object notation.** A movement length is named `travel`: write `travel: { value: 120, unit: 'px' }`. The accepted units are `'px'`, `'em'`, `'rem'`, `'vh'`, `'vw'`, `'vmin'`, `'vmax'` and `'percentage'`. Object notation is the one form every length option accepts — most also take a CSS length string such as `'120px'`, but `MoveScroll`'s `travel` and `PanScroll`'s `distance` take the object only.

## Entrance presets (viewEnter) {#entrance}

Entrance presets play once as the element scrolls into view. `triggerType` defaults to `once`.

> [!NOTE]
> **Note:** All 19 entrance presets default to `fill: 'backwards'`, so the element sits at its first keyframe before the animation starts. Set `fill` explicitly on the effect anyway — [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) raises an info-level `RECOMMENDED_FILL` nudge when a `viewEnter` effect with `triggerType: 'once'` omits `'backwards'` or `'both'`. Use `'both'` when the final keyframe must also persist after the animation ends.

> [!NOTE]
> **Note:** An entrance preset starts from a hidden first keyframe (for example `opacity: 0`), but the element is authored in its final, visible state — so it can paint at full opacity for an instant before Interact applies that first keyframe, a flash of unstyled content (FOUC). Prevention is fully automatic: `generate()` emits the guarded initial-state rules itself, and the runtime sets and clears the `data-interact-enter` attribute on the target as the animation starts and finishes. You never add an attribute yourself. See [preventing FOUC](../getting-started/html-integration.md#fouc).

### Example: a card floating up as it scrolls into view

```ts
// inside interactions[]
{
  key: 'card',
  trigger: 'viewEnter',
  params: { threshold: 0.3 },
  effects: [
    {
      namedEffect: { type: 'FloatIn', from: 'bottom' },
      duration: 700,
      easing: 'ease-out',
      fill: 'backwards',
    },
  ],
}
```

> [!RESULT]
> **Result:** the card stays invisible until 30% of it is in the viewport, then drifts up into place over 700 ms and settles.

## Scroll presets (viewProgress) {#scroll}

Progress is driven by scroll position, not by time, so a scroll preset takes no `duration`. Use `rangeStart` and `rangeEnd` on the effect to control the active scroll window.

For scroll presets other than `ParallaxScroll`, the optional `range` setting controls how the movement relates to the resting state. Use `'in'` to end there, `'out'` to start there or `'continuous'` to pass through it. Omitting `range` uses the preset’s default. `ParallaxScroll` always passes through the resting state and takes no `range`.

> [!WARNING]
> `overflow: hidden` on any ancestor between the source and the scroll container breaks `viewProgress`. Use `overflow: clip` instead.

### Example: a hero image parallaxing across the whole scroll pass

```ts
// inside interactions[]
{
  key: 'hero-image',
  trigger: 'viewProgress',
  effects: [
    {
      namedEffect: { type: 'ParallaxScroll' },
      rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
      rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
      fill: 'both',
    },
  ],
}
```

> [!RESULT]
> **Result:** the hero image drifts at a different rate from the surrounding content for the entire time it overlaps the viewport, and it tracks the scrollbar exactly — scrolling back up rewinds it.

## Ongoing presets (looping) {#ongoing}

Ongoing presets loop indefinitely. Start one with any **time-based** trigger (`viewEnter`, `hover`, `click`, `animationEnd`) and set `iterations: Infinity`. The ongoing-only preset option `iterationDelay` (ms) inserts a pause between repetitions.

> [!WARNING]
> `iterations: Infinity` is only meaningful on a time effect. On a scrub effect — anything driven by `viewProgress` or `pointerMove` — the iteration count must be finite, because a scrubbed timeline has no notion of running forever.

### Example: a badge pulsing forever once it appears

```ts
// inside interactions[]
{
  key: 'badge',
  trigger: 'viewEnter',
  effects: [
    {
      namedEffect: { type: 'Pulse', iterationDelay: 400 },
      duration: 800,
      iterations: Infinity,
      triggerType: 'once',
      fill: 'both',
    },
  ],
}
```

> [!RESULT]
> **Result:** as soon as the badge scrolls into view it swells and shrinks over 800 ms, waits 400 ms, and repeats for as long as the page is open.

## Mouse presets (pointerMove) {#mouse}

Transform values are driven by the cursor in real time. Mouse presets handle two-dimensional pointer input internally, so prefer them over `keyframeEffect` for pointer effects.

> [!WARNING]
> Mouse presets only make sense on hover-capable devices and may behave differently on touch. Gate them with a `(hover: hover)` media condition and consider a `viewEnter` or `viewProgress` fallback for touch.

### Example: a feature card tilting toward the cursor

```ts
// inside interactions[]
{
  key: 'feature-card',
  trigger: 'pointerMove',
  params: { hitArea: 'self' },
  effects: [{ namedEffect: { type: 'Tilt3DMouse' }, fill: 'both', transitionDuration: 400 }],
}
```

> [!RESULT]
> **Result:** while the pointer is over the card, the card tilts in 3D to follow it, easing toward each new position over 400 ms rather than snapping.

## Accessibility {#a11y}

Presets supply the motion; your config decides what becomes of it for users who prefer reduced motion. By default every effect collapses — it jumps straight to its end state — and looping, scroll and mouse presets, which have no end state, are dropped. To swap a high-motion preset for a calmer one instead, name the calmer effect in `reducedMotionPolicy` (the outcome updates automatically when the user's preference changes):

```ts
{
  effects: {
    'soft-fade': { namedEffect: { type: 'FadeIn' }, duration: 400, fill: 'backwards' },
  },
  interactions: [
    {
      key: 'panel',
      trigger: 'viewEnter',
      effects: [
        { namedEffect: { type: 'SpinIn' }, duration: 700, fill: 'backwards', reducedMotionPolicy: 'soft-fade' },
      ],
    },
  ],
}
```

Common choices: `BounceIn` / `SpinIn` / `ArcIn` / `FlipIn` / `TurnIn` → a `FadeIn` replacement; `ParallaxScroll` and mouse presets → the default, which drops them. The lowest-risk presets are opacity- and blur-based (`FadeIn`, `BlurIn`, `Pulse`, `Breathe`) — candidates for `reducedMotionPolicy: 'ignore'`. [Reduced motion](understanding-conditions.md#reduced) lists every policy value.

## See also

- [What are effects?](what-are-effects.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [Scroll-driven animations](viewprogress.md)
- [HTML integration: preventing FOUC](../getting-started/html-integration.md#fouc)
- [@wix/motion-presets on GitHub](https://github.com/wix/interact/tree/master/packages/motion-presets)
