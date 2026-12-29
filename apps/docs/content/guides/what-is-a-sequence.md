---
pills:
  why: Why sequences exist
  anatomy: Anatomy
  lists: With lists
  example: Example
  caveats: Caveats
---

# What is a sequence?

A sequence coordinates several effects, optionally with staggered timing, so they are fired and controlled as one orchestrated group instead of as multiple independent effects.

Instead of manually wiring up independent timelines or guessing escalating delay values across elements, you describe the orchestration up front in the configuration. The sequence handles the timing, the offset math, and the lifecycle of the grouped effects for you.

## Why sequences exist {#why}

- **One orchestrated group.** Bundles multiple visual changes across the page and triggers them as a single cohesive unit.
- **Staggering made easy.** Creates waterfalls of motion — elements in a layout revealing one after another — from a single `offset` value.
- **Dynamic content recalculation.** When paired with [lists](what-is-a-list.md), newly appended items automatically rejoin the sequence with recalculated offsets.

## Anatomy of a sequence config {#anatomy}

Sequences live in the top-level `sequences` record as a registry of reusable configurations, each referenced by a unique id. The same shape can also be written inline inside an interaction.

```ts
type SequenceConfig = {
  // required — the participants
  effects: (Effect | EffectRef)[];
  // ms before the whole sequence starts
  delay?: number;
  // ms between consecutive participants
  offset?: number;
  // distributes the offsets
  offsetEasing?: string | ((p: number) => number);
  // id used for referencing and caching
  sequenceId?: string;
  // condition ids gating the whole sequence
  conditions?: string[];
  // playback behaviour for the sequence
  triggerType?: TimeAnimationTriggerType;
};
```

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `effects` | `(Effect \| EffectRef)[]` | *required* | The participants, in playback order. Must contain at least one entry. Sequences accept time effects only — scrub effects are rejected. |
| `delay` | `number` | 0 | Milliseconds to wait before the whole sequence starts. Added on top of each participant's own `delay`, so the two stack. |
| `offset` | `number` | 0 | Milliseconds between the start of consecutive participants. `0` means every participant starts together. |
| `offsetEasing` | `string \| (p: number) => number` | 'linear' | Shapes how the offsets are distributed across the participants — front-loaded, back-loaded, or evenly. Accepts a named easing, a `cubic-bezier()`, or a function. |
| `sequenceId` | `string` | generated | The id used to reference the sequence from an interaction and to cache it at runtime. When omitted, Interact generates one. |
| `conditions` | `string[]` | [] | Ids from `config.conditions` that gate the whole sequence. They also cascade down to every effect inside it. |
| `reducedMotionPolicy` | `'collapse' \| 'ignore' \| 'cancel' \| string` | inherited | The default for the sequence's effects under reduced motion. It also decides the stagger: `offset` collapses to 0 unless this resolves to `'ignore'`. See [Reduced motion](understanding-conditions.md#reduced). |
| `triggerType` | `'once' \| 'repeat' \| 'alternate' \| 'state'` | the trigger's default | Playback behaviour for the sequence. Set on the sequence, it overrides `triggerType` on the effects inside it. |

When `triggerType` is omitted it falls back to the trigger's own default: `once` for `viewEnter` and `animationEnd`, `alternate` for `hover`, `click`, `interest`, `activate` and `scrollState`.

> [!NOTE]
> **Note:** `offsetEasing` distributes the offsets, it does not change the total span. With any standard easing the last participant still starts at `delay + (count - 1) × offset`; only the spacing in between changes.

## Sequences and lists {#lists}

While a sequence can coordinate distinct target elements, it is most frequently paired with a `listContainer`.

Without a sequence, a list interaction applies the same effect to every item simultaneously. Introducing a sequence splits that simultaneous execution into a staggered cascade across the container's children.

## Example: staggering a hero's parts on entry {#example}

A sequence over three distinct targets. The hero is the source; each participant names its own target key, and `offset` spaces their starts.

```ts Config
import type { InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero', // SOURCE
      trigger: 'viewEnter',
      params: { threshold: 0.2 },
      sequences: [{ sequenceId: 'hero-in' }],
    },
  ],

  effects: {
    'float-in': {
      duration: 600,
      easing: 'ease-out',
      fill: 'both',
      namedEffect: { type: 'FloatIn', from: 'bottom' },
    },
  },

  sequences: {
    'hero-in': {
      delay: 200,  // wait 200ms after the hero enters
      offset: 150, // then 150ms between each participant
      effects: [
        { effectId: 'float-in', key: 'hero-eyebrow' }, // TARGET
        { effectId: 'float-in', key: 'hero-title' },   // TARGET
        { effectId: 'float-in', key: 'hero-cta' },     // TARGET
      ],
    },
  },
};
```

```html Markup
<interact-element data-interact-key="hero">
  <section class="hero">
    <interact-element data-interact-key="hero-eyebrow">
      <p class="eyebrow">New release</p>
    </interact-element>
    <interact-element data-interact-key="hero-title">
      <h1>Ship motion faster</h1>
    </interact-element>
    <interact-element data-interact-key="hero-cta">
      <a class="cta" href="/start">Get started</a>
    </interact-element>
  </section>
</interact-element>
```

> [!RESULT]
> **Result:** Once the hero is 20% visible, nothing happens for 200 ms. Then the eyebrow floats up over 600 ms, the headline starts 150 ms after it, and the call to action 150 ms after that. Each part holds its final position, and because the trigger defaults to `triggerType: 'once'` the cascade plays a single time.

For a config that combines a sequence with a list, named effects and conditions in one place, see [the config object](config-object.md).

## Caveats {#caveats}

> [!WARNING]
> When referencing an effect inside a sequence registry, ensure `listContainer` is explicitly declared on the effect entry so the sequence runtime knows which elements to stagger.

> [!WARNING]
> Total run time grows with the number of participants. The last one starts at `delay + (count - 1) × offset`, and every participant is padded out to the sequence's full length, so the sequence does not report as finished until that tail has run. Twenty cards at `offset: 300` put the last start 5.7 seconds after the trigger — long enough that a scrolling visitor may never see it. Keep `delay + (count - 1) × offset` down to a second or two for anything driven by `viewEnter`.

## See also

- [What is a list?](what-is-a-list.md)
- [The config object](config-object.md)
- [What are effects?](what-are-effects.md)
- [Using sequences](using-sequences.md)
