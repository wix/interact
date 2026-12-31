# ViewProgress Trigger Rules for @wix/interact

These rules help generate scroll-driven interactions using `@wix/interact`. ViewProgress triggers create animations that update continuously as elements move through the viewport, leveraging native CSS ViewTimelines where supported, and using a polyfill library where unsupported. Use when animation progress should be tied to the element's scroll position.

> **CRITICAL:** You MUST replace all usage of `overflow: hidden` with `overflow: clip` on every element between the trigger source element and the scroll container. `overflow: hidden` creates a new scroll context that breaks the ViewTimeline; `overflow: clip` clips overflow visually without affecting scroll ancestry. If using Tailwind, replace all `overflow-hidden` classes with `overflow-clip`.

**Offset semantics:** The `offset` inside `rangeStart`/`rangeEnd` is an object `{ unit: 'percentage', value: NUMBER }` where value is 0–100. For absolute lengths use `{ unit: 'px', value: NUMBER }` (or other CSS length units). Positive values move the effective range boundary forward along the scroll axis.

## Table of Contents

- [Rule 1: ViewProgress with keyframeEffect or namedEffect](#rule-1-viewprogress-with-keyframeeffect-or-namedeffect)
- [Rule 2: ViewProgress with customEffect](#rule-2-viewprogress-with-customeffect)
- [Rule 3: ViewProgress with Tall Wrapper + Sticky Container (contain range)](#rule-3-viewprogress-with-tall-wrapper--sticky-container-contain-range)
- [Rule 4: ViewProgress on Panels that Share a Sticky Stage](#rule-4-viewprogress-on-panels-that-share-a-sticky-stage)
- [Pre-rendering Scroll-driven CSS with generate()](#pre-rendering-scroll-driven-css-with-generate)

---

## Rule 1: ViewProgress with keyframeEffect or namedEffect

**Use Case**: Scroll-driven CSS-based effects.

For static sites, pre-render CSS via `generate()` at build time — see
[Pre-rendering Scroll-driven CSS with generate()](#pre-rendering-scroll-driven-css-with-generate).

**Multiple effects:** The `effects` array can contain multiple effects — all are driven by the same scroll progress. Use this to animate different targets or properties in sync with the same scroll position.

### Template

```typescript
{
    key: '[SOURCE_KEY]',
    trigger: 'viewProgress',
    effects: [
        {
            key: '[TARGET_KEY]',
            // --- pick ONE of the two effect types ---
            namedEffect: [NAMED_EFFECT_DEFINITION],
            // OR
            keyframeEffect: { name: '[EFFECT_NAME]', keyframes: [EFFECT_KEYFRAMES] },

            rangeStart: { name: '[RANGE_NAME]', offset: { unit: 'percentage', value: [START_PERCENTAGE] } },
            rangeEnd: { name: '[RANGE_NAME]', offset: { unit: 'percentage', value: [END_PERCENTAGE] } },
            easing: '[EASING_FUNCTION]', // usually 'linear'
            fill: 'both',
            effectId: '[UNIQUE_EFFECT_ID]'
        },
        // additional effects targeting other elements can be added here
    ]
}
```

### Variables

- `[SOURCE_KEY]` — identifier matching the element's key (`data-interact-key` for web, `interactKey` for React). The element whose scroll position drives the animation.
- `[TARGET_KEY]` — identifier matching the element's key (`data-interact-key` for web, `interactKey` for React) on the element to animate (can be same as source or different).
- `[NAMED_EFFECT_DEFINITION]` — object with properties of pre-built effect from `@wix/motion-presets`. **CRITICAL:** Scroll presets (`*Scroll`) MUST include `range: 'in' | 'out' | 'continuous'` in their options. `'in'` ends at the idle state, `'out'` starts from the idle state, `'continuous'` passes through it.
- `[EFFECT_NAME]` — unique name for custom keyframe effect.
- `[EFFECT_KEYFRAMES]` — array of keyframe objects defining CSS property values (e.g. `[{ opacity: 0 }, { opacity: 1 }]`). Property names may be camelCase or kebab-case (both accepted); prefer camelCase, which is what WAAPI uses.
- `[RANGE_NAME]` — scroll range name:
  - `'cover'` — full visibility span from first pixel entering to last pixel leaving.
  - `'entry'` — the phase while the element is entering the viewport.
  - `'exit'` — the phase while the element is exiting the viewport.
  - `'contain'` — while the element is fully contained by the viewport, or — for an element taller than the viewport — while it fully covers it. This is the phase a `position: sticky` child stays pinned, which is why it pairs with a sticky container.
  - `'entry-crossing'` — from the element's leading edge entering to its trailing edge entering.
  - `'exit-crossing'` — from the element's leading edge exiting to its trailing edge exiting.
- `[START_PERCENTAGE]` — 0–100, starting point within the named range.
- `[END_PERCENTAGE]` — 0–100, end point within the named range.
- `[EASING_FUNCTION]` - CSS easing string or named easing from `@wix/motion`. Typically `'linear'` for scrolling effects.
- `[UNIQUE_EFFECT_ID]` — optional identifier for referencing the effect externally.

---

## Rule 2: ViewProgress with customEffect

**Use Case**: Scroll-driven effects requiring JavaScript logic (e.g., changing SVG attributes, controlling WebGL/WebGPU effects).

### Template

```typescript
{
    key: '[SOURCE_KEY]',
    trigger: 'viewProgress',
    effects: [
        {
            key: '[TARGET_KEY]',
            customEffect: [CUSTOM_EFFECT_CALLBACK],
            rangeStart: { name: '[RANGE_NAME]', offset: { unit: 'percentage', value: [START_PERCENTAGE] } },
            rangeEnd: { name: '[RANGE_NAME]', offset: { unit: 'percentage', value: [END_PERCENTAGE] } },
            easing: `'[EASING_FUNCTION]'`, // usually 'linear'
            fill: 'both',
            effectId: '[UNIQUE_EFFECT_ID]'
        },
        // additional effects targeting other elements can be added here
    ]
}
```

### Variables

- `[SOURCE_KEY]` / `[TARGET_KEY]` — same as Rule 1.
- `[CUSTOM_EFFECT_CALLBACK]` — function with signature `(element: HTMLElement, progress: number) => void`. Called on each animation frame with `progress` from 0 to 1.
- `[RANGE_NAME]` / `[START_PERCENTAGE]` / `[END_PERCENTAGE]` — same as Rule 1.
- `[EASING_FUNCTION]` — CSS easing string or named easing from `@wix/motion`. Typically `'linear'` for scrolling effects.
- `[UNIQUE_EFFECT_ID]` — optional identifier for referencing the effect externally.

---

## Rule 3: ViewProgress with Tall Wrapper + Sticky Container (contain range)

**Use Case**: Scroll-driven animations inside a sticky-positioned container, where the source element is a tall wrapper and the effect applies during the "stuck" phase using `position: sticky` to lock a container and `contain` range to animate only during the stuck phase. Good for heavy effects on large media elements or scrolly-telling effects.

**Layout Structure**:

- **Tall wrapper** (`[TALL_WRAPPER_KEY]`): An element with enough height to create scroll distance (e.g., `height: 300vh`). This is the ViewTimeline source. The taller it is relative to the viewport, the longer the scroll distance and the more "duration" the animation has.
- **Sticky container**: A direct child with `position: sticky; top: 0; height: 100vh` that stays fixed in the viewport while the wrapper scrolls past.
- **Animated elements** (`[STICKY_CHILD_KEY]`): Children of the sticky container that receive the effects.

### Template

```typescript
{
    key: '[TALL_WRAPPER_KEY]',
    trigger: 'viewProgress',
    effects: [
        {
            key: '[STICKY_CHILD_KEY]',
            // Use keyframeEffect, namedEffect, or customEffect as in Rules 1–2
            keyframeEffect: { name: '[EFFECT_NAME]', keyframes: [EFFECT_KEYFRAMES] },
            rangeStart: { name: 'contain', offset: { unit: 'percentage', value: [START_PERCENTAGE] } },
            rangeEnd: { name: 'contain', offset: { unit: 'percentage', value: [END_PERCENTAGE] } },
            easing: '[EASING_FUNCTION]', // usually 'linear'
            fill: 'both',
            effectId: '[UNIQUE_EFFECT_ID]'
        },
        // additional effects targeting other elements can be added here
    ]
}
```

### Variables

- `[TALL_WRAPPER_KEY]` — key for the tall outer element that defines the scroll distance — this is the ViewTimeline source.
- `[STICKY_CHILD_KEY]` — key for the animated element inside the sticky container.
- `[EFFECT_NAME]` / `[EFFECT_KEYFRAMES]` — same as Rule 1.
- `[START_PERCENTAGE]` — 0–100, starting point within the `contain` range (the stuck phase).
- `[END_PERCENTAGE]` — 0–100, end point within the `contain` range.
- `[UNIQUE_EFFECT_ID]` — same as Rule 1.
- `[EASING_FUNCTION]` — CSS easing string or named easing from `@wix/motion`. Typically `'linear'` for scrolling effects.

---

## Rule 4: ViewProgress on Panels that Share a Sticky Stage

**Use Case**: Several panels share one place in a sticky stage, and each is shown for a part of the page scroll. All panels have the same position on the page, so an element's own position can't tell which part of the scroll its panel is shown for. Use this when the elements' interactions are authored on the elements themselves, without knowing the layout they are in. When the config can name the tall wrapper as the source, use [Rule 3](#rule-3-viewprogress-with-tall-wrapper--sticky-container-contain-range).

**Layout Structure**: each panel names the step whose place on the page drives the effects inside the panel. Set BOTH pointers on the panel:

- `data-motion-view-source="[STEP_ID]"` — the step's `id`, for the runtime.
- `--motion-view-source: --[STEP_TIMELINE]` — the step's `view-timeline` name, for the CSS of `generate()`. Put `timeline-scope` with these names on a common ancestor of the stage and the steps.

```html
<div class="story">
  <div class="stage">
    <div class="panel" data-motion-view-source="step-1" style="--motion-view-source: --step-1">
      <h2 data-interact-key="title-1">One</h2>
    </div>
    <div class="panel" data-motion-view-source="step-2" style="--motion-view-source: --step-2">
      <h2 data-interact-key="title-2">Two</h2>
    </div>
  </div>
  <div class="step" id="step-1" style="view-timeline: --step-1"></div>
  <div class="step" id="step-2" style="view-timeline: --step-2"></div>
</div>
```

```css
.story {
  timeline-scope: --step-1, --step-2;
}
.stage {
  position: sticky;
  top: 0;
  height: 100vh;
}
.panel {
  position: absolute;
  inset: 0;
}
.step {
  height: 300vh;
}
.stage + .step {
  margin-top: -100vh; /* the first step starts with the stage */
}
```

The interactions stay as in Rules 1–2, each on its own element, e.g. `key: 'title-1'` with no other target.

**Behavior**:

- Applies only to effects whose target is the trigger's own source element. Effects that target another element keep their source.
- The range is `contain` on the step, whatever range name was authored, with the authored percentages. Offsets that a scroll preset adds for the target's own movement are left out.
- The runtime reads the attribute when an interaction is added. Changing it later has no effect until the interaction is added again.

---

## Pre-rendering Scroll-driven CSS with generate()

**Static site policy:** For static or pre-rendered HTML, prefer calling
`generate()` for the complete config at build/generation time and embedding the
CSS in the shipped HTML. If some interactions depend on runtime-only data, split
them into a separate config: pre-generate the static config and generate/inject
the runtime config in the browser before its `Interact.create()` call. If
splitting is impractical, generating the complete CSS at runtime is an acceptable
fallback. Call `registerEffects()` before each `generate()` when using
`namedEffect` scroll presets.

Call `generate(config, useFirstChild)` at build/generation time to produce native
scroll-driven CSS for `viewProgress` interactions. The generated output includes
`view-timeline` declarations, `animation-timeline`/`animation-range` custom
properties, and `@keyframes` — everything the browser needs to run scroll-driven
animations without any JS.

```typescript
import { generate } from '@wix/interact';
import { ParallaxScroll } from '@wix/motion-presets';

Interact.registerEffects({ ParallaxScroll });

const config = {
  interactions: [
    {
      key: 'parallax-hero',
      trigger: 'viewProgress',
      effects: [
        {
          keyframeEffect: {
            name: 'parallax',
            keyframes: [{ transform: 'translateY(50px)' }, { transform: 'translateY(-50px)' }],
          },
          rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
          rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
          fill: 'both',
        },
      ],
    },
  ],
  effects: {},
};

const css = generate(config, false); // false for react/vanilla; true for web
```

**Embed the CSS** using one of:

```html
<!-- Option 1: inline in <head> (preferred) -->
<head>
  <style>
    …generated css…
  </style>
</head>

<!-- Option 2: linked stylesheet in <head> -->
<head>
  <link rel="stylesheet" href="interact.css" />
</head>

<!-- Option 3: render-blocking at start of <body> -->
<body>
  <style blocking="render">
    …generated css…
  </style>
  <!-- or -->
  <link rel="stylesheet" href="interact.css" blocking="render" />
  …
</body>
```

**Benefits:**

- **Zero JS scroll overhead.** The browser drives animations based on scroll position natively via CSS `view-timeline` — no JS scroll listeners, no `requestAnimationFrame` polling.
- **No DOM references needed.** CSS attribute selectors (`[data-interact-key]`) bind to elements reactively as they appear in the DOM. No `querySelector`, no cached references, no lifecycle management.
- **Instant first paint.** Animations work as soon as CSS is parsed, before JS loads or hydrates.

Scroll-driven animations do not need separate FOUC prevention — unlike `viewEnter` entrances, there is no flash-of-content concern since the animation is continuously driven by scroll position.

> **Note:** `generate()` processes all interactions in the config, not just `viewProgress`. If your config also includes `viewEnter`, `hover`, `click`, or other triggers, CSS for those is generated too.
