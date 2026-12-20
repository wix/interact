---
shortTitle: viewProgress
pills:
  how: How it works
  options: Effect options
  caveats: Caveats
  examples: Example
  scrolly: Sticky lists
---

::: hero #vpFrame

[viewProgress](../../visual-examples/viewprogress-reading-bar.html "Reading-progress bar with a live percentage, driven by scroll")

# Scroll-driven animations (viewProgress)

Scroll-driven animations tie an animation's progress directly to the scroll position, rather than to elapsed time. As you scroll, the animation advances; as you scroll back, it rewinds; when you stop, it holds. This is the technique behind parallax layers, reading-progress bars, reveal-on-scroll galleries, pinned "sticky" sections, and full scrolly-telling experiences.

Once the domain of heavy JavaScript scroll listeners, this class of effect has become a first-class web platform feature and a growing design trend. The browser can now drive these animations natively — off the main thread, without a single scroll event handler. For the wider platform picture, see [MDN: CSS scroll-driven animations](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations).

## How it works: ViewTimeline {#how}

Interact's `viewProgress` trigger is built on the native [ViewTimeline](https://developer.mozilla.org/en-US/docs/Web/CSS/view-timeline) — a timeline whose progress is defined by a subject element's position as it passes through its scroll container. ViewTimeline is supported across most modern browsers; where it isn't available natively, Interact ships a built-in polyfill, so you can author the same configuration everywhere and let the library pick the native path when it can.

### A continuous trigger, not an event trigger

This is the key mental shift from the time-based triggers (`hover`, `click`, `viewEnter`). Those are **event triggers**: something happens, and an animation plays over a fixed duration. `viewProgress` is a **continuous trigger**: there is no duration and nothing "plays." Instead, the scroll position continuously drives — *scrubs* — the effect's progress from 0 to 1.

- When the user isn't scrolling, the effect is **static** — frozen at whatever progress the current scroll position maps to.
- Scrolling forward advances the effect; scrolling back reverses it.

Because the progress is scrubbed rather than played, `viewProgress` works with the animation payloads that expose a progress timeline — `keyframeEffect`, `namedEffect`, and `customEffect` — but it **cannot** be used with state effects (`transition` / `transitionProperties`). Those describe a discrete state change over a time-based transition, which has no meaning on a scrubbed timeline.

## Trigger parameters {#params}

`viewProgress` takes no `params`. There is no threshold, hit area, or event to configure — the interaction is just a key and the trigger name, and everything tunable lives on the effects.

```ts
// inside interactions[]
{
  key: 'article',
  trigger: 'viewProgress',
  effects: [{
    fill: 'both',
    keyframeEffect: { name: 'article-fade', keyframes: [{ opacity: 0.5 }, { opacity: 1 }] },
  }],
}
```

## Effect options {#options}

For keyframe and named effects, the optional `rangeStart` and `rangeEnd` set the scroll window that maps to progress 0–1. Each boundary has a range name and an offset. The example below shows the defaults.

```ts
// inside an effect
rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
```

Every effect also carries exactly one animation payload — `keyframeEffect`, `namedEffect`, or `customEffect` — plus the options below.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `rangeStart` | `RangeOffset` | cover 0% | The scroll position that maps to progress 0. |
| `rangeEnd` | `RangeOffset` | same name, 100% | The scroll position that maps to progress 1. |
| `easing` | `string` | 'linear' | Easing applied across the range. Keep `'linear'` unless you want the motion to lag or lead the scroll. |
| `fill` | `'none' \| 'forwards' \| 'backwards' \| 'both'` | 'none' | How the target looks outside the range. Use `'both'` — see below. |
| `iterations` | `number` | 1 | How many times the effect repeats across the range. Must be finite; `Infinity` is rejected on a scrubbed effect. |
| `alternate` | `boolean` | false | With `iterations` above 1, every other pass runs backwards. |
| `reversed` | `boolean` | false | Runs the keyframes from last to first. |
| `composite` | `'replace' \| 'add' \| 'accumulate'` | 'replace' | How this effect's values combine with the target's underlying values. |

### Range names

The `name` selects a phase of the subject's pass through the scroll container:

| Range name | Meaning |
| --- | --- |
| `cover` | The full pass, from the first pixel entering the viewport to the last pixel leaving. |
| `entry` | While the element is entering the viewport — from its first pixel appearing until it is fully in view, or, for elements taller than the viewport, until it fully covers the viewport. |
| `contain` | While the element is fully inside the viewport — or, for elements taller than the viewport, while it fully covers it. This is the phase a `position: sticky` child stays pinned, which is why it pairs with scrolly-telling. |
| `exit` | While the element is leaving the viewport — from the moment it stops being fully in view (or stops fully covering it) until its last pixel disappears. |
| `entry-crossing` | Extends `entry` for elements taller than the viewport, running on until the element's trailing edge has entered the viewport. |
| `exit-crossing` | Extends `exit` for elements taller than the viewport, starting from where the element's leading edge left the viewport. |

The offset shifts a boundary within that phase — `{ unit: 'percentage', value: 0–100 }` for relative positions, or absolute lengths like `{ unit: 'px', value: 200 }` (`px`, `em`, `rem`, `vh`, `vw`, `vmin`, and `vmax` are all accepted). These compile down to the CSS `animation-range` property; see [MDN: animation-range](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-range) for the platform-level reference.

> [!NOTE]
> **Note:** `rangeEnd.name` falls back to `rangeStart.name` when you omit it, so setting `rangeStart: { name: 'entry', … }` and giving `rangeEnd` only an offset keeps both boundaries inside the `entry` phase.

> [!NOTE]
> **Note:** On `rangeEnd`, an absolute-length offset is measured from the **end** of the named range rather than from its start as plain CSS `animation-range` would. Percentage offsets behave identically in both models.

### triggerType and stateAction do not apply

`triggerType` belongs to time effects and `stateAction` to state effects. A `viewProgress` effect is a scrub effect and has neither: scroll position is the only thing that advances it, so there is no playback to start once, repeat, alternate, or toggle, and no state to add, remove, or clear. `duration` and `delay` are likewise unavailable — the range replaces them.

### Hold the effect in place with fill: 'both'

Notice that every scroll-driven effect in this chapter sets `fill: 'both'` — and as a rule, you should too. `fill` maps to the CSS [animation-fill-mode](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-fill-mode), which decides how the target looks *outside* the active range: before `rangeStart` and after `rangeEnd`.

With the default, `fill: 'none'`, the effect only applies while the scroll position is inside the range; on either side the target snaps back to its un-animated state. For a scrubbed animation that almost always looks wrong — the element would pop into its start value as the range begins and pop back out once it ends. `fill: 'both'` instead pins the first keyframe before the range starts and holds the last keyframe after it finishes, so the target stays exactly where the scroll left it at either boundary. That continuity is what you want in virtually every `viewProgress` effect, so reach for `fill: 'both'` by default.

## Caveats {#caveats}

### Custom scroll effects

In Interact 2.8.8, native `ViewTimeline` ignores `rangeStart` and `rangeEnd` on a `customEffect`. Use the default full pass and [remap progress in the callback](custom-effects.md#ex-draw) for a shorter window.

### overflow: hidden breaks the timeline {#caveat}

> [!CRITICAL]
> `overflow: hidden` on **any** element between the source and its scroll container silently breaks the timeline.

`overflow: hidden` establishes a new scroll container. When one appears between your source element and the scroll container the timeline expected, the ViewTimeline no longer resolves the way you intended and the animation won't track scroll correctly. Nothing throws and nothing warns — the effect simply sits at a fixed progress, which is why this is the first thing to check when a scroll-driven animation "does nothing."

The fix is to use [overflow: clip](https://developer.mozilla.org/en-US/docs/Web/CSS/overflow) instead. It clips overflowing content visually — just like `hidden` — but does **not** create a new scroll container, so the scroll ancestry the timeline depends on stays intact.

```css
/* Breaks the ViewTimeline */
.wrapper {
  overflow: hidden;
}

/* Clips visually without affecting scroll ancestry */
.wrapper {
  overflow: clip;
}
```

Audit every ancestor between your `viewProgress` source and its scroll container.

> [!NOTE]
> **Tip:** Using Tailwind? Replace every `overflow-hidden` class with `overflow-clip`.

### Sequences have no meaning on a scrubbed timeline

A sequence distributes *time-based* delay offsets across its effects, so it has nothing to work with on a scroll-scrubbed timeline — a `viewProgress` interaction accepts an `effects` array but no `sequences`. To stagger or coordinate multiple items, give each effect its own `rangeStart` / `rangeEnd` window, or drive a whole collection at once with `listContainer`.

## Example: a reading-progress bar with a live percentage {#examples}

One `viewProgress` interaction drives the circles and the reading meter. The meter uses a `customEffect` to update the number and knob position. Each circle uses a `keyframeEffect` with its own scroll range. This simplified example moves one circle horizontally. Open **Code** to see how `drawDeck` measures each circle and builds the keyframes that fan them out and hold them in place.

::: release

```ts Config
const config = {
  interactions: [{
    key: 'reading-rail',
    trigger: 'viewProgress',
    effects: [
      { key: 'reading-meter', effectId: 'reading-meter' },
      {
        selector: '.disc',
        fill: 'both',
        keyframeEffect: {
          name: 'disc-slide',
          keyframes: [{ transform: 'translateX(0)' }, { transform: 'translateX(60vw)' }],
        },
      },
    ],
  }],
  effects: {
    'reading-meter': {
      fill: 'both',
      reducedMotionPolicy: 'ignore',
      customEffect: (element, progress) => {
        if (progress === null) return;
        element.style.setProperty('--p', String(progress));
        element.querySelector('#pct').textContent = `${Math.round(progress * 100)}%`;
      },
    },
  },
};
```

```html Markup
<div class="viewport">              <!-- the scroll container -->
  <div class="rail">
    <!-- the ViewTimeline subject: inset from both ends of the rail by one
         scrollport height, so `cover 0% → 100%` lines up exactly with
         scrollTop 0 → max — i.e. "how far through the content am I" -->
    <interact-element data-interact-key="reading-rail">
      <div class="span">
        <div class="disc">A</div>
      </div>
    </interact-element>
  </div>
</div>

<interact-element data-interact-key="reading-meter">
  <div class="meter">                 <!-- fixed above the scrolling content -->
    <div class="meter-track">
      <div class="meter-knob"><span id="pct">0%</span></div>
    </div>
  </div>
</interact-element>
```

```css CSS
body { margin: 0; }
interact-element { display: contents; }
.viewport {
  height: 100vh;
  overflow-y: auto;
  overflow-x: clip;
}
.rail { position: relative; height: 500vh; }

/* the subject, inset one scrollport height at each end of the rail */
.span {
  left: 0; right: 0;
  position: absolute;
  top: 100vh;
  bottom: 100vh;
}
.disc {
  position: sticky;
  top: 50vh;
  width: 3rem;
  line-height: 3rem;
  text-align: center;
  border: 1px solid;
  border-radius: 50%;
}
.meter { position: fixed; left: 1rem; top: 10vh; --p: 0; --knob-h: 2rem; }
.meter-track { position: relative; height: 80vh; border-left: 1px solid; }
.meter-knob {
  position: absolute;
  height: var(--knob-h);
  top: calc((1 - var(--p)) * (100% - var(--knob-h)));
}
```

:::

## Working with scroll presets {#presets}

`@wix/motion-presets` ships ready-made scroll effects — every preset whose name ends in `Scroll` (`FadeScroll`, `ParallaxScroll`, `RevealScroll`, `GrowScroll`, `SlideScroll`, `BlurScroll`, and more). Use them via `namedEffect`, just like any other named effect.

### Choosing a preset range

The optional `range` field inside `namedEffect` determines how a scroll preset moves relative to the element’s resting state. It is independent of the scroll window on the effect.

- **'in'** — the animation **ends** at the idle state. The element animates *into* its natural look as it enters.
- **'out'** — the animation **starts** from the idle state. The element animates *away* from its natural look as it exits.
- **'continuous'** — the animation **passes through** the idle state, animating from one side, through the natural look, and out the other.

Omitting `range` uses the preset’s own default. For registered presets that support this option, `@wix/interact-validate` reports invalid values as `NAMED_EFFECT_INVALID_PARAM`. `ParallaxScroll` always passes through the resting state and takes no `range` option.

The same preset produces different behaviour depending on `range`. Fading in on entry:

```ts
// inside interactions[] — 'in': fades in as the panel enters, settling at its natural state
{
  key: 'panel',
  trigger: 'viewProgress',
  effects: [
    {
      namedEffect: { type: 'FadeScroll', range: 'in' },
      rangeStart: { name: 'entry', offset: { unit: 'percentage', value: 0 } },
      rangeEnd: { name: 'entry', offset: { unit: 'percentage', value: 100 } },
      easing: 'linear',
      fill: 'both',
    },
  ],
}
```

…versus the same preset fading out on exit:

```ts
// inside interactions[] — 'out': starts at the natural state and fades away as the panel leaves
{
  key: 'panel',
  trigger: 'viewProgress',
  effects: [
    {
      namedEffect: { type: 'FadeScroll', range: 'out' },
      rangeStart: { name: 'exit', offset: { unit: 'percentage', value: 0 } },
      rangeEnd: { name: 'exit', offset: { unit: 'percentage', value: 100 } },
      easing: 'linear',
      fill: 'both',
    },
  ],
}
```

> [!RESULT]
> **Result:** Scrolling the first panel into view fades it up from transparent to its normal appearance, and it then stays put. The second panel is fully visible while it sits in the viewport and only fades away as it scrolls off the top. Same preset, same scroll, opposite halves of the pass.

> [!NOTE]
> **Warning:** Don't guess a preset's other options — omit anything you aren't sure of and rely on its defaults. See [named effects](named-effects.md).

::: sticky #vpScrollyPreview

## Sticky lists and position: sticky {#scrolly}

Scrolly-telling puts the story on the scrollbar. Rather than the page merely revealing content as it moves past, the scroll position itself becomes the timeline of a narrative — copy, imagery, and motion are choreographed to advance exactly as fast as the reader scrolls. Because the reader is in control, the result feels physical and responsive: stop scrolling and the scene holds; scroll back and it plays in reverse. This is where scroll-driven animation is at its most expressive, and it shines brightest when `viewProgress` is paired with two companions — [position: sticky](https://developer.mozilla.org/en-US/docs/Web/CSS/position), which pins a scene in place while the surrounding page keeps scrolling, and [lists](what-is-a-list.md), which let a single interaction animate a whole collection of items in sync.

The demo beside this text is a worked example: nine circles that stay **pinned in the middle of the frame** while the scroll walks them through ten designed poses — spiralling outwards, resolving into a single straight row, then scattering again. Stop scrolling and the scene holds exactly where you left it; scroll back and it runs in reverse. It combines three ingredients: a **tall rail** that provides the scroll distance and acts as the ViewTimeline source, a **pinned scene** that stays put while that rail scrolls past, and one scroll-driven effect that places every circle from a single progress value.

The layout works like this:

- **.viewport** — the scroll container, and the ViewTimeline source. It uses **overflow: clip** (never hidden) on the cross axis, because `hidden` would establish a second scroll context and silently kill the timeline.
- **.rail** — a tall child (here `200vh + 340vh`). Its height *is* the scroll distance.
- **.span** — the timeline subject, inset **one scrollport height at each end** of the rail. That inset is what makes the default `cover 0% → 100%` line up precisely with `scrollTop 0 → max`, which is why the [range caveat](#caveat) above never bites here.
- **.deck** — the scene itself, `position: fixed` and dead-centre. Being fixed is what pins it: the rail scrolls underneath while the deck does not move.

A single **viewProgress** interaction on `.rail` drives everything, through one `customEffect`. A keyframe effect could not do this job: the circles are interpolated in **polar coordinates** about the one circle that never moves, so each of them arcs along the designed spiral rather than cutting a straight line between poses. Angles and radii are not CSS properties, so the arithmetic has to happen in JavaScript — which is exactly what [custom effects](custom-effects.md) are for.

Note that **one** effect covers all nine circles rather than nine effects covering one each. Every circle's position falls out of the same progress value, so there is nothing to coordinate — the effect simply loops over the set. Reach for `listContainer` when each item needs its *own* trigger; see [lists](what-is-a-list.md).

There are deliberately **no sequences** here: a sequence distributes *time-based* delay offsets across its effects, which has no meaning on a scroll-scrubbed timeline. On a `viewProgress` interaction, coordinate multiple items with `listContainer` and ranges rather than with a sequence.

[viewProgress](../../visual-examples/viewprogress-scrollytelling.html "Nine circles spiralling outwards, pinned while the scroll drives them through ten designed poses")

```ts Config
// Ease into and out of each of the nine intervals between poses.
const stops = Array.from({ length: 9 * 128 + 1 }, (_, n) => {
  const f = (n % 128) / 128;
  return (Math.floor(n / 128) + f * f * (3 - 2 * f)) / 9;
});

const config = {
  interactions: [
    {
      key: 'scrolly-rail', // the tall rail — the single ViewTimeline source
      trigger: 'viewProgress',
      effects: [{ effectId: 'disc-spiral' }],
    },
  ],
  effects: {
    'disc-spiral': {
      // The inset subject maps the default full pass onto the entire scroll distance.
      fill: 'both',
      easing: CSS.supports('animation-timing-function', 'linear(0, 1)') ? `linear(${stops})` : 'linear',
      customEffect: (_, progress) => { if (progress !== null) draw(progress); },
    },
  },
};
```

```ts Effect
// Ten designed poses, each the nine circles' top-left in design pixels.
// Circle 0 never moves: it is the origin the others orbit.
const LAYOUTS = [ /* … ten rows of nine … */ ];
const AX = 251.5, AY = 223.5;   // circle 0's centre
const TAU = Math.PI * 2;
const discs = [...document.querySelectorAll('.disc')];

// Pre-convert every pose to polar about that origin, unwrapping each angle along the
// SHORTEST path from the previous pose. Shortest-path is correct here, not merely
// convenient: the fastest circle advances ~161° per pose, still under half a turn.
const POLAR = LAYOUTS.map(() => []);
for (let c = 0; c < 9; c++) {
  let prev = null;
  LAYOUTS.forEach((pose, n) => {
    const [x, y] = pose[c];
    const dx = x + 73.5 - AX, dy = y + 73.5 - AY;
    const r = Math.hypot(dx, dy);
    let a = r < 0.5 ? (prev ? prev.a : Math.PI) : Math.atan2(dy, dx);
    if (prev) a = prev.a + (((a - prev.a) % TAU) + TAU * 1.5) % TAU - Math.PI;
    POLAR[n][c] = { r, a };
    prev = POLAR[n][c];
  });
}

// Interact supplies eased progress. Only the polar geometry remains.
function draw(progress) {
  const t = progress * (LAYOUTS.length - 1);
  const i = Math.min(LAYOUTS.length - 2, Math.floor(t));
  const f = t - i;
  discs.forEach((disc, c) => {
    const A = POLAR[i][c], B = POLAR[i + 1][c];
    const r = A.r + (B.r - A.r) * f;
    const a = A.a + (B.a - A.a) * f;      // interpolating the ANGLE is what arcs
    disc.style.setProperty('--dx', (AX + r * Math.cos(a) - 73.5) / 4.93);
    disc.style.setProperty('--dy', (AY + r * Math.sin(a) - 73.5) / 4.93);
  });
}
```

```html Markup
<!-- the pinned scene: nine circles, DOM order is their identity -->
<div class="deck">
  <div class="disc"></div>
  <!-- … seven more … -->
  <div class="disc disc--lead"></div>
</div>

<!-- the scroll container, above the deck so the wheel reaches it -->
<div class="viewport">
  <div class="rail">
    <interact-element data-interact-key="scrolly-rail">
      <div class="span"></div>
    </interact-element>
  </div>
</div>
```

```css CSS
:root { --u: min(1vw, 1vh); }  /* 1 unit = 1% of the design's square */

.viewport {              /* the scroll container = the ViewTimeline source */
  position: fixed;
  inset: 0;
  overflow-y: auto;
  overflow-x: clip;         /* NOT hidden — see the ViewTimeline caveat above */
  /* and NOT overscroll-behavior: contain, or the demo traps the reader's wheel */
}
.rail { height: calc(200vh + 340vh); }  /* 200vh pays for the two insets below */

/* the timeline subject, inset one scrollport height at each end, so the default
   cover 0% → 100% lands exactly on scrollTop 0 → max */
.span { position: absolute; left: 0; right: 0; top: 100vh; bottom: 100vh; }

/* the pinned scene — `fixed` is what holds it while the rail scrolls past */
.deck {
  position: fixed;
  top: 50%; left: 50%;
  translate: -50% -50%;
  width: calc(var(--u) * 100); height: calc(var(--u) * 100);
  pointer-events: none;     /* let the wheel through to .viewport */
}
.disc {
  position: absolute;
  width: calc(var(--u) * 29.8174);   /* 147 in the design */
  height: calc(var(--u) * 29.8174);
  border-radius: 50%;
  background: #111;            /* opaque: a circle in front hides the one behind */
  border: 1px solid #ffd882;
  /* --dx / --dy are written by the scrub; multiplying by --u in CSS means a
     resize rescales the scene without JavaScript touching it */
  translate: calc(var(--dx) * var(--u)) calc(var(--dy) * var(--u));
}
.disc--lead { background: #ffd882; }   /* the leading circle */
```

:::

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [pointerMove](pointermove.md)
- [Time and scrub effects](keyframe-effects.md)
- [Named effects](named-effects.md)
- [Using lists](using-lists.md)
