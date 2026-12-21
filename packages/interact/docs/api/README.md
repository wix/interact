# API Reference

Complete reference documentation for all public APIs in `@wix/interact`.

## Core API

### Classes

- [**Interact**](interact-class.md) - Main interaction manager class
  - [Static methods](interact-class.md#static-methods): `create()`, `getInstance()`, `destroy()`, `setup()`, `registerEffects()`, `getRegisteredEffect()`, `use()`, `ready()`, `getController()`, and the sequence cache helpers
  - [Instance methods](interact-class.md#instance-methods): `init()`, `destroy()`, `has()`, `get()`
  - [Error handling](interact-class.md#error-handling)
- [**InteractionController**](interaction-controller.md) - Per-element controller returned by `Interact.getController()`

### Functions

- [**add(element, key?)**](functions.md#addelement-key) - Add interactions to an element
  - [Usage examples](functions.md#examples) and [advanced usage](functions.md#advanced-usage)
- [**remove(key)**](functions.md#removekey) - Remove interactions from an element
- [**generate(config, options?)**](functions.md#generateconfig-options) - Generate complete CSS for all animations, transitions, scroll-driven effects, and FOUC prevention
  - [What it generates](functions.md#what-it-generates), [benefits](functions.md#benefits), and [use cases](functions.md#use-cases)
  - [FOUC prevention](functions.md#fouc-prevention-viewenter), [scroll-driven CSS](functions.md#scroll-driven-css-viewprogress), and [SSR](functions.md#server-side-rendering-ssr)

### Custom Elements

- [**interact-element**](interact-element.md) - Custom element for wrapping interactive content
  - [Properties](interact-element.md#properties) and [methods](interact-element.md#methods)
  - [Framework integration](interact-element.md#framework-integration) (vanilla JS and React)
  - [Lifecycle](interact-element.md#lifecycle) and [browser support](interact-element.md#browser-support)
- List management with [`watchChildList()`](interaction-controller.md#watchchildlistlistcontainer-string) - Track items added to and removed from a list container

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
- [**ViewEnterParams**](types.md#viewenterparams) - Viewport entry configuration
- [**PointerMoveParams**](types.md#pointermoveparams) - Pointer movement configuration
- [**AnimationEndParams**](types.md#animationendparams) - Animation completion triggers

### Effect Types

- [**TimeEffect**](types.md#timeeffect) - Time-based animations with examples
- [**ScrubEffect**](types.md#scrubeffect) - Progress-based animations with named ranges
- [**StateEffect**](types.md#stateeffect) - CSS transition effects
- [**EffectRef**](types.md#effectref) - Effect reference by ID

### Advanced Types

- [**IInteractionController**](types.md#iinteractioncontroller) - Controller interface
- [**IInteractElement**](types.md#iinteractelement) - Custom element interface
- [**EffectProperty**](types.md#effectproperty) - Animation content types
- [**Sequence types**](types.md#sequence-types) - `SequenceOptionsConfig`, `SequenceConfig`, `SequenceConfigRef`
- [**ReducedMotionPolicy**](types.md#reducedmotionpolicy) - What effects do under reduced motion
- [**Plugin types**](types.md#plugin-types) - `InteractPlugin`, `InteractPluginOptions`, and SSR style generators

## Quick Reference

### Essential Imports

```typescript
import {
  Interact, // Main class
  add,
  remove, // Standalone functions
  generate, // CSS generation for all animations, transitions, and scroll-driven effects
  InteractConfig, // Configuration type
  IInteractElement, // Custom element interface
} from '@wix/interact';
```

### Basic Pattern

```typescript
// 1. Create configuration
const config: InteractConfig = {
  interactions: [
    {
      /* ... */
    },
  ],
  effects: {
    /* ... */
  },
};

// 2. Initialize
const interact = Interact.create(config);

// 3. HTML usage
// <interact-element data-interact-key="element">
//   <div>Content</div>
// </interact-element>
```

### Type Hierarchy

```
InteractConfig
├── interactions: Interaction[]
│   ├── key: string
│   ├── selector?: string
│   ├── listContainer?: string
│   ├── listItemSelector?: string
│   ├── trigger: TriggerType
│   ├── params?: TriggerParams
│   ├── conditions?: string[]
│   ├── reducedMotionPolicy?: ReducedMotionPolicy
│   ├── effects?: (Effect | EffectRef)[]
│   └── sequences?: (SequenceConfig | SequenceConfigRef)[]
├── effects?: Record<string, Effect>
│   ├── TimeEffect (duration-based)
│   ├── ScrubEffect (progress-based)
│   └── StateEffect (CSS transitions)
├── sequences?: Record<string, SequenceConfig>
└── conditions?: Record<string, Condition>
    ├── Media queries
    ├── Container queries
    └── Selector queries
```

## Integration with @wix/motion

The `@wix/interact` package provides a declarative layer on top of `@wix/motion`. Effect definitions can include:

- `keyframeEffect` - Raw keyframe animations
- `namedEffect` - Pre-built animation effects from @wix/motion-presets
- `customEffect` - Custom animation functions with full control

**Example Integration:**

```typescript
{
  effects: {
    'slide-in': {
      duration: 800,
      keyframeEffect: {
        name: 'slide-in',
        keyframes: [
          { opacity: 0, transform: 'translateY(50px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ]
      }
    },
    'glide-in': {
      duration: 600,
      namedEffect: { // Pre-built from @wix/motion-presets, registered with Interact.registerEffects()
        type: 'GlideIn'
      }
    }
  }
}
```

See the [Effects and Animations guide](../guides/effects-and-animations.md) for detailed information on animation integration and [Examples](../examples/README.md) for practical usage patterns.
