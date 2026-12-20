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
  static getPluginsNames(): Set<string>;

  // Instance methods
  init(
    config: InteractConfig,
    options?: { useCustomElement?: boolean; configIndex?: number },
  ): void;
  destroy(options?: { clearCache?: boolean }): void;
  has(key: string): boolean;
  get(key: string): InteractCache['interactions'][string] | undefined;
}
```

## Static Methods

### `Interact.create(config)`

Creates a new `Interact` instance with the provided configuration and initializes it.

**Parameters:**

- `config: InteractConfig` - The interaction configuration object
- `options?.useCustomElement?: boolean` - Whether elements are wrapped in `<interact-element>` (defaults to whether the custom element is available)
- `options?.configIndex?: number` - The config's index when several configs are on the same page. It must match the `configIndex` passed to [`generate()`](./functions.md#generateconfig-options) for the same config. Unnamed effects and sequences get ids suffixed by it (`eff-c1-0-0`), which become their generated keyframe and state names, so the configs' names don't collide.
- `options?.forceReducedMotion?: boolean` - Forces reduced motion for this instance, overriding the one set by [`Interact.setup()`](#interactsetupoptions). It must match the `forceReducedMotion` passed to `generate()` for the same config.
- `options?.reducedMotionPolicy?: ReducedMotionPolicy` - The [`ReducedMotionPolicy`](./types.md#reducedmotionpolicy) of the instance's effects that don't set one on their interaction, sequence or effect, overriding the one set by `Interact.setup()`. It must match the `reducedMotionPolicy` passed to `generate()` for the same config.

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
```

**Details:**

- Returns the fully initialized instance ready for use
- When using the web entry point, registers the custom `interact-element` if not already registered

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

Destroys all `Interact` instances and clears all cached controllers.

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
- `options.allowA11yTriggers` - When `true`, `click` and `hover` triggers also respond to keyboard (Enter/Space) and focus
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

// Enable accessibility for all click and hover triggers
Interact.setup({
  allowA11yTriggers: true,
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

### `Interact.use(name, plugin, options?)`

Registers a plugin under a name. When an interaction or effect carries a `$<name>` field, Interact invokes the plugin with that field's value and a context. Interact is agnostic to what the plugin does — see the [Plugins guide](../guides/plugins.md).

**Parameters:**

- `name: string` - The plugin name, matched against `$<name>` config fields
- `plugin: InteractPlugin` - `(value, context) => void | (() => void)`; the returned cleanup runs on disconnect/teardown. May return a promise (of an optional cleanup) — what carries its field is held back until it settles. See [Async plugins](../guides/plugins.md#async-plugins)
- `options.defer?: string | string[]` - Name(s) to defer the plugin until. While deferred, neither the plugin nor the interaction, effect, or sequence carrying its `$<name>` field runs; each name is released with [`Interact.ready()`](#interactreadyname-key). See [Deferring plugins](../guides/plugins.md#deferring-plugins)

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

## Instance Methods

### `init(config)`

Initializes the instance with a configuration object.

**Parameters:**

- `config: InteractConfig` - The interaction configuration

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
      namedEffect: 'bounce',
    },
  },
};

instance.init(config);
```

**Details:**

- Can be called multiple times to update configuration

### `destroy()`

Disconnects this instance’s controllers and removes the instance from `Interact.instances`. By default the controllers stay in the shared cache. Pass `instance.destroy({ clearCache: true })` to remove them from the cache as well.

**Returns:** `void`

**Example:**

```typescript
const instance = Interact.create(config);

// Later, clean up this specific instance
instance.destroy();
```

**Details:**

- Disconnects all controllers managed by this instance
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
