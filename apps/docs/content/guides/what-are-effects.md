---
pills:
  classify: Two axes
  time: Time
  scrub: Scrub
  state: State
  reference: Reference
---

# What are effects?

An effect is the visual change an interaction produces — what actually animates, and how. Every interaction connects a trigger to one or more effects; the trigger decides the *when*, the effect decides the *what*.

## Two ways to classify an effect {#classify}

Effects vary along two independent axes. Keep them separate in your head — they answer different questions.

### 1. What drives the effect (its timing model)

| Kind | Driven by | Used with triggers |
| --- | --- | --- |
| **time effect** | A fixed duration — it plays from start to finish. | `hover`, `click`, `interest`, `activate`, `viewEnter`, `animationEnd`, `scrollState` |
| **scrub effect** | Continuous progress, from scroll position or pointer movement. | `viewProgress`, `pointerMove` |
| **state effect** | A CSS state toggle, transitioned over time. | `hover`, `click`, `interest`, `activate`, `scrollState` |

`viewProgress` and `pointerMove` are the **continuous triggers**; everything else is an **event trigger**.

> [!NOTE]
> **Note:** `hover`, `click`, `interest`, `activate` and `scrollState` can drive **either** a time effect or a state effect — you choose by which fields you set (see `triggerType` vs `stateAction` below). Scrub effects are the only kind bound to specific triggers. `interest` and `activate` are the accessibility-upgraded forms of `hover` and `click` (focus as well as pointer, keyboard Enter/Space as well as click); they take the same effects.

### 2. How you describe the change (its payload)

Every effect carries **exactly one**:

- **namedEffect** — a ready-made named effect from `@wix/motion-presets` (e.g. `FadeIn`, `Pulse`, `ParallaxScroll`). Tuned and GPU-friendly. See [named effects](named-effects.md).
- **keyframeEffect** — your own WAAPI keyframes (`{ name, keyframes }`).
- **customEffect** — an imperative callback run every frame; for things CSS can't express (canvas, SVG attributes, text).
- **transition** / **transitionProperties** — CSS style toggles; these *are* what makes an effect a state effect.

Time and scrub effects animate using `@wix/motion` under the hood and can pull in presets from `@wix/motion-presets`. State effects use plain CSS transitions.

## Common fields {#common}

These fields apply to any effect:

```ts
{
  // target element key; omit to target the source element
  key?: string;
  // reference an entry in the top-level effects registry (EffectRef)
  effectId?: string;
  // ids from the conditions map; all must pass or the effect is skipped
  conditions?: string[];
  // what the effect does for users who prefer reduced motion; default 'collapse'
  reducedMotionPolicy?: 'collapse' | 'ignore' | 'cancel' | string;
  // CSS selector to refine the target to a child element
  selector?: string;
  // CSS selector for a list container (stagger across its children)
  listContainer?: string;
  // keep only the list's matching children
  listItemSelector?: string;
  // animation effects only
  composite?: 'replace' | 'add' | 'accumulate';
  fill?: 'none' | 'forwards' | 'backwards' | 'both';
}
```

`composite` and `fill` apply to **animation** effects (time and scrub), not to state effects.

### fill guidance

- **'both'** — for scroll-driven (`viewProgress`), pointer-driven (`pointerMove`), and any toggling effect (`triggerType` of `alternate`, `repeat`, or `state`). Keeps the effect applied while finished and prevents it from being garbage-collected.
- **'backwards'** — for one-shot entrances (`triggerType: 'once'`) when the element's own resting CSS already matches the final keyframe.

### composite

Controls how this effect combines with other animations on the same property: `'replace'` (the default) overrides the value beneath it, while `'add'` and `'accumulate'` stack onto it. It maps to the CSS [animation-composition](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-composition) property — see [multi-interaction compositions](multi-interaction.md) for the full treatment.

## Time effects {#time}

Play over a fixed duration. Used with `hover`, `click`, `interest`, `activate`, `viewEnter`, `animationEnd`, and `scrollState`.

```ts
{
  duration: number;     // REQUIRED, ms
  // CSS easing or a named easing from @wix/motion; default 'linear'
  easing?: string;
  delay?: number;       // ms; default 0
  iterations?: number;  // default 1; Infinity for a perpetual loop
  // default false — reverse direction every other iteration (within one playback)
  alternate?: boolean;
  reversed?: boolean;   // default false — start in the finished state
  fill?: 'none' | 'forwards' | 'backwards' | 'both';  // default 'none'
  composite?: 'replace' | 'add' | 'accumulate';       // default 'replace'
  triggerType?: 'once' | 'repeat' | 'alternate' | 'state';
  // + exactly one payload (namedEffect | keyframeEffect | customEffect)
}
```

> [!WARNING]
> `iterations: 0` is treated as `Infinity`, not as "don't play". If you want a perpetual loop, write `Infinity` and mean it; if you want the effect skipped, remove it or gate it with a condition.

### triggerType — playback behaviour

`triggerType` decides what repeated firings of the trigger mean. It defaults to `'alternate'` for `hover`, `click`, `interest`, `activate` and `scrollState`, and to `'once'` for `viewEnter`. Although `animationEnd` also defaults to `'once'`, its listener stays attached and plays the effect on each matching event.

::: columns name text text text

| triggerType | hover / interest | click / activate | viewEnter |
| --- | --- | --- | --- |
| `'alternate'` | Plays forward on enter, in reverse on leave. | First click plays; every further click reverses direction. | Plays forward on entry, in reverse on exit. |
| `'repeat'` | Restarts from the beginning on enter; cancels on leave. | Restarts from the beginning. | Restarts on each entry; resets once the element is fully out of view. |
| `'once'` | Plays once per input method. | Plays once per input method. | Plays once; the trigger is then removed. |
| `'state'` | Plays or resumes on enter (unless finished); pauses on leave, keeping its progress. | Plays or toggles play/pause while the animation is unfinished. | Plays or resumes on entry; pauses once fully out of view, keeping its progress. |

`scrollState` follows the hover column: passing the position is the enter, and scrolling back is the leave. For details of each trigger's behaviour, see [click and hover](click-hover.md), [entrance animations](viewenter.md) and [scrollState](scrollstate.md).

> [!WARNING]
> For `viewEnter`, `repeat` / `alternate` / `state` require **separate** source and target elements. Animating the observed element itself can make it leave and re-enter the viewport and re-trigger. Same source and target is safe only with `once`.

## Scrub effects {#scrub}

Driven continuously by progress rather than time. Used with `viewProgress` (scroll) and `pointerMove`.

```ts
{
  rangeStart?: RangeOffset; // viewProgress default: cover 0%
  rangeEnd?: RangeOffset;   // default: 100% of the start range
  // default 'linear', which is what you usually want for scroll
  easing?: string;
  // default 1; do not use Infinity on a scrub effect
  iterations?: number;
  // default false — reverse direction every other iteration
  alternate?: boolean;
  // default false — start from the finished state
  reversed?: boolean;
  // default 'none'; usually 'both'
  fill?: 'none' | 'forwards' | 'backwards' | 'both';
  // default 'replace'
  composite?: 'replace' | 'add' | 'accumulate';
  // pointerMove: 0.5 progress = target center; default false
  centeredToTarget?: boolean;
  // ms, smoothing on progress jumps (pointerMove inertia)
  transitionDuration?: number;
  transitionEasing?: 'linear' | 'hardBackOut' | 'easeOut' | 'elastic' | 'bounce';
  // + exactly one payload
}
```

A scrub effect has no `duration` or `delay` — progress comes from the timeline, not the clock. `RangeOffset` mirrors the CSS `animation-range` model:

```ts
type RangeOffset = {
  name?: 'entry' | 'exit' | 'contain' | 'cover' | 'entry-crossing' | 'exit-crossing';
  offset?: {
    value: number;
    unit: 'percentage' | 'px' | 'em' | 'rem' | 'vh' | 'vw' | 'vmin' | 'vmax';
  };
};
```

### Example: parallax on a hero background

```ts
// inside interactions[]
{
  key: 'hero-bg',
  trigger: 'viewProgress',
  effects: [
    {
      keyframeEffect: {
        name: 'parallax',
        keyframes: [{ transform: 'translateY(-40px)' }, { transform: 'translateY(40px)' }],
      },
      rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
      rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
      easing: 'linear',
      fill: 'both',
    },
  ],
}
```

> [!RESULT]
> **Result:** The hero background drifts from 40px above its resting position to 40px below it, exactly in step with the section's travel across the viewport — scroll back up and it rewinds.

> [!WARNING]
> `overflow: hidden` on any ancestor between the source and its scroll container silently breaks `viewProgress` — it establishes a new scroll container that the timeline does not expect. Use `overflow: clip` instead. See [scroll-driven animations](viewprogress.md).

## State effects {#state}

State effects — also called transition effects, after the `transition` field — toggle CSS styles instead of running keyframes. Used with `hover`, `click`, `interest`, `activate` and `scrollState`, which enters and leaves like `hover`.

Use `transition` when all properties share timing; use `transitionProperties` when each property needs its own duration, delay, or easing. Control behaviour with **stateAction**.

```ts
{
  key?: string;
  stateAction?: 'toggle' | 'add' | 'remove' | 'clear'; // default 'toggle'
  transition?: {
    // optional in the type, required in practice — see below
    duration?: number;
    delay?: number;
    easing?: string;
    styleProperties: { name: string; value: string }[];
  };
  // OR
  transitionProperties?: {
    name: string;
    value: string;
    // same: an entry with no duration produces no transition
    duration?: number;
    delay?: number;
    easing?: string;
  }[];
}
```

> [!WARNING]
> Set one or the other. If both are present, `transition` wins and `transitionProperties` is ignored.

> [!WARNING]
> `duration` is optional in the type, but required in practice — without it the state change is applied with no transition. The styles still land; they just land instantly. With `transitionProperties`, each entry needs its own `duration`, and entries without one are dropped.

| stateAction | hover | click |
| --- | --- | --- |
| `'toggle'` *(default)* | Add state on enter, remove on leave. | Toggle per click. |
| `'add'` | Add on enter; leave does not remove. | Add on click. |
| `'remove'` | Remove on enter. | Remove on click. |
| `'clear'` | Reset all states on enter. | Reset all states. |

### Property names

State-effect property names end up in CSS, so write them as standard **kebab-case** CSS properties (`background-color`, `border-radius`). camelCase (`backgroundColor`) is accepted too — Interact normalises either form. `keyframeEffect` keyframes are the mirror image: **camelCase** is idiomatic there (it is what WAAPI uses), and kebab-case is likewise accepted.

CSS custom properties (`--*`) are the exception on both surfaces: they are used verbatim and are case-sensitive, so `--accent-color` and `--accentColor` are two different properties.

> [!NOTE]
> **Note:** The two surfaces have opposite idiomatic forms — kebab-case for state effects, camelCase for `keyframeEffect` keyframes — and both accept either. Nothing breaks if you pick the other one. [Click and hover](click-hover.md) holds the reference state-effect example.

```ts
// inside interactions[]
{
  key: 'menu-button',
  trigger: 'click',
  effects: [
    {
      transition: {
        duration: 200,
        easing: 'ease-out',
        styleProperties: [
          { name: 'background-color', value: '#2563eb' },
          { name: 'color', value: '#ffffff' },
        ],
      },
    },
  ],
}
```

> [!RESULT]
> **Result:** Clicking the button eases it to blue with white text over 200 ms; clicking again eases it back to its stylesheet look.

## Keyframe property names and reserved keys {#keyframes}

`keyframeEffect.keyframes` uses the WAAPI keyframe format, so property names are idiomatically camelCase (`backgroundColor`, `borderRadius`). Kebab-case is accepted and normalised, so `background-color` works too.

Three keys inside a keyframe are **not** CSS property names — they keep their WAAPI meaning:

| Key | WAAPI meaning | Generated CSS |
| --- | --- | --- |
| `offset` | This keyframe's position along the timeline, 0–1. | The `@keyframes` percentage. |
| `easing` | The easing for the segment starting at this keyframe. | `animation-timing-function` |
| `composite` | How this keyframe composites with the value beneath it. | `animation-composition` |

Because `offset` is taken, the CSS `offset` shorthand has to be written **cssOffset**. Writing `offset: '10px 20px'` and expecting the CSS shorthand will not work — it is read as a (malformed) timeline position instead. The CSS `float` property follows the same convention and is written `cssFloat`.

```ts
// inside interactions[].effects[]
{
  keyframeEffect: {
    name: 'blink',
    keyframes: [
      { opacity: 0, easing: 'ease-out' }, // per-keyframe easing, not a CSS property
      { opacity: 1, offset: 0.6 },        // timeline position, not the CSS `offset` shorthand
      { opacity: 0 },
    ],
  },
  duration: 900,
}
```

## Targeting {#targeting}

By default an effect animates its interaction's **source** element. Override the target with `key` (another keyed element) or narrow it with `selector` (a child).

**Same element (most common)** — omit `key`:

```ts
// inside interactions[]
{
  key: 'cta',
  trigger: 'hover',
  effects: [
    {
      keyframeEffect: { name: 'brighten', keyframes: [{ opacity: 0.8 }, { opacity: 1 }] },
      triggerType: 'alternate',
      fill: 'both',
      duration: 200,
      easing: 'ease-out',
    },
  ],
}
```

**A different element** — set `key`:

```ts
// inside interactions[]
{
  key: 'menu-trigger', // SOURCE
  trigger: 'click',
  effects: [
    {
      key: 'mobile-menu', // TARGET
      namedEffect: { type: 'SlideIn', from: 'bottom' }, // top | right | bottom | left
      triggerType: 'alternate',
      fill: 'both',
      duration: 300,
    },
  ],
}
```

## Combining multiple effects {#combining}

A single interaction's `effects` array can hold several effects on different targets. They share the trigger and fire together:

```ts
// inside interactions[]
{
  key: 'card', // SOURCE
  trigger: 'hover',
  effects: [
    {
      // the card lifts (animate a child so the hovered card's hit-area doesn't shift)
      selector: '.card-body', // TARGET
      keyframeEffect: {
        name: 'card-lift',
        keyframes: [
          { transform: 'translateY(0)', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' },
          { transform: 'translateY(-8px)', boxShadow: '0 20px 25px rgba(0,0,0,0.15)' },
        ],
      },
      triggerType: 'alternate',
      fill: 'both',
      duration: 200,
      easing: 'ease-out',
    },
    {
      // the title changes color
      key: 'card-title', // TARGET
      keyframeEffect: { name: 'title-color', keyframes: [{ color: '#374151' }, { color: '#2563eb' }] },
      triggerType: 'alternate',
      fill: 'both',
      duration: 150,
    },
  ],
}
```

> [!RESULT]
> **Result:** Hovering the card lifts its body and deepens its shadow while the title shifts to blue slightly faster; moving away runs both in reverse.

> [!WARNING]
> Hover and click effects that change an element's **size or position** should target a **child** (`selector`) rather than the hovered element itself — otherwise the hit-area shifts and the pointer rapidly re-enters and leaves, causing jitter.

## Inline vs. the effects registry {#registry}

Write an effect inline, or define it once in the top-level `effects` registry and reference it by `effectId` (an `EffectRef`). A reference can override any field from the registry entry (target key, duration, and so on).

```ts
const config: InteractConfig = {
  effects: {
    'fade-in': {
      namedEffect: { type: 'FadeIn' },
      duration: 600,
      easing: 'ease-out',
      fill: 'backwards',
    },
  },
  interactions: [
    { key: 'item-1', trigger: 'viewEnter', effects: [{ effectId: 'fade-in' }] },
    // overrides duration to 800
    { key: 'item-2', trigger: 'viewEnter', effects: [{ effectId: 'fade-in', duration: 800 }] },
  ],
};
```

> [!RESULT]
> **Result:** Both items fade in as they scroll into view, from one shared definition — the second one just takes 200 ms longer.

## Chaining with animationEnd {#chaining}

Define the first animation in the top-level `effects` registry. Reference its id from both the entrance and the [animationEnd](animationend.md) trigger. Place the tagline outside the logo so its own completion event cannot bubble back to the logo.

```ts
const config: InteractConfig = {
  effects: {
    'logo-entrance': {
      keyframeEffect: {
        name: 'logo-in',
        keyframes: [
          { opacity: 0, transform: 'scale(0.8)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
      },
      duration: 600,
      easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      fill: 'backwards',
    },
  },
  interactions: [
    {
      key: 'logo',
      trigger: 'viewEnter',
      effects: [{ effectId: 'logo-entrance' }],
    },
    {
      key: 'logo', // SOURCE
      trigger: 'animationEnd',
      params: { effectId: 'logo-entrance' }, // wait for the effect above
      effects: [
        {
          key: 'tagline', // TARGET
          namedEffect: { type: 'SlideIn', from: 'top' },
          duration: 400,
          fill: 'backwards',
        },
      ],
    },
  ],
};
```

> [!RESULT]
> **Result:** The logo scales up as it enters the viewport; the moment it settles, the tagline slides down into place beneath it.

## customEffect for non-CSS animation {#custom}

Use a `customEffect` callback when CSS can't express the change. It receives the target and a progress value (0–1 for time and scroll triggers; a `{ x, y, … }` object for [pointerMove](pointermove.md)).

```ts
// inside interactions[]
{
  key: 'stats', // SOURCE
  trigger: 'viewEnter',
  params: { threshold: 0.5 }, // playback type goes on the effect, not here
  effects: [
    {
      key: 'counter', // TARGET
      customEffect: (element, progress) => {
        element.textContent = Math.floor(1000 * progress).toLocaleString();
      },
      triggerType: 'once',
      duration: 2000,
      easing: 'ease-out',
    },
  ],
}
```

> [!RESULT]
> **Result:** When the stats block is half visible, the counter element ticks from 0 to 1,000 over two seconds and stops there.

## Performance {#performance}

Animate properties the browser can composite cheaply — `transform` (translate, scale, rotate), `opacity` and `filter`. Avoid layout- and paint-triggering properties such as `width`, `height`, `margin`, `padding`, `top` and `left`: they force a reflow on every frame.

For 3D, prefer `transform: perspective(…)` inside your keyframes. Reach for the CSS `perspective` property only when several children need to share one perspective-origin.

Prefer a `namedEffect` over hand-written keyframes where one fits — they're tuned by `@wix/motion`:

```ts
// inside interactions[].effects[] — preferred, when a named effect fits
{ namedEffect: { type: 'FadeIn' }, duration: 300 }

// inside interactions[].effects[] — when you need motion no named effect covers
{ keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] }, duration: 300 }
```

> [!WARNING]
> Don't guess preset options. If you're unsure of a named effect's option names or accepted values, omit them and rely on defaults rather than inventing keys.

## Reduced motion {#reduced}

For users who prefer reduced motion, every effect collapses by default: it plays with a duration of 0, so the element jumps to its end state. Looping effects and scroll- or pointer-driven effects have no end state, so they are dropped. Set `reducedMotionPolicy` on an effect to choose something else — `'ignore'` to play it as authored, `'cancel'` to drop it, or the id of an entry in the `effects` map to swap in a calmer animation:

```ts
const config: InteractConfig = {
  effects: {
    'soft-fade': { namedEffect: { type: 'FadeIn' }, duration: 400, fill: 'backwards' },
  },
  interactions: [
    {
      key: 'panel',
      trigger: 'viewEnter',
      effects: [
        {
          namedEffect: { type: 'SlideIn', from: 'bottom' },
          duration: 600,
          fill: 'backwards',
          // users who prefer reduced motion get the fade instead
          reducedMotionPolicy: 'soft-fade',
        },
      ],
    },
  ],
};
```

The same field on a sequence or an interaction is the default for everything inside it, and `Interact.setup({ reducedMotionPolicy })` sets it for every instance. [Reduced motion](understanding-conditions.md#reduced) in Understanding conditions has the full rules.

To apply the reduced-motion outcome regardless of the OS setting:

```ts
Interact.setup({ forceReducedMotion: true });
```

## Timing and easing reference {#reference}

Rough starting points (tune to taste):

| Use | Duration |
| --- | --- |
| Micro-interactions (hover, click) | 100–300 ms |
| Page transitions | 300–500 ms |
| Entrance animations | 500–800 ms |
| Complex sequences | 800–1200 ms |

| Use | Easing |
| --- | --- |
| Entrances | `ease-out`, `cubic-bezier(0.16, 1, 0.3, 1)` |
| Exits | `ease-in`, `cubic-bezier(0.4, 0, 1, 1)` |
| Interactions | `ease-in-out` |
| Elastic / overshoot | `cubic-bezier(0.34, 1.56, 0.64, 1)`, or a named easing like `backOut` |

### Named easings

`easing` accepts any CSS easing value — the keywords, `cubic-bezier(…)`, `steps(…)` and `linear(…)` — and passes anything it doesn't recognise straight through to CSS. On top of that, `@wix/motion` resolves a catalogue of named easings, most of them to a tuned `cubic-bezier()`:

| Family | Names |
| --- | --- |
| Linear | `linear` |
| CSS keyword | `ease`, `easeIn`, `easeOut`, `easeInOut` |
| Sine | `sineIn`, `sineOut`, `sineInOut` |
| Quadratic | `quadIn`, `quadOut`, `quadInOut` |
| Cubic | `cubicIn`, `cubicOut`, `cubicInOut` |
| Quartic | `quartIn`, `quartOut`, `quartInOut` |
| Quintic | `quintIn`, `quintOut`, `quintInOut` |
| Exponential | `expoIn`, `expoOut`, `expoInOut` |
| Circular | `circIn`, `circOut`, `circInOut` |
| Back | `backIn`, `backOut`, `backInOut` |

The `easeIn` / `easeOut` / `easeInOut` names are camelCase aliases for the CSS `ease-in` / `ease-out` / `ease-in-out` keywords; both spellings work. `backIn`, `backOut` and `backInOut` overshoot, which is what makes `backOut` the go-to for a bit of bounce at the end of an entrance.

> [!NOTE]
> **Note:** On time and scrub effects, `easing` defaults to `linear` when you leave it out. That is right for scroll, but mechanical-looking for a time effect, so set one explicitly on anything a visitor watches. State effects default to `ease` instead.

The separate `transitionEasing` field on scrub effects is a different, much shorter list — `'linear'`, `'hardBackOut'`, `'easeOut'`, `'elastic'`, `'bounce'` — and it eases the smoothing between progress values, not the animation itself.

## See also

- [Named effects](named-effects.md)
- [Time and scrub effects](keyframe-effects.md)
- [Transition effects](transition-effects.md)
- [Custom effects](custom-effects.md)
- [Effects array and cascading logic](effects-array.md)
