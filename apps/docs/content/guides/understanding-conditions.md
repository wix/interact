---
pills:
  defining: Defining
  media: Media
  selector: Selector
  where: Where they apply
  combining: Combining
  reduced: Reduced motion
---

# Understanding conditions

Conditions gate **when** an interaction, effect, or sequence is allowed to run. Use them to build responsive interactions that adapt to screen size, user preferences (like reduced motion), or the current state of the page — without duplicating configs or writing imperative checks.

A condition is a named, reusable rule defined once in the top-level `conditions` map and referenced by ID wherever you need it.

```ts
const config: InteractConfig = {
  conditions: {
    desktop: { type: 'media', predicate: '(min-width: 1024px)' },
  },
  effects: {
    lift: {
      duration: 300,
      easing: 'cubicOut',
      fill: 'both',
      keyframeEffect: {
        name: 'lift',
        keyframes: [
          { transform: 'translateY(0)' },
          { transform: 'translateY(-8px)' },
        ],
      },
    },
  },
  interactions: [
    {
      key: 'product-card',
      trigger: 'hover',
      conditions: ['desktop'], // only runs on viewports ≥ 1024px
      effects: [{ effectId: 'lift', selector: '.card-body' }],
    },
  ],
};
```

> [!NOTE]
> **Note:** Here the pointer stays over the product card while its `.card-body` child moves. Conditions never *cause* an interaction — a trigger does. They only decide whether a triggered interaction is permitted to run in the current environment.

## Defining conditions {#defining}

Every condition has two fields, and both are required:

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `type` | `'media' \| 'selector' \| 'container'` | *required* | How the condition is evaluated: `'media'` against the viewport, `'selector'` against the element. The schema accepts `'container'`, but Interact 2.8.8 does not evaluate container queries. |
| `predicate` | `string` | *required* | The media query or CSS selector to test, matching the `type`. |

```ts
// inside InteractConfig
conditions: {
  'desktop':    { type: 'media',    predicate: '(min-width: 1024px)' },
  'can-hover':  { type: 'media',    predicate: '(hover: hover)' },
  'is-active':  { type: 'selector', predicate: '.is-active' },
},
```

## Media conditions {#media}

A media condition evaluates a standard CSS media query against the viewport. Use it to target device width, pointer capabilities, or user preferences.

```ts
// inside InteractConfig
conditions: {
  'desktop':        { type: 'media', predicate: '(min-width: 1024px)' },
  'mobile':         { type: 'media', predicate: '(max-width: 767px)' },
  'can-hover':      { type: 'media', predicate: '(hover: hover)' },
  'prefers-motion': {
    type: 'media',
    predicate: '(prefers-reduced-motion: no-preference)',
  },
},
```

Write the predicate without the `@media` keyword — just the query itself, as it would appear inside the parentheses of a media rule.

Media conditions are evaluated with `window.matchMedia` at runtime and emitted as `@media` rules in the [generated CSS](../getting-started/html-integration.md#generate), so they re-evaluate automatically when the viewport changes. Interact also registers a change listener on each media query list: when the match state flips, the affected element is disconnected and reconnected, so a gated interaction is attached once the query starts matching and torn down when it stops.

## Selector conditions {#selector}

Use a selector condition on an **effect** to test its target. For example, a hover can start a glow only when the link has the class `.is-active`. Putting this condition on the interaction does not gate its ordinary effects.

```ts
// inside InteractConfig
conditions: {
  'is-active': { type: 'selector', predicate: '.is-active' },
},
interactions: [
  {
    key: 'menu-item',
    trigger: 'hover',
    effects: [{ effectId: 'glow', conditions: ['is-active'] }],
  },
],
```

Generated CSS wraps each predicate in `:is(...)` and responds to class changes. The runtime also tests the target with `Element.matches()`. Event handlers check when the event fires. Pointer and scroll handlers check when they attach, so changing a class alone does not attach a skipped handler.

### The & placeholder

During CSS generation, Interact substitutes the target selector for `&`. The runtime passes the predicate to `matches()` without that substitution. Use a complete selector such as `.theme-dark *` when a handler must check an ancestor.

- **Without `&`** — the predicate is appended to the element's selector, forming a compound selector. The target itself has to match.
- **With `&`** — every `&` in the predicate is replaced by the element's selector, and the result becomes the whole selector. This substitution applies only to generated CSS.

For an element keyed `menu-item`, whose base selector is `[data-interact-key="menu-item"]`:

| Predicate | Resulting selector | Matches when |
| --- | --- | --- |
| `.is-active` | `[data-interact-key="menu-item"]:is(.is-active)` | the element itself carries `.is-active` |
| `.theme-dark *` | `[data-interact-key="menu-item"]:is(.theme-dark *)` | the element has a `.theme-dark` ancestor |
| `:nth-child(odd)` | `[data-interact-key="menu-item"]:is(:nth-child(odd))` | the element is an odd-numbered child |

> [!WARNING]
> Use `.theme-dark` to match a target that has the class itself. Use `.theme-dark *` to match a target inside an ancestor with that class.

### Example: gating a glow to a dark-theme ancestor {#ex-glow}

```ts Config
const config: InteractConfig = {
  conditions: {
    'dark-theme': { type: 'selector', predicate: '.theme-dark *' },
  },
  effects: {
    glow: {
      duration: 300,
      easing: 'quadOut',
      fill: 'both',
      keyframeEffect: {
        name: 'glow',
        keyframes: [
          { boxShadow: '0 0 0 0 rgba(120, 180, 255, 0)' },
          { boxShadow: '0 0 24px 4px rgba(120, 180, 255, 0.6)' },
        ],
      },
    },
  },
  interactions: [
    {
      key: 'menu-item',
      trigger: 'hover',
      effects: [{ effectId: 'glow', conditions: ['dark-theme'] }],
    },
  ],
};
```

```html Markup
<nav class="theme-dark">
  <a data-interact-key="menu-item" href="/pricing">Pricing</a>
</nav>
```

> [!RESULT]
> With the vanilla entry point, bind the link using `add(link, 'menu-item')`. Hovering or focusing it starts the glow only when the link has a `.theme-dark` ancestor.

## Where conditions can be applied {#where}

Media conditions can gate any of the three levels below. Reference them by id in a `conditions: string[]` array. All listed media conditions must match. For selector conditions, use the effect placement shown above.

| Level | Effect when it fails |
| --- | --- |
| interaction | The entire interaction (all its effects and sequences) is gated. |
| effect | Only that individual effect is gated. |
| sequence | The whole sequence is gated. |

```ts
// inside interactions[]
{
  key: 'card',
  trigger: 'viewEnter',
  // interaction-level: gates everything below
  conditions: ['desktop'],
  effects: [
    {
      duration: 400,
      fill: 'backwards',
      keyframeEffect: { name: 'reveal', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    },
    // effect-level: gates only this effect
    {
      conditions: ['prefers-motion'],
      duration: 400,
      fill: 'backwards',
      keyframeEffect: {
        name: 'extra',
        keyframes: [{ transform: 'translateY(8px)' }, { transform: 'translateY(0)' }],
      },
    },
  ],
},
```

## Combining conditions {#combining}

List several IDs to require all of them — `conditions: ['desktop', 'can-hover']` runs only when **both** match. Interact groups the referenced conditions by type before applying them:

- Multiple media predicates are merged into a single and-joined media query, so `['desktop', 'can-hover']` becomes `((min-width: 1024px)) and ((hover: hover))`.
- Multiple selector predicates are each wrapped in `:is(...)` and concatenated, so `['is-active', 'is-open']` becomes `:is(.is-active):is(.is-open)` — the element must satisfy every one.
- Mixing the two types is fine. The media part gates the rule as an `@media` query, the selector part narrows the selector, and the effect runs only when both hold.

> [!WARNING]
> A `conditions` array is always AND — there is no OR form. Each predicate is also wrapped in parentheses before being joined, so a comma-separated media query list in a single predicate does not work either. To express OR, declare two effects (or two interactions), each carrying one condition.

## Reduced motion {#reduced}

Interact respects `prefers-reduced-motion: reduce` without any conditions in your config. Every effect has a `reducedMotionPolicy` — what it does for a user who prefers reduced motion — and the default, `'collapse'`, plays the effect with a duration of 0: the element jumps to its end state instead of animating there.

| Value | Under reduced motion |
| --- | --- |
| `'collapse'` | The default. Plays with duration 0 and keeps everything else — delay, iterations, fill, keyframes — so the element lands on its end state. Transitions become 0 ms and keep their delay. An effect with no end state — a looping effect, or any `viewProgress` or `pointerMove` effect — is dropped instead. |
| `'ignore'` | Plays as usual. |
| `'cancel'` | Dropped, exactly as if it carried a `(prefers-reduced-motion: no-preference)` media condition. An earlier effect of the same interaction on the same target may then apply instead. |
| an effect id | Replaced by the animation of that entry in the `effects` map — its effect type, keyframes and timing — while keeping the original's target, conditions, `effectId` and `triggerType`. The replacement has to exist and be the same kind of effect (time-based, scroll- or pointer-driven, or a state transition); otherwise the effect collapses. |

Set `reducedMotionPolicy` on an effect, a sequence or an interaction. The most specific level wins: an inline effect, then its entry in the `effects` map, then the sequence, then the interaction, then the instance, then `'collapse'`.

```ts
const config: InteractConfig = {
  effects: {
    fade: {
      keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
      duration: 300,
      easing: 'ease-out',
      fill: 'backwards',
    },
  },
  interactions: [
    {
      key: 'hero-title',
      trigger: 'viewEnter',
      effects: [
        {
          keyframeEffect: {
            name: 'fade-move',
            keyframes: [
              { opacity: 0, transform: 'translateY(50px) rotate(-2deg)' },
              { opacity: 1, transform: 'translateY(0) rotate(0deg)' },
            ],
          },
          duration: 800,
          fill: 'backwards',
          // swap in the subtle `fade` effect instead of collapsing
          reducedMotionPolicy: 'fade',
        },
      ],
    },
    {
      key: 'background',
      trigger: 'viewProgress',
      // interaction-level: the default for every effect below
      reducedMotionPolicy: 'cancel',
      effects: [{ namedEffect: { type: 'ParallaxScroll' }, fill: 'both' }],
    },
  ],
};
```

- A sequence's stagger (`offset`) collapses to 0 under reduced motion, so its items land together — unless the sequence's own policy resolves to `'ignore'`. Its `delay` and its effects' delays are kept.
- An effect that an `animationEnd` trigger waits on resolves its policy from its `effects` entry and the instance only, so set it there rather than where the effect is used.
- The outcome follows the user's preference live: when it changes, Interact re-applies the affected interactions, with no reload.

### Setting the default

The instance-wide policy is not a config field. Pass it to `Interact.setup()` for every instance, or to `Interact.create()` for one:

```ts
// keep every effect as authored, unless it sets its own policy
Interact.setup({ reducedMotionPolicy: 'ignore' });

// or for a single instance
Interact.create(config, { reducedMotionPolicy: 'cancel' });
```

`forceReducedMotion` — on the same two calls — applies the reduced-motion outcome regardless of the OS setting:

```ts
Interact.setup({ forceReducedMotion: true });
```

[generate()](../getting-started/html-integration.md#generate) emits both outcomes of every effect under mutually exclusive `prefers-reduced-motion` media queries, so the pre-generated CSS and the runtime agree. It reads the `Interact.setup()` values when it runs; if an instance overrides them, pass the same `reducedMotionPolicy` and `forceReducedMotion` to `generate()`.

> [!WARNING]
> The policy applies to every effect that runs under reduced motion — including one you gated yourself on a `(prefers-reduced-motion: reduce)` media condition. Such a hand-written fallback collapses like any other effect unless it sets `reducedMotionPolicy: 'ignore'`. Naming the fallback's effect id as the policy of the main effect does the same job in one line.

## Validation {#validation}

Condition IDs referenced from a `conditions: [...]` array must exist in the top-level `conditions` map, and media predicates must be valid media queries. [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) checks both. Invalid media predicates are reported as **errors**; unreferenced condition definitions are reported as **warnings**. Use `strict: true` to promote warnings to errors, or `severityOverrides` to tune them.

It checks `reducedMotionPolicy` as well. On an effect, an id that is missing from the `effects` map (`REDUCED_MOTION_EFFECT_NOT_FOUND`) or that names a different kind of effect (`REDUCED_MOTION_INCOMPATIBLE_EFFECT`) is an **error**; inherited from an interaction or a sequence, the same problems are **warnings**, because the effects that inherit them collapse. The instance-wide policy is not part of the config, so the validator assumes `'collapse'`.

## See also

- [The config object](config-object.md)
- [Responsive animation design](responsive-design.md)
- [What are effects?](what-are-effects.md)
- [What is a sequence?](what-is-a-sequence.md)
- [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate)
