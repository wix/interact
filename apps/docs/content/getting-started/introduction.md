---
pills:
  what: What is Interact?
  intelligence: Motion intelligence
  modern: Built for motion
---

::: banner

[ABOUT INTERACT](../../visual-examples/index-mobile.html "Four sheets numbered 1 to 4 unfolding into a ring of faces as the hero is scrolled")

:::

# About Interact

Interact is a web animation and interaction library for building interactive experiences with motion. It helps developers, designers, and anyone building websites or apps create responsive, high-performance motion experiences.

> [!NOTE]
> **Note:** The hero above is scrolled on its own: put the pointer over it and the four sheets unfold into the ring, then the page carries on scrolling normally. It is the one visual on this site the reader drives rather than watches.

## What is Interact? {#what}

Interact provides a structured way to connect user actions with visual changes — from simple UI animations to complex, coordinated page experiences.

Interact uses a declarative JavaScript API that describes interactions as structured configuration rather than imperative animation code. This makes interactions easier to write, review, and maintain as projects grow.

The same structure is also easy for large language models (LLMs) to understand and generate. Because interactions are expressed as intent rather than low-level animation instructions, AI can reliably create, modify, and extend them while keeping the configuration predictable and readable. Interact ships [agent rules](https://github.com/wix/interact/tree/master/packages/interact/rules) that teach a coding agent the configuration format and the available triggers and effects.

An `InteractConfig` is plain data and fully JSON-serializable, with one exception: a `customEffect` holds a JavaScript function, so any configuration that uses one cannot round-trip through JSON. The same applies to `offsetEasing` when you pass a function instead of an easing name.

With Interact, you define the relationship between:

- **Triggers** — what starts the interaction
- **Effects** — what animation should happen
- **Elements** — what should respond

Instead of implementing each animation and coordinating it with triggers in imperative code, you describe the relationship between triggers, effects, and elements in a structured configuration.

### Example: a hero section that animates on entry

Start from the intent. When a visitor scrolls the hero section into view:

- Reveal the headline
- Animate the image
- Stagger the cards

Interact translates that behavior into a structured configuration:

```ts
const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        { key: 'hero-headline', effectId: 'headline-reveal' },
        { key: 'hero-image', effectId: 'hero-image-animate' },
      ],
      sequences: [
        {
          effects: [
            {
              key: 'hero-cards',
              listContainer: '.cards-list',
              listItemSelector: '.card',
              effectId: 'card-reveal',
            },
          ],
          offset: 120,
        },
      ],
    },
  ],
  effects: {
    'headline-reveal': {
      namedEffect: { type: 'RevealIn', from: 'bottom' },
      duration: 600,
      triggerType: 'once',
    },
    'hero-image-animate': {
      namedEffect: { type: 'FadeIn' },
      duration: 800,
      easing: 'ease-out',
      triggerType: 'once',
    },
    'card-reveal': {
      namedEffect: { type: 'FloatIn', from: 'bottom' },
      duration: 500,
      triggerType: 'once',
    },
  },
};
```

Every `effectId` in `interactions` points at an entry in the top-level `effects` registry, which is where the animation itself is defined once and reused. The `namedEffect` values above come from `@wix/motion-presets`.

> [!RESULT]
> **Result:** When the hero section scrolls into view, the headline reveals upward, the image fades in over 800 ms, and each card floats up in turn, 120 ms apart.

This is an **interaction**: a reusable definition of behavior that describes when something happens, what should happen, and which elements should respond.

## From motion infrastructure to motion intelligence {#intelligence}

Animation libraries gave developers powerful tools to create motion. Interact introduces a structured interaction model that makes motion easier to create, understand, and scale.

The same structure that makes Interact easier for developers also makes it easier for AI systems to work with. Interact configurations are predictable, semantic, and based on intent. This allows large language models to generate, modify, and reason about interactions without having to reconstruct complex imperative animation code.

This predictable, declarative structure gives developers and AI a shared way to describe interactive behavior. Given a plain-language prompt:

```text
Create a hero animation. When the section enters the viewport, reveal the
headline, animate the image, and stagger the feature cards.
```

An agent produces the same configuration shape you would write by hand:

```ts
const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        { key: 'hero-headline', effectId: 'headline-reveal' },
        { key: 'hero-image', effectId: 'hero-image-animate' },
      ],
      sequences: [
        {
          effects: [{ key: 'hero-cards', effectId: 'card-reveal' }],
          offset: 120,
        },
      ],
    },
  ],
  effects: {
    'headline-reveal': {
      namedEffect: { type: 'RevealIn', from: 'bottom' },
      duration: 600,
      triggerType: 'once',
    },
    'hero-image-animate': {
      namedEffect: { type: 'FadeIn' },
      duration: 800,
      easing: 'ease-out',
      triggerType: 'once',
    },
    'card-reveal': {
      namedEffect: { type: 'FloatIn', from: 'bottom' },
      duration: 500,
      triggerType: 'once',
    },
  },
};
```

## Built for modern web motion {#modern}

Interact combines:

- Powerful animation capabilities
- A declarative way to define interactions
- Reusable effects and sequences
- Responsive behavior across devices
- High-performance execution through `@wix/motion`

Interact describes the interaction; `@wix/motion` executes the animation. Together, they provide a foundation for building the next generation of motion experiences.

Ready to build? [Create your first interaction.](first-interaction.md)

## See also

- [Installation and entry points](installation.md)
- [My first interaction](first-interaction.md)
- [The config object](../guides/config-object.md)
- [Named effects](../guides/named-effects.md)
