---
pills:
  when: When to use
  callback: The callback
  progress: Progress
  event: By trigger
  cancellation: Cancellation
---

# Custom effects

`customEffect` is Interact's imperative escape hatch. Instead of describing an animation declaratively, you hand the runtime a JavaScript function, and it calls that function on every update with the target element and the current progress. Everything in between is up to you.

Reach for it last. `namedEffect`, `keyframeEffect`, and transition effects all compile down to CSS or to native Web Animations, they cost less at runtime, and they keep the config serializable. A custom effect is for the things those cannot express at all.

## When to use a custom effect {#when}

Prefer the declarative options first:

- [namedEffect](named-effects.md) for a registered, reusable named effect.
- [keyframeEffect](keyframe-effects.md) for standard Web Animations or CSS keyframes.
- [transition](transition-effects.md) or `transitionProperties` for stateful CSS changes.

Reach for `customEffect` when you need JavaScript to run on every update, in cases such as:

- Animating SVG attributes such as `stroke-dashoffset`.
- Updating counters or text content.
- Driving canvas, WebGL, or a third-party renderer.
- Writing progress into CSS custom properties so other rules can react to it.

## The callback {#callback}

A custom effect is a single function placed on an effect object:

```ts
// inside interactions[]
{
  customEffect: (element, progress) => {
    if (progress === null) {
      return;
    }
    (element as HTMLElement).style.opacity = String(progress);
  },
}
```

- The first argument is the resolved target element. It is typed as `Element`, so narrow it (`element as HTMLElement`, `element as HTMLCanvasElement`) when you need a more specific DOM API.
- The second argument is the current progress. Its type depends on the trigger — see [the progress argument](#progress).
- The callback receives exactly these two arguments, and its return value is ignored.
- `customEffect` is mutually exclusive with `namedEffect` and `keyframeEffect`. An effect must define exactly one of the three.

A custom effect uses the same targeting and condition fields as other effects. Use `duration` and `easing` for time effects, or `centeredToTarget` for pointer movement. For a scroll window, set [`rangeStart` and `rangeEnd`](#scroll).

> [!NOTE]
> **Note:** A `customEffect` holds a function, so a config that uses one is no longer JSON-serializable. If your config has to travel as JSON — stored in a CMS, sent over the wire, or produced by a model — stay with `namedEffect`, `keyframeEffect`, and transition effects, and keep `customEffect` for configs authored directly in JavaScript or TypeScript.

## The progress argument {#progress}

| Trigger | Kind | Progress argument |
| --- | --- | --- |
| `viewEnter`, `hover`, `click`, `activate`, `interest`, `animationEnd`, `scrollState` | event trigger | `number \| null`, driven by the effect's duration. |
| `viewProgress` | continuous trigger | `number \| null`, driven by scroll position. |
| `pointerMove` | continuous trigger | A 2D progress object, never `null`. |

## Custom effects with event triggers {#event}

For `viewEnter`, `hover`, `click`, `activate`, `interest`, `animationEnd`, and `scrollState`, the effect is a time effect and `progress` is a `number | null`:

- **0** — the effect is at its start.
- **1** — the effect is complete.
- **null** — the animation is not running: it has been cancelled, or it sits outside its active interval. Handle `null` before you treat `progress` as a number.

### Example: counting up to a number when a section scrolls into view {#ex-count}

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'stat',
      trigger: 'viewEnter',
      effects: [
        {
          duration: 1200,
          easing: 'ease-out',
          customEffect: (element, progress) => {
            const value = progress === null ? 0 : Math.round(2500 * progress);
            element.textContent = value.toLocaleString();
          },
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="stat">
  <p class="stat-value">0</p>
</interact-element>
```

> [!RESULT]
> **Result:** The number reads 0 until the paragraph scrolls into view. It then ticks up to 2,500 over 1.2 seconds, decelerating as it approaches the final figure, and stays there.

## Custom effects with viewProgress {#scroll}

On `viewProgress`, the callback receives a number or `null`. Scrolling back reverses progress. Use `rangeStart` and `rangeEnd` to choose the part of the pass that maps to 0–1, as for any other [scroll effect](viewprogress.md). With `fill: 'both'`, the callback receives 0 before the range and 1 after it. This example draws between 10% and 90% of the pass.

> [!NOTE]
> **Note:** Ranges on a `customEffect` need Interact 2.9.0 or later. Earlier versions ignore them in browsers with native `ViewTimeline` and report progress over the full pass.

### Example: drawing an SVG line as the visitor scrolls {#ex-draw}

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'chart',
      trigger: 'viewProgress',
      effects: [
        {
          rangeStart: { name: 'cover', offset: { value: 10, unit: 'percentage' } },
          rangeEnd: { name: 'cover', offset: { value: 90, unit: 'percentage' } },
          fill: 'both',
          customEffect: (element, progress) => {
            const path = element.querySelector('.chart-path') as SVGPathElement | null;
            if (!path) return;

            // null means the animation was cancelled
            path.style.strokeDashoffset = String(100 * (1 - (progress ?? 0)));
          },
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="chart">
  <svg class="chart" viewBox="0 0 400 200">
    <path class="chart-path" pathLength="100" d="M0 180 L120 90 L260 130 L400 20" />
  </svg>
</interact-element>
```

```css CSS
.chart-path {
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
}
```

> [!RESULT]
> **Result:** The chart line is invisible until the SVG is 10% of the way through its pass across the viewport. From there it draws itself from left to right, reaching full length at 90%, and it retracts again if the visitor scrolls back up.

## Custom effects with pointerMove {#pointer}

Register `CustomMouse` from `@wix/motion-presets` before creating the runtime. Interact uses that factory to deliver pointer updates to your callback. The `web` field accepts the factory in strict TypeScript.

[pointerMove](pointermove.md) hands the callback a 2D progress object instead of a number. This is the `Progress` type from `@wix/motion`:

```ts
type Progress = {
  x: number;
  y: number;
  v?: { x: number; y: number };
  active?: boolean;
};
```

- `x` and `y` — the normalized pointer position within the hit area, from 0 to 1.
- `v` — the optional velocity vector.
- `active` — whether the pointer is currently inside the hit area.

Two things are specific to custom effects here:

- The callback is never called with `null`. Pointer effects have no cancellation signal — see [cancellation and reset](#cancellation).
- The `axis` trigger param is ignored. It only narrows a `keyframeEffect` to one axis; a custom effect always receives both.

For the trigger's own options — `hitArea`, `axis`, `centeredToTarget`, and the smoothing options — see [pointerMove](pointermove.md).

### Example: a canvas glow that follows the pointer {#ex-glow}

```ts Config
import { Interact, type InteractConfig } from '@wix/interact/web';
import { CustomMouse } from '@wix/motion-presets';

Interact.registerEffects({ CustomMouse: { web: CustomMouse } });

const config: InteractConfig = {
  interactions: [
    {
      key: 'card',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      effects: [
        {
          fill: 'both',
          customEffect: (element, progress) => {
            const canvas = element as HTMLCanvasElement;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const x = canvas.width * progress.x;
            const y = canvas.height * progress.y;

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const glow = ctx.createRadialGradient(x, y, 0, x, y, 120);
            glow.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
            glow.addColorStop(1, 'rgba(255, 255, 255, 0)');

            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          },
        },
      ],
    },
  ],
};

Interact.create(config);
```

```html Markup
<interact-element data-interact-key="card">
  <canvas class="card-glow" width="600" height="400"></canvas>
</interact-element>
```

> [!RESULT]
> **Result:** A soft white halo tracks the pointer across the card, brightest directly under the cursor and fading out about 120 pixels away. The halo stops updating once the pointer leaves the card, leaving the last frame painted.

## Cancellation and reset {#cancellation}

When a time effect or a `viewProgress` effect is cancelled, the runtime calls the callback one final time with `progress === null`. Treat that as your reset hook. It fires when:

- The interaction is torn down — the keyed element is disconnected, or `Interact.destroy()` runs.
- A `repeat` hover is cancelled on leave. Restarting a `repeat` click rewinds to 0 without cancelling.

Use it to clear inline styles, restore text content, reset CSS custom properties, and return the element to a neutral visual state.

> [!WARNING]
> `pointerMove` effects never receive `null`. Whatever a pointer-driven custom effect last wrote to the DOM stays there after the interaction is destroyed, so undo it yourself if that matters.

### Example: clearing a canvas when the effect is cancelled {#ex-clear}

```ts
// inside interactions[]
{
  customEffect: (element, progress) => {
    const canvas = element as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (progress === null) {
      return;
    }

    ctx.fillRect(0, 0, canvas.width * progress, 8);
  },
}
```

> [!RESULT]
> **Result:** A bar fills across the top of the canvas as the effect plays. The moment the effect is cancelled, the canvas is wiped and no bar remains.

## When a custom effect is not enough {#notenough}

A custom effect can only reach elements that already exist. When the markup you want to animate has to be created first — per-character spans for a staggered text animation, an injected overlay — a plugin is the next escape hatch. Plugins run at connect time, before the interaction's effects are set up, so the DOM they create is available to the effects that follow. See [plugins](plugins.md).

## See also

- [What are effects?](what-are-effects.md)
- [Time and scrub effects](keyframe-effects.md)
- [pointerMove](pointermove.md)
- [Scroll-driven animations](viewprogress.md)
