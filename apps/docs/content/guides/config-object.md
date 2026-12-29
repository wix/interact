---
pills:
  structure: Structure
  fields: Fields
  example: Example
---

::: hero

[CONFIG OBJECT](../../visual-examples/config-object-cards.html "Three named objects — Hexagon, Rectangle, Circles — gliding in on viewEnter")

# The config object

`InteractConfig` is the single object that describes every interaction on a page. You build the whole thing up front and hand it to `Interact.create()`, which wires up the triggers, observers, and timelines — or to `generate()`, which turns it into static CSS at build time.

It has one required field, `interactions`, plus three optional registries of reusable pieces that those interactions reference by id.

## Structure {#structure}

```ts
type InteractConfig = {
  interactions: Interaction[];                  // REQUIRED
  effects?: Record<string, Effect>;            // reusable, by effectId
  sequences?: Record<string, SequenceConfig>;  // reusable, by sequenceId
  conditions?: Record<string, Condition>;      // named; keys are the ids
};
```

## Fields {#fields}

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `interactions` | `Interaction[]` | — | **Required.** Every interaction on the page. Each one binds a trigger on a source element to one or more effects. |
| `effects` | `Record<string, Effect>` | omitted | Reusable effects. The key is the `effectId` that an interaction, a sequence, or an `animationEnd` trigger refers to. |
| `sequences` | `Record<string, SequenceConfig>` | omitted | Reusable sequences. The key is the `sequenceId` that an interaction refers to. |
| `conditions` | `Record<string, Condition>` | omitted | Named conditions. The key is the id listed in a `conditions` array on an interaction, an effect, or a sequence. |
| `$<name>` | `unknown` | omitted | Plugin config. Not a top-level key: a `$`-prefixed field sits on an individual interaction or effect and routes its value to the plugin registered under `<name>`. Interact never inspects the value, and it is the only unknown key [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) accepts on an interaction or an effect. See [Plugins](plugins.md#field). |

## Interactions {#interactions}

An interaction binds a trigger — `hover`, `click`, `interest`, `activate`, `viewEnter`, `viewProgress`, `scrollState`, `pointerMove`, or `animationEnd` — on a source element to one or more effects that play in response. It is the only required part of a config: a config with no registries still works, a config with no interactions does nothing.

Set `reducedMotionPolicy` on an interaction to choose what its effects do for users who prefer reduced motion. It is the default for every effect and sequence inside.

See [What is an interaction?](what-is-an-interaction.md)

## Effects {#effects}

An effect is a single visual change applied to a target element when its interaction's trigger fires. Each effect carries exactly one of:

- `namedEffect` — a registered named effect
- `keyframeEffect` — your own keyframes
- `customEffect` — an imperative per-frame callback
- `transition` or `transitionProperties` — a CSS style toggle

Declaring an effect inline on an interaction is fine. Putting it in the `effects` registry instead lets several interactions share one definition, and gives `animationEnd` an `effectId` to wait on.

An effect's own `reducedMotionPolicy` wins over the one on its sequence or interaction. Its value can also be the id of another entry in the `effects` registry, which then plays instead.

See [What are effects?](what-are-effects.md)

## Sequences {#sequences}

A sequence coordinates several effects, optionally with staggered timing, so that they fire and are controlled as one orchestrated group instead of as separate effects.

A sequence takes a `reducedMotionPolicy` too. It is the default for the sequence's effects, and it decides whether the stagger is kept.

See [What is a sequence?](what-is-a-sequence.md)

> [!NOTE]
> **Note:** The config root has no `reducedMotionPolicy`. To set a default for everything, pass it to `Interact.setup()` or `Interact.create()`. See [Reduced motion](understanding-conditions.md#reduced).

## Conditions {#conditions}

A condition is a named predicate that decides whether something applies. Two useful types are media and selector conditions.

- `media` — a CSS media query, evaluated against the environment: `{ type: 'media', predicate: '(min-width: 768px)' }`
- `selector` — a CSS selector, evaluated against the DOM: `{ type: 'selector', predicate: '.dark-theme *' }`

Reference a media condition by id on an interaction, effect or sequence. To test whether a target matches a selector, put the selector condition on that effect.

See [Understanding conditions](understanding-conditions.md)

## Example {#example}

The demo beside this article keeps the structure as the subject, and it shows the registries earning their keep: **one effect, reused**. The glide is declared once in the top-level `effects` map as `glide-in`, and each of the three objects is an interaction that references it by `effectId`. The `key` on an interaction is the name printed on its card — matching a name in the picture to a `key` in the code is the whole point. The only value written per card is `delay`, set on the reference, which is what staggers them.

::: release

```ts Config
import { Interact, type InteractConfig } from '@wix/interact/web';
import { GlideIn } from '@wix/motion-presets';

const config: InteractConfig = {
  // ONE definition, reused by every card below.
  effects: {
    'glide-in': {
      namedEffect: { type: 'GlideIn', from: 'bottom' },
      duration: 1200,
      fill: 'both',
    },
  },

  // One interaction per object. The `key` is the name printed on the card,
  // and `delay` is the only thing that differs between them.
  interactions: [
    {
      key: 'hexagon',
      trigger: 'viewEnter',
      effects: [{ effectId: 'glide-in' }],
    },
    {
      key: 'rectangle',
      trigger: 'viewEnter',
      effects: [{ effectId: 'glide-in', delay: 700 }],
    },
    {
      key: 'circles',
      trigger: 'viewEnter',
      effects: [{ effectId: 'glide-in', delay: 1400 }],
    },
  ],
};

Interact.registerEffects({ GlideIn }); // required before create() when using namedEffect
Interact.create(config);
```

```html Markup
<!-- each keyed element matches an interaction key above -->
<interact-element data-interact-key="hexagon">
  <div class="card">…</div>
</interact-element>

<interact-element data-interact-key="rectangle">
  <div class="card">…</div>
</interact-element>

<interact-element data-interact-key="circles">
  <div class="card">…</div>
</interact-element>
```

:::

## See also

- [What is an interaction?](what-is-an-interaction.md)
- [What are effects?](what-are-effects.md)
- [What is a sequence?](what-is-a-sequence.md)
- [Understanding conditions](understanding-conditions.md)
