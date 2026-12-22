---
shortTitle: pointerMove
pills:
  params: Parameters
  options: Options
  caveats: Caveats
  examples: Examples
---

::: hero

[POINTER MOVE · NAMED EFFECT](../../visual-examples/pointermove-named-ellipse-stack-no-custom-effect.html "Three tilted ellipses that drift apart as the pointer leaves the middle of the board")

# Pointer-driven animations (pointerMove)

`pointerMove` drives an effect continuously from the pointer's position. Reach for it when the animation has to react the instant the pointer moves: card tilts, cursor followers, spotlights, magnetic buttons, and pointer parallax.

Like [scroll-driven animations](viewprogress.md), `pointerMove` is a continuous trigger — the pointer position sets the effect's progress directly, so there is no duration to configure. Unlike every other trigger, its progress is two-dimensional.

> [!WARNING]
> For users who prefer reduced motion, `pointerMove` effects are dropped by default — a pointer-driven effect has no end state to jump to. Set `reducedMotionPolicy: 'ignore'` on an effect to keep it. See [Reduced motion](understanding-conditions.md#reduced).

## How it works {#how}

Interact attaches a passive `pointermove` listener to the hit area — either the source element or the viewport — and recomputes progress once per animation frame. `(0, 0)` is the top-left corner of the hit area and `(1, 1)` is its bottom-right corner, and both coordinates are clamped to the 0–1 range.

There is no pointer timeline in CSS, so pointer effects are always driven from JavaScript rather than handed off to the browser's compositor like a scroll-driven `ViewTimeline` can be.

The progress passed to an effect is an object, not a single number:

```ts
{
  x: number;                    // horizontal progress, clamped to 0–1
  y: number;                    // vertical progress, clamped to 0–1
  v?: { x: number; y: number }; // pointer velocity per axis, signed
  active?: boolean;             // whether the pointer is inside the hit area
}
```

A `namedEffect` or a `customEffect` receives the whole object. A `keyframeEffect` interpolates a single number, so it uses only the axis selected by the trigger's `axis` param.

## Trigger parameters {#params}

These go in `params` on the `pointerMove` interaction. This is the canonical reference for both — other pages link here.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `hitArea` | `'root' \| 'self'` | 'root' | Where pointer movement is tracked and what progress is measured against. |
| `axis` | `'x' \| 'y'` | 'y' | Which axis a `keyframeEffect` maps onto its 0–1 progress. |

### hitArea

- `'self'` tracks the pointer inside the **source element's** box. Progress is measured against that element's width and height, and `active` is false while the pointer is outside it. The source has to receive pointer events, so never give it `pointer-events: none`.
- `'root'` tracks the pointer anywhere in the **viewport**, and progress is measured against the viewport's width and height. It is also the effective default: when `hitArea` is omitted, Interact passes no root element to the pointer tracker and the tracker falls back to the viewport.

`'root'` never means "the nearest ancestor" or "the element the interaction is keyed to". The only way to scope tracking to the source element is `hitArea: 'self'`.

> [!NOTE]
> **Tip:** Set `hitArea` explicitly even when you want the default, so the tracked area is obvious to the next reader.

### axis

- `'x'` maps horizontal position to progress, `'y'` maps vertical position. Omitting `axis` gives `'y'`.
- `axis` only affects a `keyframeEffect`. A `namedEffect` and a `customEffect` receive both coordinates and ignore it.
- To drive keyframes from both axes, declare two interactions — one per axis — and combine their output with `composite`. See [the two-axis example](#ex-compose) below.

## Effect-level options {#options}

Pointer effects are scrub effects, so they take the usual scrub fields (`easing`, `fill`, `iterations`, `alternate`, `reversed`, `composite`) plus three options that only mean something under `pointerMove`. All three are set on the **effect**, not in the trigger `params`.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `centeredToTarget` | `boolean` | false | Remap progress so that `(0.5, 0.5)` lands on the target's center instead of the hit area's center. |
| `transitionDuration` | `number` | 0 | Milliseconds the effect takes to catch up with the pointer. `0` follows the pointer immediately. |
| `transitionEasing` | `'linear' \| 'hardBackOut' \| 'easeOut' \| 'elastic' \| 'bounce'` | 'linear' | How that catch-up transition progresses. |

`centeredToTarget: false` measures progress against the hit area alone, so 0.5 on each axis is the center of the source element or of the viewport. `centeredToTarget: true` keeps the ends of the range on the hit area's edges but pins the midpoint to the target's center — which is what you want when the source is a large hit area and the target is a smaller element sitting off-center inside it.

Short `transitionDuration` values of 100–300 soften movement; larger values produce noticeable, deliberate lag.

> [!NOTE]
> **Note:** All three options work with every payload. A mouse `namedEffect` applies the smoothing as a CSS transition on the properties it writes; for a `keyframeEffect` or a `customEffect`, Interact eases the pointer progress itself toward each new position.

## Caveats {#caveats}

A **flash of unstyled content (FOUC)** can appear when the target first renders in its base style and only snaps into place once the pointer interaction starts. For a `keyframeEffect`, set `fill: 'both'` and give the target a base style that matches the effect's first keyframe, so it never jumps between states.

Jitter happens when an effect moves its own hit area: the target shifts out from under the pointer, the pointer leaves the hit area, the effect resets, and the cycle repeats.

> [!CRITICAL]
> Never use the same element as both source and target with `hitArea: 'self'` when the effect changes size or position (`transform: translate(…)`, `scale(…)`). Keep the hit area stationary and animate a child element or a separate target instead.

`pointerMove` also has nothing to track on a touch-only device. Gate the interaction behind a `(hover: hover)` media condition so it never registers there, and fall back to `viewEnter` or `viewProgress` if the page needs motion on touch.

## Examples {#examples}

### Example: named effect {#ex-named}

Three concentric ellipses, identically tilted, that drift apart as the pointer leaves the middle of the board — and **the example contains no animation code at all**. Each layer is driven by one registered mouse `namedEffect`: `AiryMouse` gives the outline ring a short travel plus a rotation ramped across pointer x, `BlobMouse` sends the solid ellipse furthest and squashes its two axes independently, and `SkewMouse` with `inverted: true` sends the hatched one the opposite way while shearing it. One interaction, three targets, and the library owns the pace.

Two choices in it are worth borrowing. The three `transitionDuration` values differ on purpose — 200ms, 320 and 420 — so the layers arrive in the order they travel, which is what reads as depth. And each effect targets a **zero-size anchor** wrapping the visible ellipse rather than the ellipse itself: every mouse preset overwrites its target's whole `transform`, so a resting tilt can only survive on an element no effect owns.

::: release

```ts Config
import { Interact, type InteractConfig } from '@wix/interact/web';
import { AiryMouse, BlobMouse, SkewMouse } from '@wix/motion-presets';

// A Mouse preset's `travel` is the HALF-travel: the preset maps pointer
// progress 0..1 onto -travel..+travel, so the value is what the layer
// reaches at an edge and 0 is the middle of the board. In vmin, so it
// tracks the tile at every size without measuring anything in script.
const px = (n: number) => `${(n * 100 / 493).toFixed(3)}vmin`;

const config: InteractConfig = {
  // Switched off where there is no hovering pointer, so the board rests
  // at a complete drawing on a touch screen instead of half a pose.
  conditions: {
    'has-pointer': { type: 'media', predicate: '(hover: hover)' },
  },
  interactions: [
    {
      key: 'ne-board',        // SOURCE — the board, and it never moves
      trigger: 'pointerMove',
      conditions: ['has-pointer'],
      // progress is read across the SOURCE, so the mapping stays the
      // design's at every frame shape
      params: { hitArea: 'self' },
      effects: [
        // One preset per layer. TARGETS are children, never the source —
        // moving the source would drag its own hit area out from under
        // the pointer and jitter.
        {
          selector: '.ne-ring',
          namedEffect: { type: 'AiryMouse',
            travel: px(45), angle: 90, direction: 'both' },
          transitionDuration: 320, transitionEasing: 'easeOut',
        },
        {
          selector: '.ne-solid',
          namedEffect: { type: 'BlobMouse',
            travel: px(170), scale: 0.42 },
          transitionDuration: 200, transitionEasing: 'easeOut',
        },
        {
          selector: '.ne-hatch',
          namedEffect: { type: 'SkewMouse', inverted: true,
            travel: px(130), angle: 25, direction: 'both' },
          transitionDuration: 420, transitionEasing: 'easeOut',
        },
      ],
    },
  ],
};

// Keep each preset’s schema available to the validator.
Interact.registerEffects({
  AiryMouse: { web: AiryMouse, ...AiryMouse },
  BlobMouse: { web: BlobMouse, ...BlobMouse },
  SkewMouse: { web: SkewMouse, ...SkewMouse },
});
Interact.create(config);
```

```html Markup
<!-- Each layer is an ANCHOR (zero-size, the effect's target) wrapping a
     SHAPE (the tilted ellipse, which no effect ever touches). -->
<interact-element data-interact-key="ne-board">
  <div class="ne-board">

    <div class="ne-anchor ne-ring">
      <div class="ne-shape ne-ring-shape"></div>
    </div>

    <div class="ne-anchor ne-solid">
      <div class="ne-shape ne-solid-shape"></div>
    </div>

    <!-- the hatch is a tilted ellipse CLIPPING an untilted set of
         diagonals, so the shear reads on the lines -->
    <div class="ne-anchor ne-hatch">
      <div class="ne-shape ne-hatch-shape">
        <div class="ne-hatch-fill"></div>
      </div>
    </div>

  </div>
</interact-element>
```

```css CSS
/* An anchor is ZERO-SIZE, at the point where all three ellipses are
   concentric. That matters twice: the transform-origin of a point IS
   that point, so a preset's scale and skew pivot on the stack's centre
   rather than on some box the ellipse would have to agree with; and the
   anchor has no geometry of its own to be distorted, only the shape it
   carries. */
.ne-anchor {
  position: absolute;
  left: 50.91u; top: 47.97u;   /* the stack centre */
  width: 0; height: 0;
}

/* THE REST POSE LIVES HERE, and it has to: every mouse preset writes the
   whole `transform` inline on its target, so a resting tilt survives only
   on an element no effect owns. This is what the board shows before the
   first pointer event, on a touch device, and under reduced motion.

   `translate` applies before `rotate`, so the -50% centres the ellipse on
   the anchor point and the rotation then spins it about its own centre. */
.ne-shape {
  position: absolute; left: 0; top: 0;
  translate: -50% -50%;
  rotate: -49deg;
  border-radius: 50%;
}

/* The ring's interior is OPAQUE, and that is measured rather than assumed:
   inside it the dot lattice is absent, while between the hatch's lines the
   dots show at full density. So the ring occludes and the hatch does not. */
.ne-ring-shape {
  width: 42.11u; height: 24.46u;
  background: #111111; border: 1px solid #ffd882;
}
```

:::

### Example: composing two keyframe effects {#ex-compose}

A `keyframeEffect` follows one axis. To respond to both axes, create two interactions — one per axis — and combine their transforms with `composite: 'add'`, so they **sum** on the same element instead of overwriting each other.

Here an **×** follows the pointer across a field. Its position is the sum of two translates — one driven by the x axis, one by the y — both added onto a single marker: that is the `composite`. Two more keyframe effects ride the same axes onto *different* properties — the cells round from square to circle across x, and fade from gold to black down y — and those need no `composite`, because effects only collide when they animate the *same* property.

::: example #pmFieldPreview

[POINTER MOVE](../../visual-examples/pointermove-shape-color-field-no-custom-effect.html "An × that follows the pointer, rounding square→circle across x and fading gold→black down y")

```ts Config
const config = {
  interactions: [
    {
      key: 'pm-field',        // SOURCE — the board
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      effects: [
        // both target the SAME marker; travel-x adds the horizontal translate
        { selector: '.pm-marker', effectId: 'travel-x' },
        { listContainer: '.pm-cells', effectId: 'corner' },   // square → circle
      ],
    },
    {
      key: 'pm-field',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'y' },
      effects: [
        { selector: '.pm-marker', effectId: 'travel-y' },   // vertical translate
        { listContainer: '.pm-cells', effectId: 'fill' },     // gold → black
      ],
    },
  ],
  effects: {
    // composite: 'add' — the two translates SUM on .pm-marker's transform, so x and
    // y together place the × anywhere in the field. fill: 'none' rests at the base
    // (the field centre), which is why the offsets below are symmetric around 0.
    'travel-x': {
      keyframeEffect: { name: 'travel-x', keyframes: [
        { transform: 'translate(-35.85vmin, 0)' },
        { transform: 'translate( 35.85vmin, 0)' },
      ] },
      composite: 'add', fill: 'none',
      transitionDuration: 220, transitionEasing: 'elastic',
    },
    'travel-y': {
      keyframeEffect: { name: 'travel-y', keyframes: [
        { transform: 'translate(0, -24.5vmin)' },
        { transform: 'translate(0,  24.5vmin)' },
      ] },
      composite: 'add', fill: 'none',
      transitionDuration: 220, transitionEasing: 'elastic',
    },
    // different properties, so NO composite needed — they cannot collide
    'corner': {
      keyframeEffect: { name: 'corner', keyframes: [
        { borderRadius: '0%' }, { borderRadius: '50%' },
      ] },
      fill: 'none', transitionDuration: 220, transitionEasing: 'elastic',
    },
    'fill': {
      keyframeEffect: { name: 'fill', keyframes: [
        { backgroundColor: '#ffd882' }, { backgroundColor: '#111111' },
      ] },
      fill: 'none', transitionDuration: 220, transitionEasing: 'elastic',
    },
  },
};

Interact.create(config);
```

```html Markup
<!-- One marker holds the POSITION; the nine cells are its children. Both travel
     effects target .pm-marker, so their translates compose there. -->
<interact-element data-interact-key="pm-field">
  <div class="pm-board">                <!-- the field / source -->
    <div class="pm-marker">             <!-- travel-x + travel-y SUM here -->
      <div class="pm-cells">
        <i class="pm-cell"></i>      <!-- ×9, arranged as the × -->
      </div>
    </div>
  </div>
</interact-element>
```

```css CSS
/* The marker's BASE transform is the field centre; the two additive travels are
   symmetric offsets from it, so with fill: 'none' the × rests dead-centre. */
.pm-marker {
  transform: translate(50.46vmin, 47.99vmin);   /* field centre */
}
/* Pointer position controls corner and fill. The full demo also rotates the cells on hover. */
.pm-cell {
  width: 2.52vmin; aspect-ratio: 1;
  background-color: #584d33;      /* rest tone */
  border: 1px solid #ffd882;
  border-radius: 32%;
}
```

:::

### Example: custom effect {#ex-custom}

Use a `customEffect` when the result depends on the pointer's path, not just its current position. Sweep through the thirteen faces below, then stop moving the pointer. Each face keeps swinging, and the shorter strings swing faster than the longer ones.

Register `CustomMouse` before calling `Interact.create()` so the `pointerMove` effect receives both coordinates. The effect converts them to SVG units and pushes the faces near the pointer's path. A separate `viewEnter` effect advances the pendulums and redraws the SVG. With `triggerType: 'state'`, it pauses when the board leaves the viewport and resumes when it returns.

The time effect runs in one-second iterations. Subtracting successive progress values and wrapping at 1 gives the elapsed fraction of a second, even across an iteration boundary. Once the faces settle, the effect skips the physics and drawing.

Replay uses a third effect, triggered by `activate`, to trace a curved path through the faces in 1.5 seconds. Focus the board and press Enter or Space to try it. With reduced motion, Replay returns the faces to rest. The pointer and time effects opt out of the default cancellation so the rig can still respond to dragging with stronger damping.

::: example #pmSmileyPreview

[POINTER MOVE](../../visual-examples/pointermove-smiley-mobile.html "A hanging mobile of thirteen smiley faces that swing when the pointer sweeps through them")

```ts Config {partial}
import { Interact, type InteractConfig } from '@wix/interact/web';
import { CustomMouse } from '@wix/motion-presets';

const VIEW = 493;
const CYCLE = 1000;
let pointer: { x: number; y: number } | null = null;
let previous: number | null = null;
const config: InteractConfig = {
  conditions: {
    'has-pointer': { type: 'media', predicate: '(hover: hover)' },
  },
  interactions: [
    {
      key: 'sm-mobile',
      trigger: 'pointerMove',
      conditions: ['has-pointer'],
      params: { hitArea: 'self' },
      effects: [{
        selector: '.sm-mobile',
        fill: 'both',
        reducedMotionPolicy: 'ignore',
        customEffect: (_el, progress) => {
          if (!progress || progress.active === false) return forget();
          const at = { x: progress.x * VIEW, y: progress.y * VIEW };
          if (grabbed) {
            grabbed.px = at.x;
            grabbed.py = at.y;
          }
          if (pointer) sweep(pointer, at);
          pointer = at;
        },
      }],
    },
    {
      key: 'sm-mobile',
      trigger: 'viewEnter',
      params: { threshold: 0 },
      effects: [{
        selector: '.sm-mobile',
        triggerType: 'state',
        duration: CYCLE,
        iterations: Infinity,
        easing: 'linear',
        fill: 'both',
        reducedMotionPolicy: 'ignore',
        customEffect: (_el, progress) => {
          const from = previous;
          previous = progress;
          if (!moving || from === null || progress === null) return;
          const elapsed = ((progress - from + 1) % 1) * CYCLE;
          if (elapsed > 0) integrate(Math.min(64, elapsed));
        },
      }],
    },
    {
      key: 'sm-mobile',
      trigger: 'activate',
      effects: [{
        selector: '.sm-mobile',
        triggerType: 'repeat',
        duration: 1500,
        easing: 'quadInOut',
        fill: 'both',
        customEffect: replay,
      }],
    },
  ],
};

Interact.registerEffects({ CustomMouse: { web: CustomMouse } });
Interact.create(config);
```

```html Markup
<interact-element data-interact-key="sm-mobile">
  <div class="sm-board" role="button" tabindex="0" aria-label="Sweep through the smiley mobile">
    <svg class="sm-mobile" viewBox="0 0 493 493" aria-hidden="true">
      <rect class="sm-bar" x="107" y="70" width="285" height="15" rx="7.5" />
      <circle class="sm-eyelet" cx="113.96" cy="77.5" r="6.98" />
      <g class="sm-strings"></g>
      <g class="sm-discs"></g>
    </svg>
  </div>
</interact-element>
```

```css CSS
.sm-board {
  width: 100vmin;
  height: 100vmin;
  touch-action: pan-y;
}

.sm-string { stroke: #ffd882; fill: none; }
.sm-ring {
  fill: color-mix(in srgb, #ffd882 calc(var(--lit, 0) * 100%), #111);
  stroke: #ffd882;
}
```

:::

## Working with presets {#presets}

For two-dimensional pointer animations, prefer a registered mouse **named effect** over hand-written keyframes. Pointer timelines do not exist in CSS, and composing both axes accurately from separate keyframe animations is fiddly, so mouse named effects update the target's styles from JavaScript and emit their own CSS transition for the smoothing options.

`@wix/motion-presets` ships a mouse library with `AiryMouse`, `BlobMouse`, `BlurMouse`, `BounceMouse`, `ScaleMouse`, `SkewMouse`, `SpinMouse`, `SwivelMouse`, `Tilt3DMouse`, `Track3DMouse`, and `TrackMouse`. Register the presets you need and use their names in `namedEffect.type`. In TypeScript, put the mouse factory in `web` and spread its properties to preserve the validation schema.

```ts
import { Interact } from '@wix/interact';
import { TrackMouse } from '@wix/motion-presets';

Interact.registerEffects({ TrackMouse: { web: TrackMouse, ...TrackMouse } });
```

## See also

- [Scroll-driven animations (viewProgress)](viewprogress.md)
- [Named effects](named-effects.md)
- [Custom effects](custom-effects.md)
- [Understanding conditions](understanding-conditions.md)
- [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets)
