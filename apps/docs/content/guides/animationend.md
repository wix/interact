---
shortTitle: animationEnd
pills:
  how: How it works
  params: Parameters
  options: Effect options
  caveats: Caveats
  examples: Examples
---

# Chaining animations (animationEnd)

`animationEnd` starts an effect or a sequence once another animation has finished. Reach for it whenever one animation should follow another: a panel that settles before its label fades in, a staged hero, a multi-step reveal.

It replaces hand-calculated delays. The chain stays correct when an earlier animation's duration changes, because each step waits for the real end of the previous one rather than for a number you wrote down.

## How it works {#how}

The link between the two animations is an `effectId`. Interact attaches an `animationend` listener to the **source element** — the element named by the interaction's `key` — and plays this interaction's effects when that event fires.

While Interact can find the awaited CSS animation on the source, it filters events by animation name or effect id and ignores events while that animation is running. Once the animation is removed, events from descendants can also start the next step. See [Caveats](#caveats).

## Trigger parameters {#params}

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `effectId` | `string` | *required* | Key of the awaited effect in the top-level `effects` registry. |

`effectId` has to name an effect declared in the top-level `effects` registry. [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) reports `ANIMATION_END_EFFECT_NOT_FOUND` when it does not.

The interaction's `key` has to identify the element on which the awaited effect **runs**, which is not always the element that triggered it. The effects started by `animationEnd` can then target that same element or a different one.

## Effect-level options {#options}

Each matching event calls `play()` on the next time effect or sequence. Use [time-effect options](keyframe-effects.md) such as `duration`, `delay` and `fill` to control playback. The `animationEnd` listener does not use `triggerType` to limit how often it fires.

To chain another step, define the preceding effect in `config.effects` and use its registry key as `params.effectId` on the next interaction.

## Caveats {#caveats}

Only a **time effect** can anchor a chain, and only through an `effectId`. A scrub effect is driven by scroll or pointer position rather than played to an end, and a state effect renders as a CSS transition, so neither produces the `animationend` the handler listens for.

The filtering described above depends on the awaited effect being resolvable to a CSS animation. Back it with a `keyframeEffect` or a `namedEffect` that renders as CSS; if the handler cannot resolve one, **any** `animationend` reaching the source starts the chain — including events that bubble up from descendants. The same applies to a chain that starts a sequence, since the handler receives the pre-built sequence instead of a resolvable source effect.

> [!WARNING]
> A canceled or interrupted animation never fires `animationend`, so a chain that depends on it silently stops. Do not chain from an effect that a competing interaction can cancel mid-flight.

> [!WARNING]
> Never wait for an effect produced by the same `animationEnd` interaction — it can never start. Circular chains, where two effects each wait for the other, never start either.

## Examples {#examples}

### Example: reveal a panel then its label {#ex-two-step}

```ts Config
const config: InteractConfig = {
  effects: {
    'panel-enter': {
      keyframeEffect: {
        name: 'panel-enter-animation',
        keyframes: [
          { opacity: 0, transform: 'translateY(24px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
      duration: 400,
      easing: 'ease-out',
      fill: 'both',
      triggerType: 'once',
    },
    'label-enter': {
      keyframeEffect: {
        name: 'label-enter-animation',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
      },
      duration: 250,
      fill: 'both',
    },
  },
  interactions: [
    {
      key: 'panel',
      trigger: 'viewEnter',
      effects: [
        {
          key: 'panel',
          effectId: 'panel-enter',
        },
      ],
    },
    {
      // Keyed to the element that "panel-enter" animates.
      key: 'panel', // SOURCE
      trigger: 'animationEnd',
      params: {
        effectId: 'panel-enter',
      },
      effects: [
        {
          key: 'panel-label', // TARGET
          effectId: 'label-enter',
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="panel">
  <section class="panel">
    <h2>Pricing</h2>
  </section>
</interact-element>
<interact-element data-interact-key="panel-label">
  <p class="panel__label">Updated monthly</p>
</interact-element>
```

```css CSS
.panel__label {
  opacity: 0;
}
```

> [!RESULT]
> The panel fades in over 400 ms, then the label fades in over 250 ms. The two wrappers are siblings so the label’s `animationend` cannot bubble to the panel and restart the label.

> [!NOTE]
> Embed the [generated CSS](../getting-started/html-integration.md#fouc) before first paint. The entrance guard hides the panel initially. Leave its resting opacity at 1 so it stays visible after the guard and animation are removed.

### Example: adding a third step {#ex-third-step}

Define a time effect named `cta-enter` in the same registry and give the CTA a separate sibling wrapper keyed `panel-cta`. Chain further by keying the next `animationEnd` interaction to the element the previous step animated and waiting on that step's `effectId`.

```ts
// inside interactions[]
{
  key: 'panel-label', // SOURCE
  trigger: 'animationEnd',
  params: {
    effectId: 'label-enter',
  },
  effects: [
    {
      key: 'panel-cta', // TARGET
      effectId: 'cta-enter',
    },
  ],
}
```

> [!RESULT]
> **Result:** the call to action appears last, after the label has finished fading in — a three-step reveal with no delays written by hand. Change the panel's duration and every later step still lands in the right order.

## Working with sequences {#sequences}

`animationEnd` can start a **sequence** as well as an effect. Declare the sequence on the interaction as usual and it plays when the awaited animation ends, which is the tidiest way to hang a staggered group off the end of a single entrance animation.

Sequences started this way are not filtered, since the handler receives the pre-built sequence rather than a resolvable source effect. Key the interaction to an element that only runs the animation you mean to wait for.

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [Time and scrub effects](keyframe-effects.md)
- [Using sequences](using-sequences.md)
- [Effects array and cascading logic](effects-array.md)
