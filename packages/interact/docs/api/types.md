# Type Definitions

Complete TypeScript interface and type definitions for `@wix/interact`. These types ensure type safety when configuring interactions and working with the API.

## Import

```typescript
// From web entry point
import type {
  InteractConfig,
  Interaction,
  Effect,
  TriggerType,
  IInteractionController,
  IInteractElement,
  InteractOptions,
  // ... other types
} from '@wix/interact/web';
```

```typescript
// From React entry point
import type {
  InteractConfig,
  Interaction,
  Effect,
  TriggerType,
  IInteractionController,
  InteractRef,
  InteractOptions,
  // ... other types
} from '@wix/interact/react';
```

```typescript
// From base entry point (no framework-specific types)
import type {
  InteractConfig,
  Interaction,
  Effect,
  TriggerType,
  // ... other types
} from '@wix/interact';
```

## Configuration Types

### `InteractConfig`

The main configuration object for defining interactions, effects, sequences, and conditions.

```typescript
type InteractConfig = {
  effects?: Record<string, Effect>;
  sequences?: Record<string, SequenceConfig>;
  conditions?: Record<string, Condition>;
  interactions: Interaction[];
};
```

**Properties:**

- `interactions` - Array of interaction definitions (required)
- `effects` - Map of reusable effect definitions by ID (optional)
- `sequences` - Map of reusable [sequence definitions](#sequenceconfig) by ID (optional)
- `conditions` - Map of conditional logic definitions by ID (optional)

The config root has no `reducedMotionPolicy`. Set it on interactions, sequences, or effects, or per instance (see [`ReducedMotionPolicy`](#reducedmotionpolicy)).

**Example:**

```typescript
const config: InteractConfig = {
  interactions: [
    {
      trigger: 'viewEnter',
      key: 'hero',
      effects: [{ effectId: 'fade-in' }],
    },
    {
      trigger: 'hover',
      key: 'button',
      conditions: ['desktop-only'],
      effects: [{ effectId: 'lift' }],
    },
  ],
  effects: {
    'fade-in': {
      duration: 1000,
      keyframeEffect: {
        name: 'fade-in',
        keyframes: [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
    },
    lift: {
      duration: 200,
      keyframeEffect: {
        name: 'lift',
        keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }],
      },
    },
  },
  conditions: {
    'desktop-only': {
      type: 'media',
      predicate: '(min-width: 1024px)',
    },
  },
};
```

### `Interaction`

Defines a single interaction binding a trigger to effects and/or sequences.

```typescript
type InteractionTrigger = {
  key: string;
  listContainer?: string;
  listItemSelector?: string;
  trigger: TriggerType;
  params?: TriggerParams;
  conditions?: string[];
  selector?: string;
  reducedMotionPolicy?: ReducedMotionPolicy;
} & PluginFields; // `$<name>` plugin fields, e.g. `$splitText`

type Interaction = InteractionTrigger & {
  effects?: ((Effect | EffectRef) & { interactionId?: string })[];
  sequences?: (SequenceConfig | SequenceConfigRef)[];
};
```

**Properties:**

- `key` - Unique identifier for the element that triggers the interaction
- `trigger` - Type of trigger event
- `selector` - Optional CSS selector to target elements. When `listContainer` is also specified, uses `querySelectorAll` within the container to find matching elements as list items. Without `listContainer`, uses `querySelectorAll` within the root element. For dynamically added list items, uses `querySelector` within each item. An explicit `selector` that matches nothing does not fall back to the root element.
- `listContainer` - Optional selector for list container when targeting list items
- `listItemSelector` - Optional selector that filters which children of `listContainer` are list items
- `params` - Optional parameters for the trigger
- `conditions` - Optional array of condition IDs to evaluate. Media conditions gate the whole interaction at runtime and, in [`generate()`](functions.md#generateconfig-options) output, are also merged onto the interaction's effects and sequences. Selector conditions are not merged onto its effects
- `reducedMotionPolicy` - Optional default [`ReducedMotionPolicy`](#reducedmotionpolicy) for the interaction's effects and sequences
- `$<name>` - Optional `$`-prefixed plugin fields (see [Plugin Types](#plugin-types)). Also available on effects, including sequence effects.
- `effects` - Array of effects to apply when triggered
- `sequences` - Array of [sequences](#sequenceconfig) (inline or by reference) to play when triggered

An interaction can have `effects` only, `sequences` only, or both.

**Example:**

```typescript
const interaction: Interaction = {
  trigger: 'viewEnter',
  key: 'hero',
  params: {
    threshold: 0.2,
    inset: '50px',
  },
  conditions: ['tablet-up'],
  effects: [
    { effectId: 'entrance-animation' },
    {
      key: 'hero-text',
      effectId: 'text-reveal',
      conditions: ['desktop-only'],
    },
  ],
};
```

## Controller and Element Types

### `IInteractionController`

Interface for the controller that manages interactions on an element. This is the core unit of interaction management.

```typescript
interface IInteractionController {
  element: HTMLElement;
  key: string | undefined;
  connected: boolean;
  sheet: CSSStyleSheet | null;
  useFirstChild: boolean;

  connect(key?: string): void;
  disconnect(options?: { removeFromCache?: boolean }): void;
  update(): void;
  resume(): void;
  toggleEffect(
    effectId: string,
    stateAction: StateAction,
    item?: HTMLElement | null,
    isLegacy?: boolean,
  ): void;
  getActiveEffects(): string[];
  renderStyle(cssRules: string[]): void;
  watchChildList(listContainer: string): void;
}
```

**Properties:**

- `element` - The DOM element this controller manages
- `key` - The unique identifier for this element's interactions
- `connected` - Whether the controller is currently connected
- `sheet` - The adopted stylesheet for dynamic CSS rules
- `useFirstChild` - When true, interaction target is the first child (e.g. custom elements)

**Methods:**

- `connect(key?)` - Connects the controller to the interaction system
- `disconnect(options?)` - Disconnects and cleans up; `removeFromCache: true` removes from `Interact.controllerCache`
- `update()` - Disconnects and reconnects (refreshes interactions)
- `resume()` - Re-runs the add pass for what deferred or async plugins no longer hold back (called by `Interact.ready()`)
- `toggleEffect()` - Toggles a CSS state effect on the element
- `getActiveEffects()` - Returns array of currently active effect IDs
- `renderStyle()` - Renders CSS rules to the controller's stylesheet
- `watchChildList()` - Sets up mutation observer for list item tracking

**Example:**

```typescript
import { Interact, IInteractionController } from '@wix/interact/web';

const controller: IInteractionController | undefined = Interact.getController('my-element');

if (controller) {
  console.log('Element:', controller.element);
  console.log('Connected:', controller.connected);
  console.log('Active effects:', controller.getActiveEffects());

  // Toggle an effect
  controller.toggleEffect('expanded', 'toggle');
}
```

### `IInteractElement`

Interface for the custom `interact-element`. The element internally uses an `IInteractionController` to manage its interactions.

```typescript
interface IInteractElement extends HTMLElement {
  _internals: (ElementInternals & { states: Set<string> }) | null;
  controller: IInteractionController;

  connectedCallback(): void;
  disconnectedCallback(): void;
  connect(key?: string): void;
  disconnect(options?: { removeFromCache?: boolean }): void;
  toggleEffect(effectId: string, stateAction: StateAction, item?: HTMLElement | null): void;
  getActiveEffects(): string[];
}
```

**Properties:**

- `_internals` - Element internals for CSS custom state management
- `controller` - The internal `InteractionController` managing this element

**Methods:**

- `connect(key?)` - Manually connect interactions
- `disconnect()` - Disconnect and clean up
- `toggleEffect()` - Programmatically control effect states
- `getActiveEffects()` - Get array of active effect IDs

**Example:**

```typescript
import { IInteractElement } from '@wix/interact/web';

const element = document.querySelector('interact-element') as IInteractElement;

if (element) {
  // Access the internal controller
  console.log('Controller connected:', element.controller.connected);

  // Toggle effects
  element.toggleEffect('hover', 'add');

  // Get active effects
  const effects = element.getActiveEffects();
  console.log('Active effects:', effects);
}
```

### `InteractOptions`

Options passed to interaction handlers.

```typescript
type InteractOptions = {
  targetController?: IInteractionController;
  selectorCondition?: string;
  allowA11yTriggers?: boolean;
};
```

**Properties:**

- `targetController` - The controller managing the target element
- `selectorCondition` - Optional CSS selector condition for element matching
- `allowA11yTriggers` - Whether to enable accessibility triggers (keyboard events) for `click` and `hover` triggers. When `true`, `click` responds to Enter/Space keys and `hover` responds to focus events. Defaults to `true`.

**Example:**

```typescript
// Used internally by handlers
const options: InteractOptions = {
  targetController: Interact.getController('my-element'),
};
```

## React Types

### `InteractRef`

Type for React ref callbacks created by `createInteractRef`. This ref handles both React 18 and React 19 cleanup patterns.

```typescript
type InteractRef = (node: Element | null) => () => void;
```

**Usage:**

```tsx
import { useRef } from 'react';
import { createInteractRef, InteractRef } from '@wix/interact/react';

function MyComponent() {
  const interactRef = useRef<InteractRef>(createInteractRef('my-element'));

  return (
    <div ref={interactRef.current} data-interact-key="my-element">
      Content
    </div>
  );
}
```

**Behavior:**

- When `node` is provided (mount): Calls `add(node, key)` to set up interactions
- When `node` is `null` (React 18 unmount): Calls `remove(key)` to clean up
- Returns cleanup function (React 19+): Also calls `remove(key)`

## Trigger Types

### `TriggerType`

Union type of the nine trigger types.

```typescript
type TriggerType =
  | 'hover'
  | 'click'
  | 'interest'
  | 'activate'
  | 'viewEnter'
  | 'animationEnd'
  | 'viewProgress'
  | 'pointerMove'
  | 'scrollState';
```

> **Note:** `@wix/interact-validate` doesn't support `'scrollState'` yet and rejects configs that use it.

### Trigger Parameters

#### `ViewEnterParams`

Parameters for viewport entry triggers (`viewEnter`). Controls IntersectionObserver configuration only. Playback behavior (`'once'`, `'repeat'`, `'alternate'`, `'state'`) is configured via `triggerType` on the effect (see [TimeEffect](#timeeffect)) or on the sequence config (see [SequenceOptionsConfig](#sequenceoptionsconfig)).

```typescript
type ViewEnterParams = {
  threshold?: number;
  inset?: string;
  useSafeViewEnter?: boolean;
};
```

**Properties:**

- `threshold` - Percentage of element that must be visible (0-1)
- `inset` - CSS-style inset to shrink the root intersection area
- `useSafeViewEnter` - When true, handles elements taller than viewport

**Examples:**

```typescript
// Trigger when 50% visible
const params: ViewEnterParams = {
  threshold: 0.5,
};

// Trigger with margin
const paramsWithMargin: ViewEnterParams = {
  threshold: 0.1,
  inset: '100px',
};
```

#### `PointerMoveParams`

Parameters for pointer/mouse movement triggers.

```typescript
type Axis = 'x' | 'y';
type PointerMoveAxis = Axis;

type PointerMoveParams = {
  hitArea?: 'root' | 'self';
  axis?: PointerMoveAxis;
};
```

**Properties:**

- `hitArea` - `'root'` (default, tracks the pointer across the viewport) or `'self'` (tracks the pointer within the source element only)
- `axis` - `'x'` or `'y'` (default `'y'`) for scrub direction

**Example:**

```typescript
// Track the pointer only while it is over the source element
const pointerParams: PointerMoveParams = {
  hitArea: 'self',
  axis: 'y',
};
```

#### `AnimationEndParams`

Parameters for animation completion triggers.

```typescript
type AnimationEndParams = {
  effectId: string;
};
```

**Properties:**

- `effectId` - ID of the effect whose completion triggers this interaction

**Example:**

```typescript
const chainedAnimation: AnimationEndParams = {
  effectId: 'entrance-animation', // Trigger when entrance completes
};
```

#### `ScrollStateParams`

Parameters for scroll-state triggers (`scrollState`), which enter once a scroller's scroll position passes `offset` and leave when it scrolls back. Playback is configured on the effect: `triggerType` on a [TimeEffect](#timeeffect) (default `'alternate'`) or `stateAction` on a [StateEffect](#stateeffect) (default `'toggle'`).

```typescript
type ScrollDirection = 'end' | 'start';
type ScrollStateAxis = Axis;
type ScrollStateScrollerContainer =
  | { scrollerSelector: string; containerName?: string }
  | { scrollerSelector?: string; containerName: string };
type ScrollStateScroller = 'root' | 'self' | 'nearest' | ScrollStateScrollerContainer;

type ScrollStateParams = {
  offset?: number | LengthPercentage;
  direction?: ScrollDirection;
  axis?: ScrollStateAxis;
  scroller?: ScrollStateScroller;
};
```

**Properties:**

- `offset` - Scroll offset past which the trigger is active (default `0`). A number is pixels; a percentage is of the scroll range. Must be non-negative.
- `direction` - When set, the trigger is also active only while the last scroll direction matches (`'end'` = down/right, `'start'` = up/left). It stays inactive on load until the user scrolls.
- `axis` - `'y'` (default) or `'x'`
- `scroller` - `'root'` (default, the page), `'self'` (the source element), `'nearest'` (the source's nearest scroll container, including `overflow: hidden` ancestors), or a scroller element described by an object with at least one of:
  - `scrollerSelector` - A CSS selector matching the scroller, which should be a single element. `generate()` sets the threshold animations and timeline triggers on it, and state effects apply in CSS only to targets inside it.
  - `containerName` - The `container-name` the page already sets on the scroller. Targets query it, and `generate()` sets neither the scroller's `container-name` nor its `container-type`, so with `direction` or without a `scrollerSelector` the page must also set `container-type: scroll-state` on it. Without a `scrollerSelector`, time effects find the scroller as the source's nearest scroll container, so the named container must be it. Without `containerName`, `generate()` names the container itself.

[`generate()`](./functions.md#scroll-state-css-scrollstate) renders the root scroller and scrollers given by `scrollerSelector` in static CSS. A scroller given only by `containerName` is rendered for time effects, and for state effects at `offset: 0`. `'self'` / `'nearest'` and time effects with `direction` are always played at runtime.

**Example:**

```typescript
// Active past 80px while scrolling down - e.g. hide a header
const hideOnScrollDown: ScrollStateParams = {
  offset: 80,
  direction: 'end',
};
```

## Effect Types

### `Effect`

Union type of all effect types. The targeting and gating fields shared by every effect live in `EffectBase`.

```typescript
type EffectBase = {
  key?: string;
  listContainer?: string;
  listItemSelector?: string;
  conditions?: string[];
  selector?: string;
  effectId?: string;
  reducedMotionPolicy?: ReducedMotionPolicy;
} & PluginFields;

type Effect = EffectBase & (TimeEffect | ScrubEffect | StateEffect);
```

**`EffectBase` properties:**

- `key` - Key of the target element (optional, defaults to the source key from the `Interaction`)
- `selector` - CSS selector for targeting elements inside the keyed element (uses `querySelectorAll`) or inside each list item if combined with `listContainer` (optional, defaults to the keyed element, or its first child for `<interact-element>`)
- `listContainer` - CSS selector for list container when targeting list items (optional)
- `listItemSelector` - CSS selector that filters which children of `listContainer` are list items (optional)
- `conditions` - Condition IDs that gate this effect (optional)
- `effectId` - ID of the effect, or of the `effects` registry entry it extends (optional; unnamed inline effects get a generated ID)
- `reducedMotionPolicy` - What this effect does under reduced motion; see [`ReducedMotionPolicy`](#reducedmotionpolicy) (optional)
- `$<name>` - `$`-prefixed plugin fields (see [Plugin Types](#plugin-types))

### `TimeEffect`

Duration-based animations with easing and timing control.

```typescript
type TimeEffect = {
  duration: number;
  easing?: string;
  iterations?: number;
  alternate?: boolean;
  fill?: Fill;
  reversed?: boolean;
  delay?: number;
  triggerType?: TimeAnimationTriggerType;
  composite?: CompositeOperation;
} & EffectProperty;

type Fill = 'none' | 'forwards' | 'backwards' | 'both';
```

**Properties:**

- `duration` - Animation duration in milliseconds (required)
- `easing` - Easing function name or custom cubic-bezier
- `iterations` - Number of times to repeat (default: 1)
- `alternate` - Whether to alternate direction on iterations
- `fill` - How to apply styles before/after animation
- `reversed` - Whether to play animation in reverse
- `delay` - Delay before animation starts in milliseconds
- `composite` - How the animation combines with other animations on the same property (`'replace'`, `'add'` or `'accumulate'`)
- `triggerType` - Controls play behavior for event triggers (`hover`, `click`, `activate`, `interest`, `viewEnter`):
  - `'alternate'` (default for hover/click) - Hover & viewEnter: play on enter, reverse on leave. Click: alternate play/reverse on successive clicks.
  - `'repeat'` - Restart from progress 0 on each event; on hover leave the animation is canceled; on viewEnter full exit, pause and reset.
  - `'once'` (default for viewEnter) - Play once and remove the listener (hover & viewEnter attach only the enter listener; no leave).
  - `'state'` - Hover & viewEnter: play on enter if idle/paused, pause on leave if running. Click: toggle play/pause on successive clicks until finished.

**Examples:**

```typescript
// Basic fade animation
const fadeEffect: TimeEffect = {
  duration: 800,
  easing: 'ease-out',
  keyframeEffect: {
    name: 'fade',
    keyframes: [{ opacity: 0 }, { opacity: 1 }],
  },
};

// Complex bounce with iterations
const bounceEffect: TimeEffect = {
  duration: 600,
  iterations: 3,
  alternate: true,
  easing: 'ease-in-out',
  fill: 'forwards',
  keyframeEffect: {
    name: 'bounce',
    keyframes: [
      { transform: 'translateY(0)' },
      { transform: 'translateY(-20px)' },
      { transform: 'translateY(0)' },
    ],
  },
};

// Delayed entrance
const delayedEffect: TimeEffect = {
  duration: 1000,
  delay: 500,
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  namedEffect: {
    type: 'SlideIn',
    from: 'left',
  },
};
```

### `ScrubEffect`

Scroll-driven animations tied to scroll progress.

```typescript
type ScrubEffect = {
  easing?: string;
  iterations?: number;
  alternate?: boolean;
  fill?: Fill;
  reversed?: boolean;
  composite?: CompositeOperation;
  rangeStart?: RangeOffset;
  rangeEnd?: RangeOffset;
  centeredToTarget?: boolean;
  transitionDuration?: number;
  transitionEasing?: ScrubTransitionEasing;
} & EffectProperty;
```

**Scroll-specific Properties:**

- `rangeStart` - Scroll position where animation starts (`viewProgress`)
- `rangeEnd` - Scroll position where animation ends (`viewProgress`)
- `centeredToTarget` - Whether to center the pointer progress on the target element (`pointerMove`)
- `transitionDuration` - Duration (ms) that smooths progress changes (`pointerMove` with `keyframeEffect` or `customEffect`; `namedEffect` presets apply their own transition)
- `transitionEasing` - Easing of that smoothing (same scope as `transitionDuration`)

**Examples:**

```typescript
// Parallax background
const parallaxEffect: ScrubEffect = {
  easing: 'linear',
  rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
  rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
  keyframeEffect: {
    name: 'parallax',
    keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(-50px)' }],
  },
};

// Progress-based fade
const progressFade: ScrubEffect = {
  centeredToTarget: true,
  transitionDuration: 300,
  keyframeEffect: {
    name: 'progress-fade',
    keyframes: [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }],
  },
};
```

### `StateEffect`

CSS transition-based effects for style property changes.

```typescript
type StateEffect = {
  key?: string;
  effectId?: string;
  stateAction?: StateAction;
  transition?: TransitionOptions & {
    styleProperties: StyleProperty[];
  };
  transitionProperties?: TransitionProperty[];
};

type StateAction = 'add' | 'remove' | 'toggle' | 'clear';

type TransitionOptions = {
  duration?: number;
  delay?: number;
  easing?: string;
};

type StyleProperty = {
  name: string;
  value: string;
};

type TransitionProperty = StyleProperty & TransitionOptions;
```

**Properties:**

- `name` - CSS property name, in kebab-case (`'background-color'`) or camelCase (`'backgroundColor'`). Both are accepted and normalized to kebab-case in the generated CSS; custom properties (`--*`) are used verbatim and are case-sensitive.
- `stateAction` - How to modify the element's CSS state on event triggers (`hover`, `click`, `activate`, `interest`):
  - `'toggle'` (default) - Hover: adds on enter, removes on leave. Click: toggles on each click.
  - `'add'` - Add the effect state; hover leave will NOT auto-remove.
  - `'remove'` - Remove the effect state.
  - `'clear'` - Clear all effect states for the element (or list item when list context is used).

**Examples:**

```typescript
// Simple color transition
const colorTransition: StateEffect = {
  transition: {
    duration: 300,
    easing: 'ease-out',
    styleProperties: [
      { name: 'background-color', value: '#3b82f6' },
      { name: 'color', value: 'white' },
    ],
  },
};

// Individual property transitions
const complexTransition: StateEffect = {
  transitionProperties: [
    {
      name: 'transform',
      value: 'scale(1.05)',
      duration: 200,
      easing: 'ease-out',
    },
    {
      name: 'box-shadow',
      value: '0 10px 20px rgba(0,0,0,0.1)',
      duration: 300,
      delay: 50,
    },
  ],
};
```

### `EffectRef`

Reference to a reusable effect definition.

```typescript
type EffectRef = EffectBase & { effectId: string };
```

**Properties:**

- All [`EffectBase`](#effect) properties (`key`, `selector`, `listContainer`, `listItemSelector`, `conditions`, `reducedMotionPolicy`, `$<name>` plugin fields) - Override or add to the referenced effect for this usage
- `effectId` - ID of the effect in the `effects` configuration object (required)

**Example:**

```typescript
// Reference a reusable effect
const effectRef: EffectRef = {
  effectId: 'slide-up',
  key: 'custom-target',
  conditions: ['desktop-only'],
};

// Used in interaction
const interaction: Interaction = {
  trigger: 'viewEnter',
  key: 'trigger',
  effects: [
    effectRef, // Reference existing effect
    {
      // Inline effect
      duration: 500,
      keyframeEffect: {
        name: 'fade',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
      },
    },
  ],
};
```

## Effect Properties

### `EffectProperty`

Union type for defining animation content.

```typescript
type EffectProperty =
  | { keyframeEffect: MotionKeyframeEffect }
  | { namedEffect: NamedEffect }
  | { customEffect: CustomEffect };
```

**Types:**

- `keyframeEffect` - Raw keyframe animation definition
- `namedEffect` - Pre-built animations from `@wix/motion-presets`
- `customEffect` - Either a function `(element: Element, progress: number) => void` for custom scrub/behavior, or **value stops** (`CustomEffectValues`) that send interpolated numbers to a canvas scene named by the effect's `sceneId` (see below)

**Value stops:**

```typescript
type CustomEffectStops = Record<string, number[]>;

type CustomEffectValues = CustomEffectStops | { x?: CustomEffectStops; y?: CustomEffectStops };
```

Each list of numbers is spread evenly over the effect's progress and interpolated linearly
(`[0, 1, 0]` rises then falls; `[42]` is a constant). On each update Interact dispatches an
`interact:scene` event (exported as `SCENE_EVENT`) from the effect's target, with
`detail: SceneEventDetail`:

```typescript
type SceneEventDetail = { sceneId?: string; values: Record<string, number> };
```

The event bubbles and is `composed`. `@wix/interact-canvas` listens for it and renders the matching
scene. The `{ x, y }` form is for `pointerMove`: each group follows its own pointer axis. Flat values
on `pointerMove` follow `params.axis` (default `'y'`).

Every effect accepts a `sceneId?: string` field, which is only meaningful with value stops.

**Examples:**

```typescript
// Keyframe effect
const keyframeEffect = {
  name: 'bounce-in',
  keyframes: [
    { transform: 'translateX(-100%)', opacity: 0 },
    { transform: 'translateX(0)' },
    { transform: 'translateX(10px)' },
    { transform: 'translateX(0)', opacity: 1 },
  ],
};

// Named effect
const namedEffect = {
  namedEffect: { type: 'SlideIn' },
};

// Custom effect (signature: element, progress)
const customEffect = {
  customEffect: (element: Element, progress: number) => {
    (element as HTMLElement).style.opacity = String(progress);
  },
};

// Value stops for a canvas scene
const sceneValues = {
  sceneId: 'hero',
  fill: 'both',
  customEffect: { glow: [0, 1], hue: [120, 0] },
};
```

## Sequence Types

### `SequenceOptionsConfig`

Shared options for sequence timing, identity, and conditional gating.

```typescript
type SequenceOptionsConfig = {
  delay?: number;
  offset?: number;
  offsetEasing?: string | ((p: number) => number);
  sequenceId?: string;
  conditions?: string[];
  triggerType?: TimeAnimationTriggerType;
  reducedMotionPolicy?: ReducedMotionPolicy;
};
```

**Properties:**

- `delay` - Base delay (ms) applied to all effects in the sequence. Default: `0`.
- `offset` - Stagger interval (ms) between consecutive effects. Default: `0`.
- `offsetEasing` - Easing function or named string for offset distribution (`'linear'`, `'quadIn'`, `'sineOut'`, etc.). Default: `linear`. Only string easings can be compiled into generated CSS — a function excludes the sequence from `generate()`'s output. See [Stagger in Generated CSS](../guides/sequences.md#stagger-in-generated-css).
- `sequenceId` - Optional ID for referencing a reusable sequence from `InteractConfig.sequences`. Also names the `--motion-<sequenceId>-index` custom properties that carry the stagger in generated CSS. Defaults to `seq-<interactionIndex>-<sequenceIndex>`, derived from the config position so CSS generation and the runtime agree.
- `conditions` - Optional array of condition IDs. When set, the sequence is only active when all conditions match.
- `triggerType` - Controls play behavior for event trigger sequences (`hover`, `click`, `activate`, `interest`, `viewEnter`). Same values as `TimeEffect.triggerType`: `'once'` (default for viewEnter), `'alternate'` (default for hover/click), `'repeat'`, `'state'`.
- `reducedMotionPolicy` - Default [`ReducedMotionPolicy`](#reducedmotionpolicy) for the sequence's effects. It also decides whether the stagger collapses under reduced motion. Plugin (`$<name>`) fields go on the sequence's effects, not on the sequence itself.

### `SequenceConfig`

Inline sequence definition with an effects array.

```typescript
type SequenceConfig = SequenceOptionsConfig & {
  effects: (Effect | EffectRef)[];
};
```

**Properties:**

- All properties from `SequenceOptionsConfig`
- `effects` - Array of effects that participate in the sequence. Each effect becomes an `AnimationGroup` in the underlying `Sequence` instance.

**Example:**

```typescript
const inlineSequence: SequenceConfig = {
  offset: 150,
  offsetEasing: 'quadIn',
  effects: [
    { effectId: 'card-entrance' },
    {
      duration: 500,
      keyframeEffect: {
        name: 'fade-in',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
      },
    },
  ],
};
```

### `SequenceConfigRef`

Reference to a reusable sequence by ID, with optional timing overrides.

```typescript
type SequenceConfigRef = {
  sequenceId: string;
  delay?: number;
  offset?: number;
  offsetEasing?: string | ((p: number) => number);
  conditions?: string[];
  reducedMotionPolicy?: ReducedMotionPolicy;
};
```

**Properties:**

- `sequenceId` - ID of the sequence in `InteractConfig.sequences` (required)
- `delay`, `offset`, `offsetEasing`, `conditions`, `reducedMotionPolicy` - Override values that merge on top of the referenced sequence

**Example:**

```typescript
// Reference a reusable sequence with override
const sequenceRef: SequenceConfigRef = {
  sequenceId: 'card-stagger',
  offset: 200, // Override the default offset
};
```

Reusable sequences live in [`InteractConfig.sequences`](#interactconfig), and interactions play them through their [`sequences`](#interaction) array.

## Reduced Motion Types

### `ReducedMotionPolicy`

What an effect does when the user prefers reduced motion: `(prefers-reduced-motion: reduce)` matches, or reduced motion is forced (`forceReducedMotion` of `Interact.setup()` or `Interact.create()`).

```typescript
type ReducedMotionPolicy = 'ignore' | 'cancel' | 'collapse' | (string & {}); // string = effectId
```

This alias isn't exported from `@wix/interact`; refer to it as `NonNullable<Interaction['reducedMotionPolicy']>` when you need the type.

Accepted on `Interaction`, `SequenceConfig` / `SequenceConfigRef` and effects, and per instance as an option of `Interact.create()` / `Interact.setup()` (it isn't a config field). The most specific level wins: inline effect → its `effects` registry entry → sequence → interaction → instance → `'collapse'`.

- `'collapse'` (default) - Plays with duration 0, keeping everything else (delay, iterations, fill, keyframes), so it jumps to its end state. Transitions become 0ms and keep their delay. Effects with no end state (infinite iterations, `viewProgress` / `pointerMove`) are cancelled instead.
- `'ignore'` - Plays as usual.
- `'cancel'` - Dropped, exactly like a `(prefers-reduced-motion: no-preference)` media condition.
- effectId - Replaced by the animation of `effects[effectId]` (effect type, keyframes and timing), keeping the original's target, conditions, `effectId` and `triggerType`. It must be of the same kind (time, scrub or state) and exist, otherwise the effect collapses.

A sequence's stagger (`offset`) collapses to 0 under reduced motion, unless the sequence's own policy resolves to `'ignore'`. Its `delay` and its effects' delays are kept.

`generate()` emits both outcomes under exclusive `prefers-reduced-motion` media queries, so the CSS and the runtime agree. `generate()` takes the instance's `reducedMotionPolicy` and `forceReducedMotion` as options, defaulting to the ones set by `Interact.setup()`.

For the guide-level walkthrough see [Reduced Motion Policy](../guides/conditions-and-media-queries.md#reduced-motion-policy). The original design rationale is in the repository's [reduced-motion design note](https://github.com/wix/interact/blob/master/docs/reduced-motion-design.md).

## Condition Types

### `Condition`

Defines conditional logic for interactions.

```typescript
type Condition = {
  type: 'media' | 'container' | 'selector';
  predicate: string;
};
```

**Properties:**

- `type` - `'media'` (media query), `'container'` (container query), or `'selector'`
- `predicate` - The query string or selector to evaluate

**Examples:**

```typescript
// Media query conditions
const mobileOnly: Condition = {
  type: 'media',
  predicate: '(max-width: 767px)',
};

const darkMode: Condition = {
  type: 'media',
  predicate: '(prefers-color-scheme: dark)',
};

const reducedMotion: Condition = {
  type: 'media',
  predicate: '(prefers-reduced-motion: reduce)',
};

// Container query condition
const wideContainer: Condition = {
  type: 'container',
  predicate: '(min-width: 400px)',
};
```

## Trigger parameter types

### `InteractionParamsTypes`

Map of trigger types to their parameter types.

```typescript
type InteractionParamsTypes = {
  hover: Record<string, never>;
  click: Record<string, never>;
  interest: Record<string, never>;
  activate: Record<string, never>;
  viewEnter: ViewEnterParams;
  animationEnd: AnimationEndParams;
  viewProgress: ViewEnterParams;
  pointerMove: PointerMoveParams;
  scrollState: ScrollStateParams;
};
```

> **Note:** `hover`, `click`, `interest`, `activate`, and `viewEnter` triggers no longer use params for playback behavior. Animation behavior (`triggerType`) is now configured on `TimeEffect` (or `SequenceOptionsConfig` for sequences), and state behavior (`stateAction`) is now configured on `StateEffect`. `viewEnter` params only contain observer configuration (`threshold`, `inset`, `useSafeViewEnter`).

### `TriggerParams`

Union type of all trigger parameter types.

```typescript
type TriggerParams = ViewEnterParams | PointerMoveParams | AnimationEndParams | ScrollStateParams;
```

## Plugin Types

See the [Plugins guide](../guides/plugins.md) for the full picture.

### `InteractPlugin`

A plugin callback registered via `Interact.use()`.

```typescript
type InteractPlugin = (
  value: unknown,
  context: InteractPluginContext,
) => void | InteractPluginCleanup | PromiseLike<void | InteractPluginCleanup>;
```

A returned promise holds back the interaction, effect, or sequence carrying the field until it settles. See [Async plugins](../guides/plugins.md#async-plugins).

### `InteractPluginContext`

```typescript
type InteractPluginContext = {
  root: HTMLElement; // the interaction's (or effect target's) root element
  key: string; // the interaction/effect key
  scope: 'interaction' | 'effect';
  config: Record<string, unknown>; // the interaction/effect object the plugin field was on
};
```

### `InteractPluginCleanup`

```typescript
type InteractPluginCleanup = () => void; // runs on disconnect/teardown
```

### `InteractPluginOptions`

Registration options, passed as the third argument of `Interact.use()`.

```typescript
type InteractPluginOptions = {
  defer?: string | string[]; // name(s) to defer until, released with `Interact.ready(name, key?)`
};
```

See [Deferring plugins](../guides/plugins.md#deferring-plugins).

### `InteractPluginConfigMap`

Augmentable interface for typing plugin fields, keyed by the **unprefixed** plugin name. Empty by default; consumers merge into it:

```typescript
import type { SplitTextPluginConfig } from '@wix/splittext/plugin';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    splitText: SplitTextPluginConfig;
  }
}
// types the `$splitText` field on interactions and effects
```

Prefer the config type exported by the plugin package over re-declaring its shape by hand.

### `PluginFields`

The `$`-prefixed plugin fields allowed on interactions and effects. Augmented plugins keep their value types (as `$<name>`); any other `$`-prefixed field is still allowed with an `unknown` value.

```typescript
type PluginFields = {
  [K in keyof InteractPluginConfigMap as `$${K & string}`]?: InteractPluginConfigMap[K];
} & {
  [pluginField: `$${string}`]: unknown;
};
```

### `InteractPluginStyleGenerator`

A plugin's **build-time** styling callback, passed in the `plugins` argument of `generate()` (distinct from the runtime callback given to `Interact.use()`). Returns initial CSS declarations for the element — e.g. hiding pre-plugin content for FOUC prevention.

```typescript
type InteractPluginStyleGenerator = (
  value: unknown,
  context: InteractPluginStyleContext,
) => { declarations: { name: string; value: string | number }[]; selectorSuffix?: string }[];
```

### `InteractPluginStyleContext`

```typescript
type InteractPluginStyleContext = {
  key: string; // the interaction (or effect target) key the field is on
  scope: 'interaction' | 'effect';
  config: Record<string, unknown>; // the interaction/effect object the field is on
};
```

### `InteractPluginStyles`

Map of plugin name → SSR style generator, passed as the `plugins` argument to `generate()`.

```typescript
type InteractPluginStyles = Record<string, InteractPluginStyleGenerator>;
```

## See Also

- [Sequences & Staggering Guide](../guides/sequences.md) - Comprehensive sequences guide
- [Interact Class](interact-class.md) - Main API class
- [InteractionController](interaction-controller.md) - Controller API
- [Functions](functions.md) - Standalone functions
- [Custom Element](interact-element.md) - Custom element API
- [React Integration](../integration/react.md) - React components and hooks
- [Configuration Guide](../guides/configuration-structure.md) - Building configurations
- [Examples](../examples/README.md) - Practical usage examples
