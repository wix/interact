# Interact Class

The `Interact` class is the main entry point for managing interactions in your application. It provides both static methods for global operations and instance methods for managing specific interaction configurations.

## Import

```typescript
// Web entry point with automatic custom-element registration
import { Interact } from '@wix/interact/web';
```

```typescript
// React entry point
import { Interact } from '@wix/interact/react';
```

```typescript
// Base entry point (no framework/native-specific features)
import { Interact } from '@wix/interact';
```

## Class Overview

```typescript
class Interact {
  // Static methods
  static create(
    config: InteractConfig,
    options?: {
      useCustomElement?: boolean;
      configIndex?: number;
      forceReducedMotion?: boolean;
      reducedMotionPolicy?: ReducedMotionPolicy;
      hasGeneratedCSS?: boolean;
    },
  ): Interact;
  static getInstance(key: string): Interact | undefined;
  static destroy(): void;
  static setup(options: {
    scrollOptionsGetter?: () => Partial<scrollConfig>;
    pointerOptionsGetter?: () => Partial<PointerConfig>;
    viewEnter?: Partial<ViewEnterParams>;
    allowA11yTriggers?: boolean;
    forceReducedMotion?: boolean;
    reducedMotionPolicy?: ReducedMotionPolicy;
  }): void;
  static registerEffects(effects: Record<string, EffectModule>): void;
  static getRegisteredEffect(name: string, warn?: boolean): EffectModule | null;
  static getController(key: string | undefined): IInteractionController | undefined;
  static use(name: string, plugin: InteractPlugin, options?: InteractPluginOptions): void;
  static ready(name: string, key?: string): void;
  static getPlugin(name: string): InteractPlugin | undefined;
  static getPluginSchema(name: string): InteractPluginSchema | undefined;
  static getPluginsNames(): Set<string>;
  static getSequence(
    cacheKey: string,
    sequenceOptions: SequenceOptions,
    animationGroupArgs: AnimationGroupArgs[],
  ): Sequence;
  static addToSequence(
    cacheKey: string,
    animationGroupArgs: AnimationGroupArgs[],
    indices: number[],
  ): boolean;
  static removeFromSequences(elements: HTMLElement[]): void;

  // Instance methods
  init(
    config: InteractConfig,
    options?: {
      useCustomElement?: boolean;
      configIndex?: number;
      forceReducedMotion?: boolean;
      reducedMotionPolicy?: ReducedMotionPolicy;
      hasGeneratedCSS?: boolean;
    },
  ): void;
  destroy(options?: { clearCache?: boolean }): void;
  has(key: string): boolean;
  get(key: string): InteractCache['interactions'][string] | undefined;
}
```

## Static Methods

### `Interact.create(config, options?)`

Creates a new `Interact` instance with the provided configuration and initializes it.

**Parameters:**

- `config: InteractConfig` - The interaction configuration object
- `options?.useCustomElement?: boolean` - Whether elements are wrapped in `<interact-element>` (defaults to whether the custom element is available)
- `options?.configIndex?: number` - The config's index when several configs are on the same page. It must match the `configIndex` passed to [`generate()`](./functions.md#generateconfig-options) for the same config. Unnamed effects and sequences get ids suffixed by it (`eff-c1-0-0`), which become their generated keyframe and state names, so the configs' names don't collide.
- `options?.forceReducedMotion?: boolean` - Forces reduced motion for this instance, overriding the one set by [`Interact.setup()`](#interactsetupoptions). It must match the `forceReducedMotion` passed to `generate()` for the same config.
- `options?.reducedMotionPolicy?: ReducedMotionPolicy` - The [`ReducedMotionPolicy`](./types.md#reducedmotionpolicy) of the instance's effects that don't set one on their interaction, sequence or effect, overriding the one set by `Interact.setup()`. It must match the `reducedMotionPolicy` passed to `generate()` for the same config.
- `options?.hasGeneratedCSS?: boolean` - Whether the page has the CSS [`generate()`](./functions.md#generateconfig-options) produced for this config. When it does, the runtime doesn't render the states of [`scrollState`](./functions.md#scroll-state-css-scrollstate) effects that the generated CSS already renders. Defaults to whether the page has a `<style data-interact-style="<configIndex>">` element (`"0"` without a `configIndex`), so mark the generated stylesheet with it or pass this option.

**Returns:** `Interact` - The initialized interact instance

**Example:**

```typescript
import { Interact, type InteractConfig } from '@wix/interact/web';

const config: InteractConfig = {
  interactions: [
    {
      trigger: 'viewEnter',
      key: 'hero',
      effects: [{ effectId: 'fade-in' }],
    },
  ],
  effects: {
    'fade-in': {
      duration: 1000,
      keyframeEffect: {
        name: 'fade-in',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
      },
    },
  },
};

const interact = Interact.create(config);

// A second config on the same page, with CSS from generate(config2, { configIndex: 1 })
const config2: InteractConfig = { interactions: [] };
const second = Interact.create(config2, { configIndex: 1 });
```

**Details:**

- Returns the fully initialized instance ready for use
- When using the web entry point, registers the custom `interact-element` if not already registered
- If you also inject [`generate()`](./functions.md#generateconfig-options) CSS for this config, pass `generate()` the same `configIndex`, `reducedMotionPolicy` and `forceReducedMotion`

### `Interact.getInstance(key)`

Retrieves the `Interact` instance that manages interactions for a specific element key.

**Parameters:**

- `key: string` - The element key to search for

**Returns:** `Interact | undefined` - The instance managing this key, or undefined if not found

**Example:**

```typescript
// Get the instance managing interactions for 'hero'
const instance = Interact.getInstance('hero');

if (instance) {
  console.log('Found instance managing hero');
  console.log('Has interactions:', instance.has('hero'));
}
```

### `Interact.destroy()`

Destroys all `Interact` instances and clears all cached controllers, cached sequences, and released `defer` names. To tear down a single instance, use the instance [`destroy()`](#destroyoptions) method instead.

**Returns:** `void`

**Example:**

```typescript
// Clean up everything
Interact.destroy();

console.log('All instances destroyed:', Interact.instances.length === 0);
console.log('Cache cleared:', Interact.controllerCache.size === 0);
```

### `Interact.setup(options)`

Call `Interact.setup()` before creating instances. Each supplied key replaces its previous value, including the whole `viewEnter` object. Omitted keys keep their current values.

**Parameters:**

- `options.scrollOptionsGetter` - Optional callback returning default partial scroll config for `viewProgress` trigger
- `options.pointerOptionsGetter` - Optional callback returning default partial pointer config for `pointerMove` trigger
- `options.viewEnter` - Optional default partial `ViewEnterParams` (e.g. `threshold`, `inset`, `useSafeViewEnter`)
- `options.allowA11yTriggers` - Defaults to `true`, so `click` also responds to keyboard activation (Enter/Space, like `activate`) and `hover` also responds to focus (like `interest`). Pass `false` to restrict them to pointer events
- `options.forceReducedMotion` - When `true`, applies the reduced-motion outcome of each effect's `reducedMotionPolicy` regardless of the OS setting (sets `Interact.forceReducedMotion`)
- `options.reducedMotionPolicy` - The default [`ReducedMotionPolicy`](./types.md#reducedmotionpolicy) of every instance's effects (`'collapse'` unless set; sets `Interact.reducedMotionPolicy`)

Both reduced-motion options can be overridden per instance with `Interact.create(config, options)`. `generate()` defaults to the values set here, so set them before generating, or pass the instance's values to `generate()`.

**Example:**

```typescript
// Configure viewEnter defaults
Interact.setup({
  viewEnter: { threshold: 0.5 },
});

// Provide scroll/pointer options via getters
Interact.setup({
  scrollOptionsGetter: () => ({
    /* scroll config */
  }),
  pointerOptionsGetter: () => ({
    /* pointer config */
  }),
});

// Keep effects as they are for users who prefer reduced motion, unless an effect sets its own policy
Interact.setup({ reducedMotionPolicy: 'ignore' });

// Opt out of the default keyboard/focus behavior of click and hover triggers
Interact.setup({
  allowA11yTriggers: false,
});
```

### `Interact.registerEffects(effects)`

Registers named-effect (or presets) modules so you can reference them via `namedEffect` (e.g. presets from `@wix/motion-presets` or your own custom-made effects).

**Parameters:**

- `effects: Record<string, EffectModule>` - An object mapping effect names (used as `namedEffect.type`) to effect modules

**Returns:** `void`

**Example:**

```typescript
import { type InteractConfig, Interact } from '@wix/interact/web';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

// Now you can use namedEffect in your configuration
const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          namedEffect: { type: 'FadeIn' }, // Works because FadeIn is registered
          duration: 1000,
        },
      ],
    },
  ],
};

Interact.create(config);
```

**Selective Registration:**

```typescript
import { Interact } from '@wix/interact/web';
import { FadeIn, SlideIn } from '@wix/motion-presets';

// Register only the effects you need (smaller bundle)
Interact.registerEffects({ FadeIn, SlideIn });
```

**Custom effect registration:**

```typescript
import { Interact } from '@wix/interact/web';

Interact.registerEffects({
  CustomFadeIn: {
    web: () => [{ name: 'CustomFadeIn', keyframes: [{ opacity: 0 }, { opacity: 1 }] }],
    getNames: () => ['CustomFadeIn'],
    style: () => [{ name: 'CustomFadeIn', keyframes: [{ opacity: 0 }, { opacity: 1 }] }],
  },
});
```

**Details:**

- Effects must be registered before calling `Interact.create()` with configurations that reference them
- Registration is global — once registered, effects are available to all Interact instances
- Named effects can declare `parts`; their part animations run on (and `generate()` writes them onto) the target's `[data-motion-part~="<part>"]` descendants

### `Interact.getRegisteredEffect(name, warn?)`

Returns the effect module registered under `name`, or `null`. This is `@wix/motion`'s `getRegisteredEffect`, re-exposed on `Interact` so you don't need a direct `@wix/motion` import.

**Parameters:**

- `name: string` - The registered effect name (the `namedEffect.type`)
- `warn?: boolean` - Whether to log a warning when the name is not registered (default `true`)

**Returns:** `EffectModule | null`

**Example:**

```typescript
import { Interact } from '@wix/interact';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });

Interact.getRegisteredEffect('FadeIn'); // the FadeIn module
Interact.getRegisteredEffect('SlideIn', false); // null, without a console warning
```

### `Interact.use(name, plugin, options?)`

Registers a plugin under a name. When an interaction or effect carries a `$<name>` field, Interact invokes the plugin with that field's value and a context. Interact is agnostic to what the plugin does — see the [Plugins guide](../guides/plugins.md).

**Parameters:**

- `name: string` - The plugin name, matched against `$<name>` config fields
- `plugin: InteractPlugin` - `(value, context) => void | (() => void)`; the returned cleanup runs on disconnect/teardown. May return a promise (of an optional cleanup) — what carries its field is held back until it settles. See [Async plugins](../guides/plugins.md#async-plugins)
- `options.defer?: string | string[]` - Name(s) to defer the plugin until. While deferred, neither the plugin nor the interaction, effect, or sequence carrying its `$<name>` field runs; each name is released with [`Interact.ready()`](#interactreadyname-key). See [Deferring plugins](../guides/plugins.md#deferring-plugins)
- `options.schema?: InteractPluginSchema` - A JSON Schema of the `$<name>` value, used by `@wix/interact-validate` to validate plugin values. Defaults to the plugin's own `schema` property. See [Plugin value schemas](../guides/plugins.md#plugin-value-schemas)

**Example:**

```typescript {partial}
import { Interact } from '@wix/interact';
import { splitTextPlugin } from '@wix/splittext/plugin';

Interact.use('splitText', splitTextPlugin);
Interact.create(config); // configs may now use a `$splitText: { ... }` field
```

**Notes:**

- Register plugins **before** `Interact.create()`.
- Registration is global. A `$<name>` field naming an unregistered plugin is ignored.

### `Interact.ready(name, key?)`

Releases a defer name used by a plugin's `defer` option, and applies everything that was deferred on it.

**Parameters:**

- `name: string` - The defer name to release
- `key?: string` - Release it only for the element with this key. Without a key, it is released for every element

**Example:**

```typescript
Interact.use('splitText', splitTextPlugin, { defer: 'hydrated' });
Interact.create(config);

// React: effects run after the hydration commit
useEffect(() => Interact.ready('hydrated'), []);
```

**Notes:**

- A plugin with several defer names stays deferred until all of them are released.
- Releasing is permanent until `Interact.destroy()`. Elements that connect after a name is released are not deferred on it.

### `Interact.getRegisteredEffect(name, warn?)`

Returns the registered effect module or `null`. Set `warn` to `false` to look up a missing name without logging a warning.

### `Interact.getPlugin(name)`

Returns the plugin registered under `name`, or `undefined`.

### `Interact.getPluginSchema(name)`

Returns the JSON Schema of the `$<name>` value registered with the plugin (`options.schema`, else the plugin's own `schema`), or `undefined`. Interact never reads it; `@wix/interact-validate` uses it to validate plugin values.

### `Interact.getPluginsNames()`

Returns the set of registered plugins names (non-prefixed).

### `Interact.getController(key)`

Retrieves a cached `InteractionController` by its key.

**Parameters:**

- `key: string | undefined` - The element key to retrieve

**Returns:** `IInteractionController | undefined` - The cached controller, or undefined if not found

**Example:**

```typescript
// Get a cached controller
const controller = Interact.getController('my-element');

if (controller) {
  console.log('Controller found in cache');
  console.log('Connected:', controller.connected);

  // You can interact with the controller directly
  controller.toggleEffect('my-effect', 'add');

  // Get active effects
  const activeEffects = controller.getActiveEffects();
  console.log('Active effects:', activeEffects);
}
```

**Details:**

- Controllers are automatically cached when `add()` is called or when custom elements connect
- Cache is cleared when `remove()` is called or when elements disconnect
- Useful for programmatic element manipulation
- Returns the controller that manages the element's interactions
- Returns `undefined` without a warning when no controller is cached for the key

### Sequence cache: `getSequence()`, `addToSequence()`, `removeFromSequences()`

Interact caches the `Sequence` instances it builds for config `sequences`, so list items added later join the existing sequence instead of starting a new one. These static methods manage that cache. Interact calls them itself; you only need them to drive a cached sequence from your own code. See the [Sequences guide](../guides/sequences.md) for the config side.

```typescript
static getSequence(
  cacheKey: string,
  sequenceOptions: SequenceOptions,
  animationGroupArgs: AnimationGroupArgs[],
): Sequence;

static addToSequence(
  cacheKey: string,
  animationGroupArgs: AnimationGroupArgs[],
  indices: number[],
): boolean;

static removeFromSequences(elements: HTMLElement[]): void;
```

- `getSequence()` - Returns the cached `Sequence` for `cacheKey`, or creates one with `@wix/motion`'s `getSequence(sequenceOptions, animationGroupArgs)` and caches it.
- `addToSequence()` - Adds animation groups to the cached sequence at the given `indices` (appending when an index is missing) and recalculates its offsets. Returns `false` when nothing is cached under `cacheKey`.
- `removeFromSequences()` - Removes the groups animating any of `elements` from every cached sequence they belong to.

`SequenceOptions`, `AnimationGroupArgs` and `Sequence` are `@wix/motion` types. These methods no longer take a trailing `context` argument (removed in 2.8.0); reduced motion is resolved from the config's [`reducedMotionPolicy`](./types.md#reducedmotionpolicy) instead.

## Instance Methods

### `init(config, options?)`

Initializes the instance with a configuration object. `Interact.create()` calls it for you.

**Parameters:**

- `config: InteractConfig` - The interaction configuration
- `options?` - The same options as [`Interact.create()`](#interactcreateconfig-options)

**Returns:** `void`

**Example:**

```typescript
const instance = new Interact();

const config = {
  interactions: [
    {
      trigger: 'click',
      key: 'button',
      effects: [{ effectId: 'bounce' }],
    },
  ],
  effects: {
    bounce: {
      duration: 500,
      namedEffect: { type: 'Bounce' }, // registered with Interact.registerEffects()
    },
  },
};

instance.init(config);
```

**Details:**

- Can be called multiple times to update configuration

### `destroy(options?)`

Destroys this instance and cleans up all its resources. Unlike the static [`Interact.destroy()`](#interactdestroy), it leaves other instances alone.

**Parameters:**

- `options.clearCache?: boolean` - Also remove this instance's controllers from `Interact.controllerCache` (default `false`). Keep the default when the same elements will be picked up by a new instance, as with React StrictMode remounts.

**Returns:** `void`

**Example:**

```typescript
const instance = Interact.create(config);

// Later, clean up this specific instance
instance.destroy();

// Or also drop its cached controllers
instance.destroy({ clearCache: true });
```

**Details:**

- Disconnects all controllers managed by this instance, which cancels animations started by their event triggers
- Removes all media query listeners
- Clears all interaction state
- Removes this instance from `Interact.instances`

### `has(key)`

Checks if the instance has interactions configured for a specific element key.

**Parameters:**

- `key: string` - The element key to check

**Returns:** `boolean` - True if interactions exist for this key

**Example:**

```typescript
const instance = Interact.create(config);

// Check if an element has interactions
if (instance.has('hero')) {
  console.log('hero has interactions configured');
} else {
  console.log('hero has no interactions');
}

// Useful for conditional logic
if (instance.has('optional-animation')) {
  // Only add element if it has interactions
  document.body.appendChild(createOptionalElement());
}
```

### `get(key)`

Gets the cached interaction data for a specific element key.

**Parameters:**

- `key: string` - The element key to retrieve

**Returns:** `CachedInteractionData | undefined` - The cached data or undefined

**Example:**

```typescript
const instance = Interact.create(config);

const data = instance.get('hero');
if (data) {
  console.log('Triggers:', data.triggers);
  console.log('Effects:', data.effects);
  console.log('Selectors:', data.selectors);
}
```

## Error Handling

The `Interact` class includes built-in error handling and validation:

```typescript
// Configuration validation
const config = {
  interactions: [
    {
      // Missing key will log an error
      trigger: 'click',
      effects: [{ effectId: 'missing-effect' }],
    },
  ],
};

const instance = Interact.create(config);
// Console: "Interaction 1 is missing a key for source element."
```

## See Also

- [Standalone Functions](functions.md) - `add()` and `remove()` functions
- [InteractionController](interaction-controller.md) - Controller class API
- [Type Definitions](types.md) - `InteractConfig` and related types
- [Custom Element](interact-element.md) - `interact-element` API
- [React Integration](../integration/react.md) - React components and hooks
- [Configuration Guide](../guides/configuration-structure.md) - Building interaction configurations
