# SSR & CSS Generation

`getCSSAnimation()` generates plain data — `@keyframes` and `animation` descriptors — instead of a live
`AnimationGroup`. Nothing runs; nothing touches an `Animation` instance. That makes it usable anywhere
you don't have a DOM to animate against, most importantly on the server or at build time, so an
animation's CSS is already in the page before any JavaScript executes. This is the path to avoiding a
flash of unstyled/unanimated content (FOUC).

> **Gotcha**: `getCSSAnimation()` returns an **array of descriptor objects**, never a string. Iterate it
> to build your own stylesheet.

## The descriptor shape

```typescript
function getCSSAnimation(
  _: string | null,
  animationOptions: AnimationOptions,
  trigger?: TriggerVariant,
  sequenceOptions?: SequenceOptions,
): Array<{
  part: string | undefined;
  animation: string;
  composition?: CompositeOperation;
  custom?: Record<string, string | number | undefined>;
  name: string;
  keyframes: Record<string, string | number | undefined>[];
  id: string | undefined;
  animationTimeline: string;
  animationRange: string;
  providedViewRange: string;
}>;
```

The first argument is unused — pass `null`. The descriptors carry no selector: you decide which element
each rule applies to. One entry is returned per generated `@keyframes`/`animation` pair (e.g. one per
preset part), and `part` names the sub-element it animates.

| Field               | Meaning                                                                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `part`              | The preset part this entry animates (e.g. `"MEDIA_WRAPPER"` for `BgParallax`), or `undefined` for the element itself. Target it with `[data-motion-part~="<part>"]` inside your element's selector.                                                 |
| `animation`         | The CSS `animation` shorthand value. **Paused by default** — see [below](#paused-by-default). The delay becomes a `calc()` when `sequenceOptions` is passed — see [Staggering a list from one rule](#staggering-a-list-from-one-rule).              |
| `composition`       | `CompositeOperation`, if the effect set one.                                                                                                                                                                                                        |
| `custom`            | Custom property values referenced by the keyframes, if any.                                                                                                                                                                                         |
| `name`              | The `@keyframes` name — pair it with `keyframes` to build the `@keyframes` block.                                                                                                                                                                   |
| `keyframes`         | Ordered keyframe declarations (property-bag objects, not a WAAPI `Keyframe[]`) — the steps of the `@keyframes` block.                                                                                                                               |
| `id`                | Effect id, if `animationOptions.effectId` was set.                                                                                                                                                                                                  |
| `animationTimeline` | `` `--${trigger.id}` `` for `view-progress` triggers, else `""`. Maps to the CSS `animation-timeline` property.                                                                                                                                     |
| `animationRange`    | e.g. `"cover 0% cover 100%"` for `view-progress` triggers, else `""`. Maps to `animation-range`.                                                                                                                                                    |
| `providedViewRange` | The range to use instead of `animationRange` when a container provides the view source, e.g. `"contain 0% contain 100%"` for `view-progress` triggers, else `""`. See [View source of a container](../core-concepts.md#view-source-of-a-container). |

## Building a stylesheet from descriptors

The `keyframes` array holds plain property maps. A preset's keyframe may carry an `offset` (a number
from `0` to `1`); keyframes without one are distributed evenly across `0%`–`100%`, the same way the
browser does when offsets are omitted. A keyframe can also list a single step: `FadeIn` returns only
`{ offset: 0, opacity: 0 }`, and the browser animates from it to the element's own style.

```typescript
import { getCSSAnimation } from '@wix/motion';

type Descriptor = ReturnType<typeof getCSSAnimation>[number];

function keyframesToCSS(name: string, keyframes: Descriptor['keyframes']) {
  const steps = keyframes
    .map(({ offset, ...keyframe }, i) => {
      const percent =
        typeof offset === 'number'
          ? offset * 100
          : keyframes.length > 1
            ? (i / (keyframes.length - 1)) * 100
            : 0;
      const decls = Object.entries(keyframe)
        .filter(([, value]) => value !== undefined)
        .map(([prop, value]) => `${prop}: ${value};`)
        .join(' ');

      return `${percent}% { ${decls} }`;
    })
    .join('\n  ');

  return `@keyframes ${name} {\n  ${steps}\n}`;
}

function ruleToCSS(
  elementSelector: string,
  { part, animation, animationTimeline, animationRange }: Descriptor,
) {
  const selector = part ? `${elementSelector} [data-motion-part~="${part}"]` : elementSelector;
  const extra = [
    animationTimeline ? `animation-timeline: ${animationTimeline};` : '',
    animationRange ? `animation-range: ${animationRange};` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `${selector} { animation: ${animation}; ${extra} }`;
}

const descriptors = getCSSAnimation(null, {
  namedEffect: { type: 'FadeIn' },
  duration: 800,
});

const css = descriptors
  .map((d) => `${keyframesToCSS(d.name, d.keyframes)}\n${ruleToCSS('#hero', d)}`)
  .join('\n\n');
```

`css` is a plain string at this point — inject it however fits your rendering target:

```typescript
// Server-side / build-time: embed directly in the HTML response.
const html = `<style>${css}</style>${markup}`;

// Client-side, e.g. hydrating the same string: replace a stylesheet's contents.
const sheet = new CSSStyleSheet();
sheet.replaceSync(css);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
```

## `forCSS` and native `ViewTimeline` support

For a `view-progress` trigger, `getWebAnimation()` picks between a native, `ViewTimeline`-linked
animation (`duration: 'auto'`) and a scrubbable polyfill duration (`99.99ms` / `0.01ms` delay) based on
whether `window.ViewTimeline` exists **at runtime**. `getCSSAnimation()` can't make that runtime check —
there is no `window` on the server, and even in the browser you want the same CSS regardless of which
client renders it. So it always passes an internal `forCSS` flag that forces `duration: 'auto'` for
`view-progress` animations, independent of `window.ViewTimeline` support. This is what makes the
generated CSS safe to render ahead of time: it's native-`ViewTimeline` CSS every time, which any browser
that doesn't support `ViewTimeline` will simply treat as a paused/static animation rather than break.

## Staggering a list from one rule

Staggering a list in static CSS looks like it needs one rule per item — each item wants its own
`animation-delay`, and the item count usually isn't known when the CSS is generated. The optional
`sequenceOptions` argument sidesteps that: the delay slot becomes a `calc()` that reads the element's
position in the list from two custom properties, so **one rule covers the whole list**.

```typescript
const [{ animation }] = getCSSAnimation(
  null,
  { namedEffect: { type: 'FadeIn' }, duration: 600 },
  undefined,
  { sequenceId: 'cards', offset: 120, offsetEasing: 'quadIn' },
);
// fade-in 600ms calc((0 + <easing(index / last)> * 120 * var(--motion-cards-last, 1)) * 1ms) … paused
```

`--motion-cards-index` and `--motion-cards-last` are set per element at runtime by a
[`Sequence`](../api/sequence.md#css-driven-stagger) built with the same `sequenceId` — the id is the only
thing joining the two halves, so it must match. Until the Sequence runs, the `var()` fallbacks
(`index: 0`, `last: 1`) collapse the `calc()` to the plain base delay, keeping the pre-JS render valid.

`offsetEasing` must be a string here (a named key, `cubic-bezier(...)`, or `linear(...)`); a JS function
has no CSS equivalent and falls back to an unstaggered delay. It defaults to `'linear'`, and the emitted
expressions use the CSS math functions `pow()`, `sqrt()`, `sin()`, `cos()`, `acos()`,
`round()`, `max()` and `clamp()`.

## Paused by default

The `animation` shorthand generated for **time-based** animations is paused by default — the CSS is
ready before your JavaScript runs, but it won't start playing on its own. Flip
`animation-play-state: running` (e.g. by toggling a class once your JS is ready, or via whatever
condition should start the animation) to let it play. `view-progress` animations aren't paused this way —
they're driven by the scroll timeline instead.

## Relationship to `@wix/interact`'s `generate()`

`@wix/interact` builds on `getCSSAnimation()` to emit a **complete** CSS string for an entire
`InteractConfig` in one call — `@keyframes`, animation/transition custom properties, view-timeline
declarations, state-selector rules, and FOUC-prevention rules that hide entrance-animated elements until
their animation starts. If you're working with `@wix/interact` configs, use its `generate()` function
instead of assembling descriptors yourself — see
[`generate()` in the `@wix/interact` function reference](../../../interact/docs/api/functions.md#generateconfig-options)
for the full contract. Reach for `getCSSAnimation()` directly only when you're generating CSS for a
`keyframeEffect` or `namedEffect` outside of `@wix/interact`.

## See also

- [Core Functions](../api/core-functions.md) — the full `getCSSAnimation()` signature alongside the rest
  of the core API.
- [Custom Effects](./custom-effects.md) — implement an effect module's optional `style()` hook to opt
  into this path.
- [Sequence](../api/sequence.md#css-driven-stagger) — the runtime half of the CSS stagger.
