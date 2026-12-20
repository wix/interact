---
pills:
  markup: Markup
  config: Config
  css: CSS
  runtime: Runtime
---

# The final result

This page is the capstone of the getting-started track: one working page that puts an entrance animation, a hover state effect, and a scroll-driven effect into a single `InteractConfig`. Copy the four files below and you have the finished result.

This page uses `@wix/interact/web`. Wrap each region in `<interact-element>` with a `data-interact-key`. React and vanilla JS use the same config with `generate(config, { useFirstChild: false })` because the key goes directly on the element. See [HTML integration](html-integration.md).

```bash
npm install @wix/interact @wix/motion-presets
```

## What you are building {#building}

- A hero that floats up as the page loads, with no flash of unstyled content (FOUC) — because the CSS is generated ahead of time.
- A feature card whose image lifts and gains a shadow while the pointer is over the card.
- A gallery image that drifts against the scroll as it passes through the viewport.

Three interactions, three kinds of effect payload: a named effect, a transition, and a named scroll preset.

## 1. The markup {#markup}

Each keyed region is wrapped in `<interact-element>` with a `data-interact-key` that matches an interaction's `key`.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Interact — the final result</title>

    <!-- Generated in step 3. Must be parsed before first paint. -->
    <style>
      /* …paste the output of generate() here… */
    </style>

    <style>
      /* Your own page styles */
      interact-element {
        display: contents;
      }
      .hero {
        min-height: 70vh;
        display: grid;
        place-content: center;
      }
      .card {
        max-width: 320px;
        margin: 12vh auto;
      }
      .card-media {
        display: block;
        width: 100%;
        border-radius: 12px;
      }
      .gallery {
        display: grid;
        height: 70vh;
        overflow: clip; /* never overflow: hidden — see the warning below */
      }
      .gallery img {
        width: 100%;
        height: 110vh;
        object-fit: cover;
      }
    </style>
  </head>

  <body>
    <interact-element data-interact-key="hero">
      <section class="hero">
        <h1>Everything, together</h1>
      </section>
    </interact-element>

    <interact-element data-interact-key="feature-card">
      <article class="card">
        <img class="card-media" src="/feature.jpg" alt="" />
        <h2>One config, three behaviours</h2>
      </article>
    </interact-element>

    <section class="gallery">
      <interact-element data-interact-key="gallery-image">
        <img src="/landscape.jpg" alt="A wide mountain landscape" />
      </interact-element>
    </section>

    <script type="module" src="./main.js"></script>
  </body>
</html>
```

- Every `data-interact-key` must be unique on the page and match an interaction's `key`.
- `<interact-element>` must wrap at least one element.
- `interact-element { display: contents; }` is optional — it keeps the wrapper from taking part in layout.

> [!CRITICAL]
> Use `overflow: clip`, never `overflow: hidden`, on any element between a `viewProgress` element and the scroll container. `overflow: hidden` creates a new scroll context and breaks the ViewTimeline. In Tailwind, replace `overflow-hidden` with `overflow-clip`.

## 2. The config {#config}

One `InteractConfig`, three interactions — this is the whole behaviour of the page.

```ts
// interactions.ts
import type { InteractConfig } from '@wix/interact/web';

export const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      params: { threshold: 0.25 },
      effects: [
        {
          namedEffect: { type: 'FloatIn', from: 'bottom' },
          duration: 800,
          fill: 'backwards',
          triggerType: 'once',
        },
      ],
    },
    {
      key: 'feature-card', // SOURCE
      trigger: 'hover',
      effects: [
        {
          selector: '.card-media', // TARGET
          stateAction: 'toggle',
          transition: {
            duration: 250,
            easing: 'ease-out',
            styleProperties: [
              { name: 'transform', value: 'scale(1.06)' },
              { name: 'box-shadow', value: '0 12px 32px rgb(0 0 0 / 0.18)' },
            ],
          },
        },
      ],
    },
    {
      key: 'gallery-image',
      trigger: 'viewProgress',
      effects: [
        {
          namedEffect: { type: 'ParallaxScroll', speed: 0.75 },
          rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
          rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
          easing: 'linear',
          fill: 'both',
        },
      ],
    },
  ],
};
```

**The entrance.** `triggerType: 'once'` is mandatory here, because the observed element and the animated element are the same one — any other trigger type would let the animation move the element out of the viewport and re-fire itself. `fill: 'backwards'` applies the first keyframe before the animation starts. There is no easing on this effect because `FloatIn` supplies its own curve — some presets accept an easing override, this one does not.

**The hover.** A `transition` payload makes this a state effect: `stateAction: 'toggle'` applies the styles on pointer enter and removes them on leave, and the browser transitions between them. Property names are written in kebab-case (`box-shadow`), the form they take in CSS.

**The scrub.** The optional `rangeStart` and `rangeEnd` here spell out the defaults, `cover` from 0% to 100%. The image moves from the moment it enters the viewport until it leaves. `ParallaxScroll` takes `speed` and always passes through the resting state. It has no `range` option. `fill: 'both'` holds the effect at both ends.

> [!CRITICAL]
> The hover effect targets the card's image, not the card itself. A hover effect that changes the size or position of the hovered element shifts its own hit area, which makes the pointer enter and leave repeatedly and the animation flicker. Point the effect at a child, or at a different key.

> [!NOTE]
> **Tip:** Swap `trigger: 'hover'` for `trigger: 'interest'` to respond to keyboard focus as well as the pointer. See [Click and hover](../guides/click-hover.md).

## 3. Generate and embed the CSS {#css}

`generate()` turns the whole config into CSS: `@keyframes` for the entrance and the parallax, the view-timeline declaration and `animation-range` for the scroll effect, the transition custom properties for the hover state — and the FOUC rule that hides the hero until its entrance begins. Run it at build time or during SSR; generating it in the browser is a fallback, not the default.

```ts {partial}
// build-css.ts — run at build time or during SSR
import { writeFileSync } from 'node:fs';
import { Interact, generate } from '@wix/interact/web';
import { FloatIn, ParallaxScroll } from '@wix/motion-presets';
import { config } from './interactions';

// Presets must be registered before generate() — and before create()
Interact.registerEffects({ FloatIn, ParallaxScroll });

const css = generate(config, { useFirstChild: true });

writeFileSync('interact.css', css);
```

`useFirstChild: true` is the right value for this page because it uses the web entry point: the keyed element is the `<interact-element>` wrapper, so the generated rules have to reach the element inside it. Pass `false` for React and vanilla JS, where the keyed element is the animated element itself.

Embed the result before first paint, using whichever fits your build:

- inline in `<head>`, in the empty `<style>` from step 1 (preferred);
- `<link rel="stylesheet" href="interact.css" />` in `<head>`;
- `<style blocking="render">` or `<link rel="stylesheet" href="interact.css" blocking="render" />` at the start of `<body>`.

This is what prevents FOUC. Without it, the hero paints at full opacity in its final position for a frame or two, then jumps back to the start of its animation once JS boots. The generated rule keeps it hidden until the entrance actually starts.

## 4. Create the runtime {#runtime}

```ts {partial}
// main.ts
import { Interact } from '@wix/interact/web';
import { FloatIn, ParallaxScroll } from '@wix/motion-presets';
import { config } from './interactions';

Interact.registerEffects({ FloatIn, ParallaxScroll });

const instance = Interact.create(config);
```

Bundle this to the `./main.js` the page loads in step 1. `Interact.create()` defines the `<interact-element>` custom element, binds every keyed element already in the DOM, and starts observing. Keep the returned instance and call `instance.destroy()` when the page or component goes away, so nothing is left observing.

> [!RESULT]
> **Result:** The hero never flashes — it is hidden by the generated CSS from the first paint, and once a quarter of it is visible it slides up 120px from below while fading in, over 800 ms, exactly once. Moving the pointer onto the feature card scales its image to 106% and adds a soft drop shadow over 250 ms; moving away transitions both back. The card itself never moves, so the pointer never loses it. Scrolling on to the gallery, the image drifts vertically against the scroll for the whole time it is on screen — `speed: 0.75` moves it at three quarters of the page's own pace — and because the effect is driven by scroll position rather than by time, scrolling back up rewinds it exactly.

## See also

- [What are effects?](../guides/what-are-effects.md)
- [Named effects](../guides/named-effects.md)
- [Transition effects](../guides/transition-effects.md)
- [Scroll-driven animations](../guides/viewprogress.md)
- [Understanding conditions](../guides/understanding-conditions.md)
