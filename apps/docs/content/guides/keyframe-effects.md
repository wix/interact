---
pills:
  time: Time effects
  writing: Writing keyframes
  scrub: Scrub effects
  ranges: Ranges
  ex-parallax: Example
---

# Time and scrub effects

Time effects and scrub effects are the two animated effect kinds. A time effect plays over a fixed duration and is started by an event trigger (`viewEnter`, `click`, `hover`, `animationEnd`, `scrollState`). A scrub effect has no duration: its progress is driven continuously by a continuous trigger (`viewProgress`, `pointerMove`).

Both kinds carry exactly one payload — a `namedEffect`, a `keyframeEffect`, or a `customEffect`. This page covers the first two, with an emphasis on writing keyframes by hand.

## Time effects {#time}

Time effects are traditional time-based animations, suited to entrance effects, hover interactions, and click responses.

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `duration` | `number` | *required* | Playback length in milliseconds. |
| `easing` | `string` | 'linear' | CSS easing string, or a named easing from `@wix/motion`. |
| `delay` | `number` | 0 | Milliseconds to wait before the animation starts. |
| `iterations` | `number` | 1 | How many times to repeat. `Infinity` loops forever. |
| `alternate` | `boolean` | false | Reverse direction on every other iteration. |
| `reversed` | `boolean` | false | Start from the finished state and play backwards. |
| `fill` | `'none' \| 'forwards' \| 'backwards' \| 'both'` | 'none' | Which end state persists outside the active period. |
| `triggerType` | `'once' \| 'repeat' \| 'alternate' \| 'state'` | 'once' for `viewEnter`, 'alternate' for `hover`, `click` and `scrollState` | Playback behaviour on re-trigger. |
| `composite` | `'replace' \| 'add' \| 'accumulate'` | 'replace' | How this effect combines with others animating the same property. |

### Named effects

Named effects are pre-built animations from [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets), or effects registered with `Interact.registerEffects()`:

```ts
// inside an interaction's effects[]
{
  key: 'my-element',
  namedEffect: { type: 'FadeIn' }, // predefined animation
  duration: 800,
  easing: 'ease-out',
  delay: 200,
  iterations: 1,
  fill: 'forwards',
}
```

See [named effects](named-effects.md) for the preset inventory and each preset's options.

### Keyframe effects

Use a `keyframeEffect` when you need a custom animation that no named effect covers. The payload takes a `name`, used to generate the underlying CSS `keyframes` rule, and a `keyframes` array of WAAPI-style keyframe objects.

```ts
// inside an interaction's effects[]
{
  key: 'custom-animation',
  keyframeEffect: {
    name: 'custom-animation',
    keyframes: [
      { transform: 'scale(1) rotate(0deg)', opacity: 1, backgroundColor: '#ff0000' },
      { transform: 'scale(1.2) rotate(180deg)', opacity: 0.8, backgroundColor: '#0000ff' },
    ],
  },
  duration: 600,
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
}
```

> [!WARNING]
> Give every `keyframeEffect` a unique `name` within the config, so its generated `keyframes` rule does not collide with another effect. [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) reports a reused name as a warning.

### Example: card entrance on scroll {#ex-card}

A `viewEnter` trigger with a custom `keyframeEffect`: the card fades and scales in the first time it enters the viewport, using a custom easing curve instead of a named effect.

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'product-card',
      trigger: 'viewEnter',
      params: { threshold: 0.3 },
      effects: [
        {
          keyframeEffect: {
            name: 'card-entrance',
            keyframes: [
              { opacity: 0, transform: 'translateY(60px) scale(0.9)' },
              { opacity: 1, transform: 'translateY(0) scale(1)' },
            ],
          },
          duration: 800,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)', // custom easing
          fill: 'forwards',
        },
      ],
    },
  ],
};
```

```html Markup
<article class="product-card" data-interact-key="product-card">
  <img src="/trail-runner.jpg" alt="Trail runner sneaker" />
  <h3>Trail Runner</h3>
  <p>$120</p>
</article>
```

> [!RESULT]
> **Result:** Nothing happens until 30% of the card is inside the viewport. From that moment the card takes 800ms to fade from transparent to opaque while rising 60px and growing from 90% to full size, decelerating sharply at the end. `fill: 'forwards'` holds the final frame, and the default `triggerType` of `'once'` means it never replays.

> [!NOTE]
> **Note: Accessibility** — for users who prefer reduced motion, a `keyframeEffect` entrance collapses by default: it jumps to its final keyframe instead of animating. To play a gentler version instead — for example, a plain opacity fade in place of transform-heavy keyframes — register that version in the `effects` map and name its id in the effect's `reducedMotionPolicy`, the same technique used for named effects. See [Reduced motion](understanding-conditions.md#reduced).

## Writing keyframes {#writing}

Property names inside `keyframes` may be written in **camelCase** (`backgroundColor`) or **kebab-case** (`background-color`); both are accepted and normalised. Prefer camelCase here — it is the form the Web Animations API uses.

This is the mirror image of [state effects](transition-effects.md), where the same two forms are accepted but kebab-case is idiomatic because those values are written straight into CSS. See [what are effects?](what-are-effects.md) for how the two surfaces relate.

CSS custom properties (`--*`) are used verbatim and are case-sensitive: `--Brand-Hue` and `--brand-hue` are different properties.

### Keys that are not CSS properties

Four keys inside a keyframe object keep their WAAPI meaning instead of being treated as CSS properties:

| Key | Meaning | In the generated CSS |
| --- | --- | --- |
| `offset` | Position of this keyframe in the timeline, 0–1. | The keyframe percentage. |
| `easing` | Timing function for the segment starting at this keyframe. | `animation-timing-function` |
| `composite` | How this keyframe composites with underlying values. | `animation-composition` |
| `cssOffset` | The CSS `offset` shorthand (motion path). | `offset` |

`float` is the fifth special case: write it as `cssFloat`, exactly as WAAPI requires.

> [!WARNING]
> `offset: '10px 20px'` does not set a motion path. `offset` is read as this keyframe's position in the timeline, so a value that is not a number between 0 and 1 produces a broken `keyframes` rule. Write the CSS shorthand as `cssOffset: '10px 20px'`.

Offsets you do supply are interpolated: the first keyframe defaults to 0, the last to 1, and keyframes between two given offsets are spread evenly. Offsets must not decrease from one keyframe to the next.

## Scrub effects {#scrub}

Scrub effects are progress-based animations that follow scroll position ([viewProgress](viewprogress.md)) or pointer position ([pointerMove](pointermove.md)) instead of a clock. They take no `duration` and no `delay`.

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `rangeStart` | `RangeOffset` | cover 0% | Where in the scroll range the effect begins. |
| `rangeEnd` | `RangeOffset` | 100% of the start range | Where in the scroll range the effect ends. |
| `easing` | `string` | 'linear' | Usually left at `'linear'` for scroll. |
| `fill` | `'none' \| 'forwards' \| 'backwards' \| 'both'` | 'none' | Use `'both'` to hold the end state outside the range. |
| `composite` | `'replace' \| 'add' \| 'accumulate'` | 'replace' | How this effect combines with others on the same property. |
| `centeredToTarget` | `boolean` | false | `pointerMove` only: 0.5 progress lands on the target's centre. |
| `transitionDuration` | `number` | none | `pointerMove` only: milliseconds of smoothing between progress updates. |
| `transitionEasing` | `'linear' \| 'hardBackOut' \| 'easeOut' \| 'elastic' \| 'bounce'` | 'linear' | Easing for that smoothing transition. |

### Basic scrub effect

```ts
// inside an interaction's effects[]
{
  key: 'parallax-bg',
  keyframeEffect: {
    name: 'parallax',
    keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(-200px)' }],
  },
  // no duration — progress comes from the trigger
  easing: 'linear',
  rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
  rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
}
```

### Range configuration {#ranges}

`rangeStart` and `rangeEnd` both take a `{ name, offset }` shape. `name` selects which part of the scroll range to anchor to:

| name | Anchors to |
| --- | --- |
| `cover` | The full visibility span, from the first pixel entering to the last pixel leaving. |
| `contain` | While the element is fully contained in the viewport. Typical with a `position: sticky` container. |
| `entry` | The phase while the element is entering the viewport. |
| `exit` | The phase while the element is leaving the viewport. |
| `entry-crossing` | From the element's leading edge entering to its leading edge reaching the opposite side. |
| `exit-crossing` | From the element's trailing edge reaching the start to its trailing edge leaving. |

Both boundaries are optional. `rangeStart.name` defaults to `cover`, and `rangeEnd.name` defaults to the start range’s name. `offset` is `{ unit, value }` and shifts the anchor point within that named range: `unit` is `'percentage'` or a length unit (`'px'`, `'em'`, `'rem'`, `'vh'`, `'vw'`, `'vmin'`, `'vmax'`). The pair maps to the CSS [animation-range](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-range) syntax.

> [!NOTE]
> **Tip:** The default `fill` is `'none'`, so the effect snaps back to the element's own styles once `rangeEnd` is passed. Add `fill: 'both'` to hold the end state.

```ts
// inside an interaction's effects[]
{
  key: 'fade-element',
  keyframeEffect: {
    name: 'fade',
    keyframes: [{ opacity: 1 }, { opacity: 0 }],
  },
  // start at 30% of the range
  rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 30 } },
  // end at 80% of the range
  rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 80 } },
  fill: 'both',
}
```

### Pointer-driven scrub effects

A `pointerMove` trigger drives a scrub effect from pointer position. Its params — `hitArea` and `axis` — are documented in full on [pointerMove](pointermove.md), along with `centeredToTarget` and the `transitionDuration` / `transitionEasing` smoothing fields. What is specific to a `keyframeEffect` here:

- A `keyframeEffect` maps a **single** pointer axis to 0–1 progress. That axis comes from `params.axis`, which defaults to `'y'`. The first keyframe sits at the start edge of the hit area and the last at the opposite edge.
- For two-dimensional tracking, use a mouse `namedEffect` or a [customEffect](custom-effects.md) — both receive the full 2D progress object — or pair two interactions, one per axis, and combine them with `composite: 'add'`.
- Pointer effects ignore `duration`, `delay`, `triggerType`, `rangeStart`, and `rangeEnd` — the pointer position is the timeline. Smoothing is configured with `transitionDuration` and `transitionEasing` on the effect; see [pointerMove](pointermove.md).
- Prefer `fill: 'both'` so the effect holds its position between updates.

> [!NOTE]
> **Note:** By default, pointer-driven effects are dropped for users who prefer reduced motion. See [Reduced motion](understanding-conditions.md#reduced).

### Example: parallax hero section {#ex-parallax}

A single `viewProgress` trigger drives two keyframe effects at different range offsets, so the background moves more slowly than the foreground text.

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'hero-section', // SOURCE
      trigger: 'viewProgress',
      effects: [
        {
          key: 'hero-bg', // TARGET — background image, moves slower
          keyframeEffect: {
            name: 'image-parallax',
            keyframes: [
              { transform: 'translateY(0)' },
              { transform: 'translateY(-150px)' },
            ],
          },
          easing: 'linear',
          fill: 'both',
          rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
          rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
        },
        {
          key: 'hero-text', // TARGET — headline, fades out faster
          keyframeEffect: {
            name: 'text-fade',
            keyframes: [
              { opacity: 1, transform: 'translateY(0)' },
              { opacity: 0, transform: 'translateY(-50px)' },
            ],
          },
          easing: 'linear',
          fill: 'both',
          rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 20 } },
          rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 60 } },
        },
      ],
    },
  ],
};
```

```html Markup
<section class="hero" data-interact-key="hero-section">
  <img class="hero__bg" src="/mountains.jpg" alt="" data-interact-key="hero-bg" />
  <div class="hero__text" data-interact-key="hero-text">
    <h1>Above the clouds</h1>
    <p>Trails for every season.</p>
  </div>
</section>
```

```css CSS
.hero {
  position: relative;
  min-height: 90vh;
  overflow: clip; /* never `overflow: hidden` — it breaks viewProgress */
}

.hero__bg {
  position: absolute;
  inset: -10% 0;
  width: 100%;
  height: 120%;
  object-fit: cover;
}

.hero__text {
  position: relative;
  padding: 6rem 2rem;
}
```

> [!RESULT]
> **Result:** As the visitor scrolls the hero through the viewport, the mountain image drifts up by 150px across the whole pass, while the headline starts fading and lifting only a fifth of the way in and is gone by 60%. Because the two elements move at different rates, the image reads as sitting further back. `fill: 'both'` keeps both elements at their end positions once the section has passed.

## See also

- [What are effects?](what-are-effects.md)
- [Named effects](named-effects.md)
- [Scroll-driven animations](viewprogress.md)
- [pointerMove](pointermove.md)
- [Transition effects](transition-effects.md)
