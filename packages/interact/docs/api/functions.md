# Standalone Functions

The `@wix/interact` package exports standalone functions for managing interactions at the element level: `add()`, `remove()`, and `generate()`. These functions work with any HTML element to apply and remove interactions.

## Import

```typescript
import { add, remove, generate } from '@wix/interact';
```

> **Note**: `add`, `remove`, and `generate` are available from all entry points: `@wix/interact`, `@wix/interact/web`, and `@wix/interact/react`.

## Functions Overview

| Function     | Purpose                                                                          | Parameters                                                                                                    | Returns  |
| ------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------- |
| `add()`      | Add interactions to an element                                                   | `element`, `key?`                                                                                             | `void`   |
| `remove()`   | Remove interactions from an element                                              | `key`                                                                                                         | `void`   |
| `generate()` | Generate complete CSS for all animations, transitions, and scroll-driven effects | `config`, `options?` (`useFirstChild`, `plugins`, `configIndex`, `reducedMotionPolicy`, `forceReducedMotion`) | `string` |

---

## `add(element, key?)`

Adds all configured interactions and effects to an element based on its key configuration. This function creates an `InteractionController` internally to manage the element's interactions.

### Signature

```typescript
function add(element: HTMLElement, key?: string): void;
```

### Parameters

**`element: HTMLElement`**

- Any HTML element that should have interactions applied
- Can be an `interact-element` custom element or a regular HTML element
- Should have `data-interact-key` attribute if `key` is not provided

**`key?: string`** (optional)

- The unique identifier for the element in the interaction configuration
- If not provided, the function will use `element.dataset.interactKey`
- Must match a key defined in an `Interact` instance's configuration

### Returns

**`void`** - This function does not return a value. The element's controller is stored in `Interact.controllerCache`.

### Examples

#### Basic Usage

```typescript
import { type InteractConfig, Interact, add } from '@wix/interact';

// Create interaction configuration
const config: InteractConfig = {
  interactions: [
    {
      trigger: 'viewEnter',
      key: 'my-hero',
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

Interact.create(config);

// Get the element and add interactions
const element = document.querySelector('[data-interact-key="my-hero"]');
if (element) {
  add(element as HTMLElement, 'my-hero');
}
```

#### Using data-interact-key Attribute

```typescript
// When key is stored in the element's data attribute
const element = document.querySelector('[data-interact-key="hero"]');
if (element) {
  // Key is inferred from data-interact-key
  add(element as HTMLElement);
}
```

#### With Regular HTML Elements (React approach)

```tsx
import { useEffect, useRef } from 'react';
import { add, remove } from '@wix/interact/react';

function MyComponent() {
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (elementRef.current) {
      add(elementRef.current, 'my-hero');
    }

    return () => {
      if (elementRef.current) {
        remove('my-hero');
      }
    };
  }, []);

  return (
    <div ref={elementRef} data-interact-key="my-hero">
      Content to animate
    </div>
  );
}
```

### Element Requirements:

```html
<!-- ✅ Using interact-element (web approach) -->
<interact-element data-interact-key="my-hero">
  <div class="hero-content">Content to animate</div>
</interact-element>

<!-- ✅ Using regular element (Vanilla/React approach) -->
<div data-interact-key="my-hero">Content to animate</div>

<!-- ❌ Missing data-interact-key (and no key parameter) -->
<div>Content without key</div>
```

### Advanced Usage

#### Programmatic Element Creation

```typescript
import { add } from '@wix/interact';

// Create element programmatically
const container = document.createElement('div');

// add stuff to container...

document.body.appendChild(container);

// Add interactions
add(container, 'dynamic-element');
```

---

## `remove(key)`

Removes all interactions and effects from an element and cleans up associated resources.

### Signature

```typescript
function remove(key: string): void;
```

### Parameters

**`key: string`**

- The unique identifier for the element to remove interactions from
- Should match the key used when interactions were added
- Used to look up the cached controller and its interactions

### Returns

**`void`** - This function does not return a value

### Examples

#### Basic Removal

```typescript
import { remove } from '@wix/interact';

// Remove all interactions from an element
remove('hero');

// The element is no longer interactive and is removed from cache
console.log('Interactions removed for hero');
```

---

## `generate(config, options?)`

Generates a complete CSS string from an `InteractConfig`. The output includes `@keyframes`, animation and transition custom properties, view-timeline declarations, state-selector rules, coordinated-list aggregation, and FOUC-prevention initial rules — everything the browser needs to run the configured animations and transitions natively, without waiting for JavaScript.

### Signature

```typescript
function generate(config: InteractConfig, options?: boolean | GenerateOptions): string;

type GenerateOptions = {
  useFirstChild?: boolean;
  plugins?: InteractPluginStyles;
  configIndex?: number;
  forceReducedMotion?: boolean;
  reducedMotionPolicy?: ReducedMotionPolicy;
};
```

### Parameters

**`config: InteractConfig`** - The full interaction configuration. Every interaction in the config is processed — not just `viewEnter`.

**`options?: boolean | GenerateOptions`** - Either an options object or — for backwards compatibility — a bare boolean used as `useFirstChild` (`generate(config, false)` ≡ `generate(config, { useFirstChild: false })`).

- **`useFirstChild?: boolean`** - When `true` (the default), generated selectors target the first child of each keyed element (e.g. `[data-interact-key="hero"] > :first-child`). This is the correct mode for `<interact-element>` custom elements. Pass `false` when the keyed element itself is the animation target (vanilla JS or React `<Interaction>`).
- **`plugins?: InteractPluginStyles`** - Optional map of plugin name → SSR style generator. For every `$<name>` field in the config, the matching generator is called with the field's (opaque) value and a context, and its returned CSS data is appended to the output. Used to emit build-time styling on a plugin's behalf — e.g. hiding pre-split text for FOUC prevention. Like `create()`/`use()`, `generate()` never inspects the field value. See [Plugins → SSR styling](../guides/plugins.md#ssr-styling-fouc-prevention).
- **`configIndex?: number`** - The config's index, starting at `0`, when the CSS of several configs is on the same page. Without it, every config's CSS uses the same custom-property and timeline names (`--anm-0`, `--trigger-0`, …), so a later config's CSS overrides an earlier one's animations, transitions and `timeline-scope`. With it, the names are suffixed by the index (`--anm-c1-0`, `--trigger-c1-0`, …) and each config's lists and `timeline-scope` include those of the configs before it, so the configs' animations play together, even on the same element. The ids of unnamed effects and sequences, which name their keyframes and states, are suffixed too (`eff-c1-0-0`), so pass the same `configIndex` to the config's [`Interact.create()`](./interact-class.md#interactcreateconfig-options). Give every config its own index and insert their CSS in index order.
- **`reducedMotionPolicy?: ReducedMotionPolicy`** - The default [`ReducedMotionPolicy`](./types.md#reducedmotionpolicy) of effects that don't set one on their interaction, sequence or effect. Defaults to `Interact.reducedMotionPolicy` (see [`Interact.setup()`](./interact-class.md#interactsetupoptions)), which is `'collapse'` unless changed.
- **`forceReducedMotion?: boolean`** - Generates only the reduced-motion outcome of every effect, regardless of the user's `prefers-reduced-motion` setting. Defaults to `Interact.forceReducedMotion`.

> **Keep the options in sync with the instance.** `configIndex`, `reducedMotionPolicy` and `forceReducedMotion` must be the same values the config's `Interact.create()` (or `Interact.setup()`) uses at runtime. Otherwise the CSS and the runtime disagree on names and on which reduced-motion outcome applies.

### Returns

**`string`** - A CSS string to inject into a `<style>` tag, adopted stylesheet, or inline `<style>` in the document `<head>`.

### What it generates

The output covers every CSS-expressible aspect of the configuration:

- **`@keyframes`** for every `namedEffect` and `keyframeEffect` across all interactions.
- **Animation custom properties** (`--anm-*`, `--anm-cmps-*`, `--anm-tmln-*`, `--anm-rng-*`) that wire each effect to its target.
- **`view-timeline` declarations** for `viewProgress` triggers, enabling native scroll-driven animations.
- **Scroll-state rules** for `scrollState` triggers on the root scroller or a scroller given by `scrollerSelector` / `containerName` — threshold animations and `timeline-trigger`s in the scroller's lists, and the container queries and `animation-trigger`s that apply them to targets (see [Scroll-state CSS](#scroll-state-css-scrollstate)).
- **Transition custom properties** for `StateEffect` CSS transitions.
- **State selector rules** using `:state()`, `:--`, and `[data-interact-effect~=]` for state-driven style overrides.
- **Coordinated-list aggregation rules** that combine animation/transition/trigger properties from multiple interactions targeting the same element, using CSS custom properties so they compose rather than override.
- **FOUC-prevention initial rules** for `viewEnter` + `triggerType: 'once'` effects where source and target are the same element — these hide the target with `visibility: hidden` and neutral transform values until the animation starts (gated by `:not([data-interact-enter])`).
- **Part animation rules** — named effects that declare `parts` (such as the background-scroll presets) get their part animations written onto the target's `[data-motion-part~="<part>"]` descendants rather than the target itself.
- **Reduced-motion variants** — every effect's normal and reduced-motion outcomes, under exclusive `(prefers-reduced-motion: no-preference)` and `(prefers-reduced-motion: reduce)` media queries (with `forceReducedMotion`, only the reduced outcome, without a media query; when the policy resolves to `'ignore'`, only the normal outcome, without a media query).
- **Condition-gated rules** — media conditions wrap rules in `@media`, and selector conditions narrow the element selector. An interaction's media conditions also apply to its effects and sequences; its selector conditions do not.

### Benefits

- **No DOM element references needed.** The generated CSS uses attribute selectors (`[data-interact-key="..."]`, `:state()`, `[data-interact-effect~="..."]`) rather than JS-managed DOM references. Animations bind reactively as elements appear in the DOM — no `querySelector`, no cached element references, no observer wiring, no cleanup on unmount. This removes entire categories of error-prone JS: stale references, race conditions between element mount and JS initialization, and manual lifecycle management. The browser's style engine handles the binding.
- **Reduced runtime JS.** CSS-expressible animations and transitions run natively on the compositor thread, freeing the main thread. Scroll-driven animations via `view-timeline` are especially beneficial — they run entirely in CSS without any JS scroll listeners.
- **Instant first paint.** When injected in `<head>`, animations are ready before the page content is painted. No waiting for JS to load, parse, and execute.

### Use cases

1. **FOUC prevention** — hide entrance-animated elements (`viewEnter` + `triggerType: 'once'`) until their animation starts.
2. **Pre-rendering scroll-driven animations** — `viewProgress` effects produce `view-timeline` + `animation-timeline` CSS that works before (or without) JS, and `scrollState` interactions on the root or a scroller given by `scrollerSelector` / `containerName` produce scroll-state CSS (see [Scroll-state CSS](#scroll-state-css-scrollstate)).
3. **Reducing runtime JS overhead** — all CSS-expressible animations run natively; the runtime only handles `customEffect` callbacks and event-trigger wiring.
4. **SSR / static-site generation** — generate CSS at build time or on the server and embed it in the HTML.
5. **Declarative, reference-free animation binding** — no element queries, no reference caching; elements animate simply by having the right `data-interact-key` attribute in the DOM.

### FOUC prevention (viewEnter)

For entrance animations where the source and target are the same element, `generate()` emits an initial rule that hides the element until its animation starts. Inject the generated CSS into `<head>` (preferred) or the beginning of `<body>`.

The initial rule uses `:not([data-interact-enter])` so the element becomes visible once the animation begins. This only applies to `viewEnter` interactions with `triggerType: 'once'` (the default for `viewEnter`)

For any entrance animation, use `fill: 'backwards'` (or `'both'` when the final keyframe must persist). Entrance presets default to `backwards`.

For `triggerType: 'repeat'`/`'alternate'`/`'state'`, manually apply the starting keyframe as inline styles on the target element and use `fill: 'both'`.

**Generated FOUC CSS with `useFirstChild: false`** (excerpt):

```css
@media (prefers-reduced-motion: no-preference) {
  [data-interact-key='hero']:not([data-interact-enter]) {
    visibility: hidden;
    clip-path: none !important;
    transform: none !important;
    translate: none !important;
    scale: none !important;
    rotate: none !important;
  }
}
```

With the default `'collapse'` policy, the same initial rule is repeated under `(prefers-reduced-motion: reduce)`, since the collapsed entrance still starts hidden and jumps to its end state.

**Generated FOUC CSS with `useFirstChild: true`** — the same rules, with the selector targeting the first child:

```css
[data-interact-key='hero'] > :first-child:not([data-interact-enter]) {
  /* same declarations as above */
}
```

### Part animations

Named effects can declare `parts`: named descendants that each get their own animation. `generate()` writes those animations onto the target's `[data-motion-part~="<part>"]` descendants. For example, the experimental `BgParallax` background-scroll preset animates its `MEDIA_WRAPPER` part (excerpt):

```css
[data-interact-key='bg'] [data-motion-part~='MEDIA_WRAPPER'] {
  --anm-0: motion-bgParallax auto linear 1;
  --anm-tmln-0: --trigger-0;
  /* ... */
}
```

The markup must carry the matching attribute, e.g. `<div data-motion-part="MEDIA_WRAPPER">`. An effect without parts is written onto the target itself.

### Scroll-driven CSS (viewProgress)

For `viewProgress` interactions, `generate()` emits `view-timeline` declarations and `animation-timeline`/`animation-range` custom properties. This produces fully native scroll-driven animations that work before JavaScript loads — the browser drives the animation based on the element's scroll position, with zero JS overhead.

A named view timeline is visible only to its source element and its descendants, so when an effect targets another element (e.g. a sibling of the source), `generate()` also adds the trigger's timeline name to a `:root { timeline-scope: ... }` rule.

When an effect targets its own source, `generate()` adds a second rule for the case that the element is inside a container with a `data-motion-view-source` attribute. There the animation follows the timeline named in `--motion-view-source`, in its `contain` range:

```css
[data-interact-key='title']:where([data-motion-view-source], [data-motion-view-source] *) {
  --anm-tmln-0: var(--motion-view-source, --trigger-0);
  --anm-rng-0: contain 0% contain 100%;
}
```

Use it for panels that share one place in a `position: sticky` stage, where an element's own position can't tell which part of the scroll its panel is shown for. Set both the attribute (the `id` of the element to follow, for the runtime) and the property (its `view-timeline` name) on the container, and put `timeline-scope` with that name on a common ancestor of the container and that element.

### Scroll-state CSS (scrollState)

`generate()` renders a `scrollState` interaction in static CSS only where CSS can express it reliably. The rest is played by the runtime once `Interact.create()` runs — the generated CSS only holds those animations paused — and the runtime also takes over in browsers that lack the CSS features.

| Configuration                                                        | Output                                                                                                                                                                                                                                                     |
| :------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scroller: 'root'` + `StateEffect` with `stateAction: 'toggle'`      | Static CSS. A threshold animation on `:root`'s scroll timeline sets a registered property past `offset`, and the target applies the state in `@container --intrct-rt style(...)`. With `direction`, the query also requires `scroll-state(scrolled: ...)`. |
| `scroller: 'root'` + `TimeEffect` **without** `direction`            | Static CSS. A `timeline-trigger` on `:root` with the offset's range, referenced by the target's `animation-trigger` with the actions of its `triggerType`.                                                                                                 |
| `scroller: { scrollerSelector }` (with or without `containerName`)   | Static CSS, like the root, but on the elements `scrollerSelector` matches with `scroll(self)` timelines. Targets query its `containerName`, or a container name `generate()` sets. State effects apply only to targets inside the scroller.                |
| `scroller: { containerName }` + `StateEffect` at `offset: 0`         | Static CSS. The target applies the state in `@container <containerName> scroll-state(scrollable: ...)` (plus `scroll-state(scrolled: ...)` for `direction`). The page must set `container-type: scroll-state` on the scroller.                             |
| `scroller: { containerName }` + `TimeEffect` **without** `direction` | Static CSS. A `timeline-trigger` on the interaction's source with a `scroll(nearest)` timeline, referenced by the target's `animation-trigger`. The named container must be the source's nearest scroll container.                                         |
| `scroller: { containerName }` + `StateEffect` with an `offset`       | Runtime only — CSS can't select the scroller to put a threshold on it.                                                                                                                                                                                     |
| `TimeEffect` **with** `direction`                                    | Runtime only.                                                                                                                                                                                                                                              |
| `scroller: 'self'` or `'nearest'`                                    | Runtime only.                                                                                                                                                                                                                                              |
| Sequences, `customEffect`, `stateAction: 'add' / 'remove' / 'clear'` | Runtime only.                                                                                                                                                                                                                                              |

The static path requires scroll-driven animations (`animation-timeline: scroll()`), container style queries for state effects, `scroll-state()` container queries for `direction` and named containers at `offset: 0`, and CSS animation triggers (`timeline-trigger` / `animation-trigger`) for time effects. For state effects, the generated CSS owns the scroller's `animation` and — unless `containerName` is given — its `container-name` and `container-type`, so don't set them on `:root` or on a `scrollerSelector` yourself. Time effects only set the scroller's `timeline-trigger` — or, for a scroller given only by `containerName`, the source's. The `triggerType` actions are `play-forwards play-backwards` for `'alternate'`, `play` for `'once'` (an animation keeps its state, so it plays once unless it's reversed, reset or replayed), `replay reset` for `'repeat'`, and `play pause` for `'state'`. Thresholds and triggers are shared between interactions with the same scroller, axis and offset, and concatenated across configs given their `configIndex`. Describe a scroller the same way in every interaction: the first description of a `scrollerSelector` wins.

Effects on the same target in one interaction are alternatives. For example, if the default state sets `opacity` and a desktop override sets only `color`, the desktop state must not change `opacity`. When properties could leak this way, `generate()` writes a custom property identifying the winning effect on the wrapper. The first child queries that property with `@container style(...)`. If every override covers the earlier properties, ordinary CSS suffices.

The winner flag requires `useFirstChild: true`, no explicit target selector or list, and only media conditions on the effects. Otherwise, or if the browser cannot evaluate the style query, `Interact.create()` toggles the state selected by the runtime's media conditions. Selector conditions stay on the target's generated style rules.

When the runtime doesn't know the CSS is on the page, it also plays the effects the generated CSS already drives, and renders the gated states without their gate. So mark the generated stylesheet with `data-interact-style="<configIndex>"` (`"0"` without a `configIndex`), or pass [`Interact.create()`](./interact-class.md#interactcreateconfig-options) `hasGeneratedCSS: true`:

```html
<style data-interact-style="0">
  /* generate(config) */
</style>
```

#### Limitations of the CSS path

These CSS limitations are why `'self'` and `'nearest'` aren't rendered statically, why a scroller element has to be given by `scrollerSelector` / `containerName` instead, and why time effects with `direction` are left to the runtime. The runtime plays every effect the generated CSS leaves out or can't apply on its target (including targets outside their scroller). The rest come with the generated CSS, and the page must allow for them: the threshold replacing the scroller's animations, the generated container replacing the page's, global trigger names, and the named container's setup requirement.

Where the runtime plays an effect, it reads the scroll position from a scroll-timeline animation of its own on the scroller, in an adopted stylesheet, but only if the scroller runs no other CSS animation when the first such effect is attached. Otherwise (e.g. when a generated threshold runs on it), with `direction`, or inside a shadow root, it measures the scroll in JS with [`fizban`](https://github.com/wix-incubator/fizban). Until its last effect is removed, that animation overrides animations set on the scroller afterwards.

| Limitation                                                                                                                                                                                                                                                                                                        | Affects                                                                                                                                                        |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container queries only reach a target's **ancestors**, so a target outside the scroller can't react to it. The root is every element's ancestor.                                                                                                                                                                  | State effects on targets outside a `scrollerSelector` / `containerName` scroller                                                                               |
| An element can't query **its own** scroll-state, so its direction can only be read from inside it.                                                                                                                                                                                                                | `scroller: 'self'` with `direction`                                                                                                                            |
| The threshold animation has to run in the scroller's own `animation` list, which replaces the scroller's own animations.                                                                                                                                                                                          | State effects with an offset on a `scrollerSelector` scroller (don't animate it otherwise)                                                                     |
| CSS can't select an element by its container name, so a scroller given only by `containerName` can't hold a threshold animation.                                                                                                                                                                                  | `StateEffect` with an `offset` on `{ containerName }` alone                                                                                                    |
| Without `scrollerSelector`, a `TimeEffect`'s trigger is on its source, which finds the scroller with `scroll(nearest)` — not by the container's name. A scroll container between them (including `overflow: hidden`) captures it.                                                                                 | `TimeEffect` on `{ containerName }` alone (a setup requirement)                                                                                                |
| Without `containerName`, the generated `container-name` / `container-type` replace the ones the page sets on the scroller.                                                                                                                                                                                        | State effects on a `{ scrollerSelector }` scroller the page already makes a container                                                                          |
| Trigger names are global, so a `scrollerSelector` matching several scrollers makes them ambiguous — in Chrome the last one in tree order wins.                                                                                                                                                                    | Time effects on a `scrollerSelector` matching several elements, or on `{ containerName }` alone with a source matching several elements in different scrollers |
| CSS can't select "the nearest scroll container", so it can't hold a threshold, a trigger or a container.                                                                                                                                                                                                          | `scroller: 'nearest'`                                                                                                                                          |
| Chrome measures a timeline trigger by an RTL scroller's negative `scrollLeft`, so it never fires on that scroller's horizontal axis.                                                                                                                                                                              | `TimeEffect` with `axis: 'x'` on an RTL scroller                                                                                                               |
| Changing a trigger's range so that it no longer contains the scroll position doesn't deactivate it. Switching the animation between triggers by direction instead re-applies their actions, which in current browsers (Chrome 150) rewinds an animation that's already finished in its direction, so it flickers. | `TimeEffect` with `direction`                                                                                                                                  |

### Examples

#### Entrance animation (viewEnter)

```typescript
import { type InteractConfig, Interact, generate } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      params: { threshold: 0.2 },
      effects: [
        {
          keyframeEffect: {
            name: 'fade-in',
            keyframes: [
              { opacity: 0, transform: 'translateY(40px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
          },
          duration: 800,
        },
      ],
    },
  ],
  effects: {},
};

const css = generate(config, { useFirstChild: false });

const styleElement = document.createElement('style');
styleElement.textContent = css;
document.head.appendChild(styleElement);

Interact.create(config);
```

#### Scroll-driven animation (viewProgress)

```typescript
import { type InteractConfig, generate } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'parallax-section',
      trigger: 'viewProgress',
      effects: [
        {
          keyframeEffect: {
            name: 'parallax',
            keyframes: [{ transform: 'translateY(50px)' }, { transform: 'translateY(-50px)' }],
          },
          rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
          rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
          fill: 'both',
        },
      ],
    },
  ],
  effects: {},
};

const css = generate(config, { useFirstChild: false });
// Produces @keyframes, view-timeline, animation-timeline, and animation-range CSS
```

#### Mixed config (multiple trigger types)

```typescript
const config = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          keyframeEffect: {
            name: 'fade-in',
            keyframes: [{ opacity: 0 }, { opacity: 1 }],
          },
          duration: 800,
        },
      ],
    },
    {
      key: 'card',
      trigger: 'hover',
      effects: [
        {
          keyframeEffect: {
            name: 'lift',
            keyframes: [{ transform: 'translateY(-4px)' }],
          },
          duration: 200,
          fill: 'both',
        },
      ],
    },
    {
      key: 'progress-bar',
      trigger: 'viewProgress',
      effects: [
        {
          keyframeEffect: {
            name: 'fill-bar',
            keyframes: [{ width: '0%' }, { width: '100%' }],
          },
          rangeStart: { name: 'entry', offset: { unit: 'percentage', value: 0 } },
          rangeEnd: { name: 'exit', offset: { unit: 'percentage', value: 100 } },
          fill: 'both',
        },
      ],
    },
  ],
  effects: {},
};

// generate() processes ALL interactions — viewEnter, hover, AND viewProgress
const css = generate(config, { useFirstChild: false });
```

#### Server-Side Rendering (SSR)

```typescript
// server.ts
import { generate, InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    /* all your interactions */
  ],
  effects: {},
};

const css = generate(config);

const html = `
<!DOCTYPE html>
<html>
<head>
  <style>${css}</style>
</head>
<body>
  <!-- Animations are ready before JS loads -->
</body>
</html>
`;
```

#### Several configs, matching runtime options

When a page has more than one config, give each its own `configIndex`, insert their CSS in index order, and pass every option that affects naming or reduced motion to both `generate()` and `Interact.create()`:

```typescript
const pageOptions = { reducedMotionPolicy: 'collapse' } as const;

// build time
const css = [
  generate(headerConfig, { useFirstChild: false, configIndex: 0, ...pageOptions }),
  generate(pageConfig, { useFirstChild: false, configIndex: 1, ...pageOptions }),
].join('\n');

// runtime
Interact.create(headerConfig, { configIndex: 0, ...pageOptions });
Interact.create(pageConfig, { configIndex: 1, ...pageOptions });
```

### HTML Setup

Elements must have `data-interact-key` matching the interaction key in your config.

- **Custom elements (`<interact-element>`)**: use `generate(config)` (`useFirstChild` defaults to `true`) so selectors target the first child.
- **Vanilla JS / React**: use `generate(config, { useFirstChild: false })` so selectors target the keyed element directly.
- **FOUC prevention**: for `viewEnter` + `triggerType: 'once'`, inject `generate()` output into `<head>` before the page paints.

---

## See Also

- [Interact Class](interact-class.md) - Main interaction manager
- [InteractionController](interaction-controller.md) - Controller API
- [Custom Element](interact-element.md) - `interact-element` API
- [React Integration](../integration/react.md) - React components and hooks
- [Entrance Animations](../examples/entrance-animations.md) - `viewEnter` trigger examples
- [Type Definitions](types.md) - `IInteractionController` and other types
- [Getting Started](../guides/getting-started.md) - Basic usage examples
