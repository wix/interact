# API Reference

Look up classes, functions, element bindings and configuration types in `@wix/interact`.

## Core API

### Classes

- [**Interact**](interact-class.md) - Main interaction manager class
  - [Static methods](interact-class.md#static-methods): `create()`, `getInstance()`, `destroy()`, `setup()`, `registerEffects()`, `getRegisteredEffect()`, `use()`, `ready()`, `getController()`, and the sequence cache helpers
  - [Instance methods](interact-class.md#instance-methods): `init()`, `destroy()`, `has()`, `get()`
  - [Error handling](interact-class.md#error-handling)
- [**InteractionController**](interaction-controller.md) - Per-element controller returned by `Interact.getController()`

### Functions

- [**add(element, key?)**](functions.md#addelement-key) - Bind an element by its interaction key
- [**remove(key)**](functions.md#removekey) - Disconnect the controller for a key
- [**generate(config, options?)**](functions.md#generateconfig-options) - Generate CSS for animations, transitions and scroll-driven effects
  - [FOUC prevention](functions.md#fouc-prevention-viewenter), [scroll-driven CSS](functions.md#scroll-driven-css-viewprogress), [scroll-state CSS](functions.md#scroll-state-css-scrollstate) and [SSR](functions.md#server-side-rendering-ssr)

### Custom Elements

- [**interact-element**](interact-element.md) - Wrap interactive content in a custom element
  - [Methods](interact-element.md#methods), [framework integration](interact-element.md#framework-integration) and [browser support](interact-element.md#browser-support)

### Element Selection

- [**Element Selection Priority**](element-selection.md) - Understanding how elements are selected
  - [Selection priority order](element-selection.md#selection-priority-overview) with flowchart
  - [Common patterns](element-selection.md#common-patterns) and [troubleshooting](element-selection.md#troubleshooting)
  - [listContainer vs selector](element-selection.md#scenario-4-listcontainer--selector)

## Config Validation

Validate an `InteractConfig` statically — schema, referential, and semantic checks — with the separate [`@wix/interact-validate`](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) package. Use it in CI, at build time, or on LLM-generated configs.

- [**@wix/interact-validate README**](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) - `validateInteractConfig()`, `assertValidInteractConfig()`, options, and the full error-code catalogue
- [**Agent rules — validate.md**](https://wix.github.io/interact/rules/validate.md) - machine-readable rules for agents generating configs

## Type Definitions

### Configuration Types

- [**InteractConfig**](types.md#interactconfig) - Main configuration object
- [**Interaction**](types.md#interaction) - Individual interaction definition
- [**Effect**](types.md#effect) - Effect definition and parameters
- [**Condition**](types.md#condition) - Conditional interaction logic

### Trigger Types

- [**TriggerType**](types.md#triggertype) - Union of all supported triggers
- [**Trigger parameters**](types.md#trigger-parameters) - Configure viewport, pointer, animation and scroll-position events

### Effect Types

- [**TimeEffect**](types.md#timeeffect) - Time-based animations with examples
- [**ScrubEffect**](types.md#scrubeffect) - Progress-based animations with named ranges
- [**StateEffect**](types.md#stateeffect) - CSS transition effects
- [**EffectRef**](types.md#effectref) - Effect reference by ID

### Controllers and sequences

- [**IInteractionController**](types.md#iinteractioncontroller) - Controller interface
- [**IInteractElement**](types.md#iinteractelement) - Custom element interface
- [**EffectProperty**](types.md#effectproperty) - Animation content types
- [**Sequence types**](types.md#sequence-types) - `SequenceOptionsConfig`, `SequenceConfig`, `SequenceConfigRef`
- [**ReducedMotionPolicy**](types.md#reducedmotionpolicy) - What effects do under reduced motion
- [**Plugin types**](types.md#plugin-types) - `InteractPlugin`, `InteractPluginOptions`, and SSR style generators

## Quick start

Use the web entry point with an `<interact-element data-interact-key="hero">` wrapper.

```typescript
import { Interact } from '@wix/interact/web';

const instance = Interact.create({
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          duration: 400,
          keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
        },
      ],
    },
  ],
});
```

For other entry points and more complete examples, see [Getting started](../guides/getting-started.md), the [Effects guide](../guides/effects-and-animations.md) and [Examples](../examples/README.md).
