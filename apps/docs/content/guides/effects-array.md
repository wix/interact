---
pills:
  many: Many targets
  override: Overriding
  sequences: Sequences
  cascade: Cascade
---

# Effects array and cascading logic

Because a trigger and its effects are described separately, a single trigger doesn't have to drive a single animation. An interaction holds an **array** of effects, and every effect in that array fires from the same trigger event. Since each effect resolves its own separate target, one trigger can orchestrate a whole set of animations across many different elements at once.

## One trigger, many targets {#many}

The effects array is how you compose a scene. Each entry is an independent effect with its own target and its own animation payload; they all fire together when the trigger activates.

### Example: one trigger animating four elements of a hero section {#ex-hero}

Here's a hero section that comes to life as a single unit when it scrolls into view — the background fades, the heading glides in, the subtitle follows, and the call-to-action pops — all from one `viewEnter` interaction:

```ts
const config: InteractConfig = {
  interactions: [
    {
      // SOURCE — one trigger observes the section entering the viewport
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          key: 'hero-bg', // TARGET 1 — the background image
          namedEffect: { type: 'FadeIn' },
          duration: 1000,
        },
        {
          key: 'hero-title', // TARGET 2 — the heading
          namedEffect: { type: 'GlideIn' },
          duration: 800,
        },
        {
          key: 'hero-subtitle', // TARGET 3 — the subtitle
          namedEffect: { type: 'FadeIn' },
          duration: 800,
          delay: 200,
        },
        {
          key: 'hero-cta', // TARGET 4 — the button
          namedEffect: { type: 'BounceIn' },
          duration: 600,
          delay: 400,
        },
      ],
    },
  ],
};
```

> [!RESULT]
> **Result:** A single trigger choreographs four elements. Each effect points at a different element, so they animate side by side without interfering with one another. This is the everyday use of the effects array — spreading one trigger across several distinct targets.

## Multiple effects on the same target override each other {#override}

Both `namedEffect` and `keyframeEffect` are ultimately compiled down to the CSS `animation` property on their target element. When two such effects in the same interaction land on the **exact same element**, the one applied last overrides the ones before it — the earlier animations do not show.

> [!NOTE]
> **Note:** What counts as "the same element"? Interact compares the whole `ElementIdentifier` (`key` plus `selector` / `listContainer` / `listItemSelector`). Two effects with matching identifiers resolve to the same element; if any field differs, they are different elements. See [source and target resolving](source-target.md) for the details.

This means the effects array is **not** the tool for layering several animations onto a single element:

```ts
// inside interactions[]
// Both effects target the same element ('panel'). The 'grow' animation
//  overrides 'slide' — only the last one runs.
{
  key: 'panel',
  trigger: 'viewEnter',
  effects: [
    {
      keyframeEffect: {
        name: 'slide',
        keyframes: [
          { transform: 'translateX(-40px)' },
          { transform: 'translateX(0)' },
        ],
      },
      duration: 600,
    },
    {
      keyframeEffect: {
        name: 'grow',
        keyframes: [
          { transform: 'scale(0.8)' },
          { transform: 'scale(1)' },
        ],
      },
      duration: 600,
    },
  ],
}
```

To play multiple animations together on one element, use a sequence instead. The effects inside a sequence are coordinated into a single timeline and never override one another — they combine into one orchestrated animation. See [what is a sequence?](what-is-a-sequence.md) and [using sequences](using-sequences.md).

## The sequences array works the same way, with one difference {#sequences}

An interaction can also hold an array of sequences, and it behaves just like the effects array at the top level: every sequence fires from the same trigger, and each sequence can carry its own `conditions`, so the array defines the same kind of conditional cascade.

The difference is what happens **inside** each entry. Where two effects targeting the same element in the effects array override each other, the effects *within a single sequence* can coexist on the same target — they're merged into one coordinated timeline rather than competing for the element's animation property. That's exactly why sequences are the right choice for layering animations on one element.

## The array as a cascade: conditional, responsive effects {#cascade}

If stacking effects on one target overrides, why would you ever point two effects at the same element on purpose? For **responsive and conditional behavior**.

Each effect can carry its own `conditions`. Combined with the last-one-wins override, the effects array becomes an ordered **cascade** for a single target — much like the CSS cascade. You list variants of the same animation, each gated by a condition, and order them from the most general fallback to the most specific override. Whichever conditions match determine what runs, and when more than one matches, the effect placed later wins.

### Example: a responsive cascade on a single target {#ex-cascade}

```ts
const config: InteractConfig = {
  conditions: {
    desktop: { type: 'media', predicate: '(min-width: 1024px)' },
    'reduced-motion': {
      type: 'media',
      predicate: '(prefers-reduced-motion: reduce)',
    },
  },
  interactions: [
    {
      key: 'panel',
      trigger: 'viewEnter',
      effects: [
        // Baseline for every device — no conditions, so it's the fallback.
        {
          namedEffect: { type: 'FadeIn' },
          duration: 400,
        },
        // Richer motion on larger screens — overrides the baseline when it matches.
        {
          namedEffect: { type: 'SlideIn' },
          duration: 700,
          conditions: ['desktop'],
        },
        // Accessibility override — wins wherever the user asked for reduced motion.
        // 'ignore' lets it play its own short fade; without it the effect would collapse.
        {
          namedEffect: { type: 'FadeIn' },
          duration: 200,
          conditions: ['reduced-motion'],
          reducedMotionPolicy: 'ignore',
        },
      ],
    },
  ],
};
```

> [!RESULT]
> **Result:** All three effects target the same panel, but only the ones whose conditions match are applied — and their order defines the cascade. Because a later applicable effect overrides an earlier one, place broad defaults first and the higher-priority overrides last. For everything you can express with conditions, see [understanding conditions](understanding-conditions.md); for the shorter way to swap an effect under reduced motion, see [reduced motion](understanding-conditions.md#reduced).

## See also

- [What is an interaction?](what-is-an-interaction.md)
- [Multi-interaction compositions](multi-interaction.md)
- [Source and target resolving](source-target.md)
- [Understanding conditions](understanding-conditions.md)
- [What is a sequence?](what-is-a-sequence.md)
