---
pills:
  inline: Inline or reusable
  trigger: Pick a trigger
  stagger: Stagger a list
  timing: Tune the timing
  validate: Validate
---

# Using sequences

Attach, configure, and trigger staggered sequences in a live Interact config.

Once you know [what a sequence is](what-is-a-sequence.md), using one comes down to three decisions: whether to define it inline or as a reusable top-level entry, which trigger drives it, and whether it targets discrete elements or a `listContainer`.

## 1. Choose inline or reusable {#inline}

Register [FadeIn](named-effects.md) before generating CSS and creating the runtime. With the `card-fade` effect defined below, define the sequence directly inside the interaction's `sequences` array:

```ts
// inside interactions[]
{
  key: 'card-row',
  trigger: 'viewEnter',
  params: { threshold: 0.2 },
  sequences: [
    {
      offset: 120,
      effects: [{ effectId: 'card-fade', listContainer: '.cards' }],
    },
  ],
}
```

For a sequence reused across multiple interactions, define it once under the top-level `sequences` record and reference it by `sequenceId`:

```ts
import type { InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  effects: {
    'card-fade': {
      duration: 600,
      easing: 'ease-out',
      fill: 'both',
      namedEffect: { type: 'FadeIn' },
    },
  },
  sequences: {
    'cards-in': {
      offset: 120,
      effects: [{ effectId: 'card-fade', listContainer: '.cards' }],
    },
  },
  interactions: [
    {
      key: 'card-row',
      trigger: 'viewEnter',
      sequences: [{ sequenceId: 'cards-in' }],
    },
  ],
};
```

A `sequenceId` must point to an existing key in `config.sequences`, or validation fails with `SEQUENCE_ID_NOT_FOUND`.

## 2. Pick a trigger {#trigger}

Sequences work with the same event triggers as single effects: `viewEnter`, `animationEnd`, `hover`, `click`, `interest`, `activate` and `scrollState`.

Sequences are **not** supported on the continuous triggers `viewProgress` and `pointerMove`. Those handlers ignore a pre-created sequence, and a sequence distributes time-based delays that a scrubbed timeline has nothing to do with — so their interactions accept an `effects` array and no `sequences`.

For `hover`, `click` (and their accessible variants `interest` and `activate`) and `scrollState`, playback behaviour is controlled by setting `triggerType` on the sequence config itself, not on the individual effects inside it — a `triggerType` on the sequence overrides whatever the participating effects declare:

```ts
// inside interactions[]
{
  key: 'menu',
  trigger: 'click',
  sequences: [
    {
      // or 'repeat' | 'once' | 'state'
      triggerType: 'alternate',
      offset: 80,
      effects: [{
        duration: 250, fill: 'both',
        keyframeEffect: { name: 'menu-reveal', keyframes: [{ opacity: 0.5 }, { opacity: 1 }] },
      }],
    },
  ],
}
```

For `viewEnter`, `triggerType` defaults to `'once'`. Use that mode when an effect in the sequence shares the source key. An `animationEnd` handler plays the sequence on each matching event, so keep unrelated animations off the source and its descendants.

## 3. Stagger a list {#stagger}

Sequences are most commonly paired with a [listContainer](what-is-a-list.md) so each child of the container gets its own offset animation start:

```ts
// inside a sequence config
effects: [{ effectId: 'card-fade', listContainer: '.cards' }];
```

Since the effect targets the list rather than a single key, newly added children are automatically picked up and animated with the correct recalculated offset — you don't need to re-register anything when the DOM changes.

### Stagger in generated CSS {#generated-css}

`generate()` emits one rule per effect. At runtime the sequence sets custom properties for each item's index and the last index. The browser uses those values to calculate each delay. Keep the sequence ID and config order consistent between the server and the browser.

Use a string for `offsetEasing` when generating CSS. A JavaScript easing function causes `generate()` to skip the sequence, so an entrance can flash before Interact starts.

## 4. Tune the timing {#timing}

- `offset` — milliseconds between the start of each participant's animation. Must be zero or greater; a negative value raises `NEGATIVE_OFFSET`.
- `offsetEasing` — a CSS or `@wix/motion` easing name that reshapes how the offsets are distributed (front-loaded vs. back-loaded) rather than spacing them evenly. Defaults to `'linear'`.
- `delay` — a single base delay, in milliseconds, applied before the whole sequence starts. It stacks on top of each participant's own `delay` and is separate from `offset`. Must be zero or greater; a negative value raises `NEGATIVE_DELAY`.

For users who prefer reduced motion, the stagger collapses: `offset` becomes 0, so the items land together. The sequence keeps its `offset` only when its `reducedMotionPolicy` resolves to `'ignore'`. `delay` is kept either way. See [Reduced motion](understanding-conditions.md#reduced).

## 5. Validate before shipping {#validate}

Run the config through [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) before calling `Interact.create()`.

`validateInteractConfig(config)` returns every issue it finds, errors and warnings alike:

```ts {partial}
import { validateInteractConfig } from '@wix/interact-validate';

const result = validateInteractConfig(config);
// result.valid is false only when at least one issue has severity 'error'
result.errors.forEach(({ severity, code, path }) => {
  console.log(severity, code, path.join('.'));
});
```

`assertValidInteractConfig(config)` throws an `InteractValidationError` — but only on errors, never on warnings:

```ts {partial}
import { assertValidInteractConfig } from '@wix/interact-validate';

// throws when result.valid === false
assertValidInteractConfig(config);
```

For sequences, the split is:

- **Errors** (these throw): a dangling `sequenceId` reference (`SEQUENCE_ID_NOT_FOUND`), and negative `offset` / `delay` values (`NEGATIVE_OFFSET`, `NEGATIVE_DELAY`).
- **Warnings** (these do not throw): a dangling `effectId` reference (`EFFECT_ID_NOT_FOUND`) and a sequence defined but never referenced (`UNUSED_SEQUENCE`).

> [!NOTE]
> **Tip:** Read `result.errors` from `validateInteractConfig` in CI rather than relying on `assertValidInteractConfig` alone, or the warnings will pass silently. Passing `{ strict: true }` promotes every issue to an error if you want the assertion to cover them too.

## Example: staggering a card grid on view enter {#example}

```ts Config
import type { InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'card-row',
      trigger: 'viewEnter',
      params: { threshold: 0.2 },
      sequences: [{ sequenceId: 'cards-in' }],
    },
  ],

  effects: {
    'card-fade': {
      duration: 600,
      easing: 'ease-out',
      fill: 'both',
      namedEffect: { type: 'FadeIn' },
    },
  },

  sequences: {
    'cards-in': {
      offset: 120,
      offsetEasing: 'quadOut',
      effects: [{ effectId: 'card-fade', listContainer: '.cards' }],
    },
  },
};
```

```html Markup
<interact-element data-interact-key="card-row">
  <div class="cards">
    <article class="card">One</article>
    <article class="card">Two</article>
    <article class="card">Three</article>
    <article class="card">Four</article>
  </div>
</interact-element>
```

> [!RESULT]
> **Result:** When the row is 20% visible, the four cards fade in one after another. `offsetEasing: 'quadOut'` front-loads the cascade, so the gap between the first two cards is wider than the gap between the last two; the fourth card starts 360 ms after the first and finishes 600 ms later. Cards appended to `.cards` afterwards join the same sequence with recalculated offsets.

## See also

- [What is a sequence?](what-is-a-sequence.md)
- [Using lists](using-lists.md)
- [Effects array and cascading logic](effects-array.md)
- [Understanding conditions](understanding-conditions.md)
