---
pills:
  lifecycle: Lifecycle
  web: Entry points
  generate: Generating CSS
  fouc: FOUC
  api: API reference
---

# HTML integration

Interact ships three entry points so you can drop it into any stack — a framework-free page, a React app, or a Web Components setup. All three share the same `Interact` class, the same `generate()` CSS helper, the same [InteractConfig](config-object.md) shape, and the same [triggers](what-is-a-trigger.md) and [effects](what-are-effects.md). The only thing that changes between them is **how a DOM element gets bound to an interaction** `key`.

Install the package and compare the entry points on [Installation and entry points](installation.md); this page picks up once it is installed.

> [!NOTE]
> Your package manager installs `@wix/motion` with Interact. Install `@wix/motion-presets` for the built-in [named effects](named-effects.md) and for [custom pointer effects](custom-effects.md#pointer).

## The integration lifecycle {#lifecycle}

All three entry points follow the same lifecycle. You can skip registration when your config needs no presets.

1. **Define a config** — an [InteractConfig](config-object.md) object describing your interactions.
2. **Register presets** — call `Interact.registerEffects(...)` before [generating CSS and creating the runtime](#presets). Include each preset used by `namedEffect` and register `CustomMouse` for a `pointerMove` callback.
3. **Generate CSS** — call `generate(config, options)` at build time or on the server, and inject the result into `<head>`. This prepares `@keyframes`, view-timeline declarations, transitions, and — for entrance animations — prevents a flash of unstyled content (FOUC).
4. **Create the runtime** — call `Interact.create(config)` on the client to start observing triggers and running effects.

The only per-framework difference is how each keyed element is bound to the runtime.

```text
config ─┬─► generate(config, options) ─► CSS → <head>          (build time / SSR)
        └─► Interact.create(config) ───► triggers → effects    (client)
```

### `generate()` options

`generate()` takes the config plus one optional options bag:

```ts
import { generate } from '@wix/interact';

const css = generate(config, { useFirstChild: false });
```

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `useFirstChild` | `boolean` | true | Emit rules that target the first child of the keyed element. `true` for the web entry point, where `<interact-element>` wraps the content; `false` for React and vanilla, where the keyed element is the animated element itself. |
| `plugins` | `InteractPluginStyles` | — | Map of plugin name → SSR style generator. For every `$<name>` field in the config, the matching generator is called and its CSS is appended. See [Plugins](plugins.md#css). |
| `configIndex` | `number` | — | This config's index, starting at `0`, when the CSS of several configs is on the same page. Must match the `configIndex` passed to that config's `Interact.create()`. See [Several configs on one page](#config-index). |
| `reducedMotionPolicy` | `ReducedMotionPolicy` | 'collapse' | The policy of effects that set none on their effect, sequence or interaction. Must match the instance's; defaults to the one set by `Interact.setup()`. See [Reduced motion](understanding-conditions.md#reduced). |
| `forceReducedMotion` | `boolean` | false | Emits only the reduced-motion outcome of every effect, unconditionally. Must match the instance's; defaults to the one set by `Interact.setup()`. |

> [!WARNING]
> `useFirstChild` defaults to `true`. In React and vanilla integrations you have to pass `{ useFirstChild: false }` explicitly — otherwise every generated rule is scoped to `> :first-child` of the keyed element, nothing matches, and no CSS applies.

> [!NOTE]
> **Note:** Passing a bare boolean — `generate(config, false)` — is a legacy alias for `{ useFirstChild: false }`. It still works; new code should use the options bag.

## Web (Custom Elements) {#web}

The `@wix/interact/web` entry point registers the `<interact-element>` custom element. Wrap each interactive region in `<interact-element>` and give it a `data-interact-key` that matches your interaction's `key`. Binding happens automatically when the element connects — no manual `add()` call needed.

```ts
import { Interact, generate, type InteractConfig } from '@wix/interact/web';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          duration: 1000,
          keyframeEffect: {
            name: 'fade',
            keyframes: [{ opacity: 0 }, { opacity: 1 }],
          },
        },
      ],
    },
  ],
};

// Render CSS (e.g. during SSR) — web keeps the `useFirstChild: true` default
const interactCSS = generate(config, { useFirstChild: true });

// Start the runtime on the client
Interact.create(config);
```

```html
<head>
  <style>
    ${interactCSS}

    /* Optional — keep the wrapper from affecting layout */
    interact-element {
      display: contents;
    }
  </style>
</head>

<body>
  <interact-element data-interact-key="hero">
    <section class="hero">
      <h1>Welcome</h1>
    </section>
  </interact-element>
</body>
```

### Key points

- `data-interact-key` **must** be unique within the page and match the interaction's `key`.
- `<interact-element>` **must** wrap at least one child element — Interact targets its `:first-child` by default.
- Pass `generate(config, { useFirstChild: true })` for the web entry point so `:first-child` selectors are emitted correctly. It is the default, but spelling it out keeps the contrast with your React and vanilla call sites obvious.

### Loading from a CDN

For environments without a package manager or build step, load the pre-bundled module straight from a CDN with a native ES module `<script>`. This uses the web (`<interact-element>`) entry point — no bundler required.

```html
<script type="module">
  import { Interact, generate } from 'https://esm.sh/@wix/interact@2/web';
  // For a config that uses FadeIn
  import { FadeIn } from 'https://esm.sh/@wix/motion-presets@1';

  const config = {
    /* your InteractConfig */
  };

  Interact.registerEffects({ FadeIn });

  document.head.insertAdjacentHTML(
    'beforeend',
    `<style>${generate(config, { useFirstChild: true })}</style>`,
  );

  Interact.create(config);
</script>

<interact-element data-interact-key="hero">
  <section class="hero">Hello, animated world!</section>
</interact-element>
```

> [!NOTE]
> **Tip:** A major-version range such as `@wix/interact@2` lets the CDN serve patches and new features while holding back breaking changes. Pin an exact version instead when you need byte-for-byte reproducible output.

> [!WARNING]
> A `type="module"` script is deferred, so CSS generated this way lands after the first paint. Keep entrance content hidden until then — see [preventing FOUC](#fouc).

## React {#react}

The `@wix/interact/react` entry point adds the `<Interaction>` component. It renders the tag you specify, stamps the `data-interact-key` attribute, and binds/unbinds the element automatically through a ref — so you don't call `add()`/`remove()` yourself. It is the preferred way to bind elements in React.

Generate the CSS **once, outside the component**: `generate()` walks the entire config, and calling it in the component body repeats that work on every render. Create the runtime inside `useEffect`, so it only runs on the client, and tear it down on cleanup.

```tsx
import { useEffect } from 'react';
import { Interact, Interaction, generate } from '@wix/interact/react';
import type { InteractConfig } from '@wix/interact/react';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          duration: 1000,
          keyframeEffect: {
            name: 'fade',
            keyframes: [{ opacity: 0 }, { opacity: 1 }],
          },
        },
      ],
    },
  ],
};

// Module scope — runs once. React renders the keyed element directly, so `useFirstChild` is false.
const interactCSS = generate(config, { useFirstChild: false });

export function App() {
  useEffect(() => {
    const instance = Interact.create(config);
    return () => instance.destroy();
  }, []);

  return (
    <>
      <style>{interactCSS}</style>

      {/* <Interaction> renders <section data-interact-key="hero"> and binds it */}
      <Interaction tagName="section" interactKey="hero" className="hero">
        <h1>Welcome</h1>
      </Interaction>
    </>
  );
}
```

> [!NOTE]
> **Note:** `Interact.create()` is a no-op during server rendering. It calls `init()` internally, which returns immediately when `typeof window === 'undefined'` — and also when `window.customElements` is unavailable, so nothing binds in an environment without custom-element support even on the client. Calling `create()` from `useEffect` keeps it on the client, where both checks pass.

> [!NOTE]
> **Tip:** If the config is built at runtime (from per-page data, for example), wrap the call in `useMemo(() => generate(config, { useFirstChild: false }), [config])` rather than hoisting it. Better still, run `generate()` in your build step or SSR pass and ship the result as a stylesheet.

### `<Interaction>` props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `tagName` | `keyof JSX.IntrinsicElements` | Required | The HTML tag to render (e.g. `'section'`, `'div'`). |
| `interactKey` | `string` | Required | Unique key matching an interaction's `key`. |
| `children` | `React.ReactNode` | — | Content rendered inside the tag. |
| `ref` | `React.Ref<any>` | — | Forwarded to the rendered DOM element, alongside Interact's binding ref. |
| `...rest` | — | — | Any valid props for `tagName` (`className`, `style`, event handlers). |

### Manual binding with `createInteractRef`

Reach for `createInteractRef` only when you must render the element yourself — for example when passing a ref into a third-party component. Otherwise use `<Interaction>`.

`createInteractRef(key)` returns a **new** ref callback every time it is called. Creating it during render therefore hands React a different callback on each render, so React detaches the old ref (which calls `remove(key)`) and attaches the new one (which calls `add(element, key)`) — churning the binding on every render. Keep the callback stable with `useRef` or `useMemo`:

```tsx
import { useRef } from 'react';
import { createInteractRef } from '@wix/interact/react';

function Hero() {
  const interactRef = useRef(createInteractRef('hero'));

  return (
    <section ref={interactRef.current} data-interact-key="hero" className="hero">
      <h1>Welcome</h1>
    </section>
  );
}
```

Write `data-interact-key` into your own markup, as above. The generated CSS is scoped to `[data-interact-key="hero"]`, and while `add()` sets the attribute when it binds, that happens only once the ref runs — an attribute already in your JSX is there from the first paint. `<Interaction>` handles this for you.

### Key points

- `<Interaction>` is the preferred binding mechanism; `createInteractRef` is the escape hatch.
- Always call `Interact.create()` inside `useEffect` and `instance.destroy()` in its cleanup function.
- Pass `generate(config, { useFirstChild: false })` for React — the keyed element is rendered directly, without an `<interact-element>` wrapper.
- `tagName` must be a valid HTML tag; `interactKey` must be unique within the page.

## Vanilla JS {#vanilla}

Use the base `@wix/interact` entry point when you manage your own DOM. After the elements exist on the page, bind each one to its interaction key with `add()`.

```ts
import { Interact, add, generate, type InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          duration: 1000,
          keyframeEffect: {
            name: 'fade',
            keyframes: [{ opacity: 0 }, { opacity: 1 }],
          },
        },
      ],
    },
  ],
};

// 1. Inject generated CSS (ideally done at build time / on the server)
document.head.insertAdjacentHTML(
  'beforeend',
  `<style>${generate(config, { useFirstChild: false })}</style>`,
);

// 2. Start the runtime
const instance = Interact.create(config);

// 3. Bind each element to its key
const hero = document.querySelector('.hero');
if (hero instanceof HTMLElement) add(hero, 'hero');
```

```html
<section class="hero">
  <h1>Welcome</h1>
</section>
```

### API

| Function | Description |
| --- | --- |
| `add(element, key)` | Binds a DOM element to an interaction key. Call it **after** the element is in the DOM. |
| `remove(key)` | Tears down the whole controller registered for `key` — every interaction bound to that element, not a single one — and disconnects its triggers. To bind it again, call `add(element, key)` again. |

### Key points

- `add()` must run after the target element exists in the DOM.
- For content that appears later (modals, infinite lists, route changes), call `add()` when the element mounts and `remove()` when it unmounts.
- `remove()` has no partial form: you cannot detach one interaction from a key while leaving the others attached.

## Named effects `(registerEffects)` {#presets}

`namedEffect` animations ship in `@wix/motion-presets` and have to be registered before Interact can resolve them:

```ts
import { Interact } from '@wix/interact/web';
import { FadeIn, ParallaxScroll } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn, ParallaxScroll });
```

Three rules matter when wiring this into a build:

- **Register before you generate or create.** The registry is a module-level singleton that both `generate()` and `Interact.create()` read when they run. CSS generated before a preset was registered simply omits that animation — Interact logs a console warning rather than throwing.
- **Re-run `generate()` for every config after registering.** Registering more effects later does not update CSS you have already produced.
- **Register in both processes.** Your build/SSR step and your client bundle are separate JavaScript environments with separate registries. Registering only at build time leaves the runtime unable to resolve the effect, and registering only on the client leaves the CSS incomplete.

> [!NOTE]
> **Tip:** Import only the effects your config uses — `Interact.registerEffects({ FadeIn, ParallaxScroll })` — so your bundler can drop the rest.

For the full catalog and each effect's options, see [Named effects](named-effects.md).

## Generating CSS {#generate}

`generate(config, options?)` produces the complete CSS for **all** interactions in a config in one pass — `@keyframes`, animation and transition custom properties, view-timeline declarations, state-selector rules, and, for entrance animations, the FOUC-prevention rules described below. Run it at build time or on the server and embed the output before first paint.

```ts
import { generate } from '@wix/interact/web';

const css = generate(config, { useFirstChild: true });
```

`generate()` is exported from all three entry points and needs no DOM, so it is safe to call from a build script or a server renderer.

### Parameters

The second argument is a `GenerateOptions` bag.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `config` | `InteractConfig` | — | The same config you pass to `Interact.create()`. |
| `options.useFirstChild` | `boolean` | true | `true` for the web (`<interact-element>`) entry point; `false` for the vanilla and React integrations. Must match `useCustomElement` on `Interact.create()`. |
| `options.plugins` | `InteractPluginStyles` | — | Map of plugin name to a build-time style generator. Required to server-render the styles for any `$`-prefixed plugin field in the config. See [Plugins](plugins.md#css). |
| `options.configIndex` | `number` | — | This config's index, starting at `0`, when the CSS of several configs is on the same page. Must match the `configIndex` passed to that config's `Interact.create()`. See [Several configs on one page](#config-index). |
| `options.reducedMotionPolicy` | `ReducedMotionPolicy` | 'collapse' | The policy of effects that set none on their effect, sequence or interaction. Must match the instance's; defaults to the one set by `Interact.setup()`. See [Reduced motion](understanding-conditions.md#reduced). |
| `options.forceReducedMotion` | `boolean` | false | Emits only the reduced-motion outcome of every effect, unconditionally. Must match the instance's; defaults to the one set by `Interact.setup()`. |

> [!NOTE]
> **Note:** `generate(config, true)` — a bare boolean as the second argument — is still supported as the legacy `useFirstChild` signature.

> [!NOTE]
> **Tip:** When the config uses `namedEffect`, call `Interact.registerEffects()` before `generate()`, otherwise the named effect cannot be resolved into keyframes.

### Several configs on one page {#config-index}

Every `generate()` call names its custom properties and timelines the same way — `--anm-0`, `--trigger-0` and so on. When the CSS of two configs lands on the same page, the later stylesheet overrides the earlier one's animations, transitions and `timeline-scope`. Give each config its own `configIndex`, starting at `0`, pass the same index to that config's `generate()` and `Interact.create()`, and insert the stylesheets in index order:

```ts
// build time / server
const headerCss = generate(headerConfig, { useFirstChild: false, configIndex: 0 });
const pageCss = generate(pageConfig, { useFirstChild: false, configIndex: 1 });

// client — the same index per config
Interact.create(headerConfig, { configIndex: 0 });
Interact.create(pageConfig, { configIndex: 1 });
```

With an index, the generated names are suffixed by it (`--anm-c1-0`, `--trigger-c1-0`), and each config's lists and `timeline-scope` include those of the configs before it. Effects and sequences without an `effectId` or `sequenceId` get index-suffixed derived ids as well (`eff-c1-0-0`), and those ids name their keyframes and states. That is why the runtime needs the same index as the CSS.

**Use distinct element keys across configs.** `configIndex` separates generated CSS names. At runtime, Interact looks up each key in the first instance that contains it. To bind multiple interactions to one element, put them in the same config.

> [!NOTE]
> **Note:** A page with a single config needs no `configIndex`.

### Embedding the generated CSS

The generated CSS must reach the browser before the elements it guards are painted. Any of these three placements works:

```html
<!-- Option 1: inline in <head> — preferred -->
<head>
  <style>
    /* generated css */
  </style>
</head>

<!-- Option 2: linked stylesheet in <head> -->
<head>
  <link rel="stylesheet" href="interact.css" />
</head>

<!-- Option 3: render-blocking, at the start of <body> -->
<body>
  <style blocking="render">
    /* generated css */
  </style>
  <!-- or -->
  <link rel="stylesheet" href="interact.css" blocking="render" />
</body>
```

`blocking="render"` is the strongest guarantee: the browser will not paint until that stylesheet has been applied. Use it when the CSS cannot be inlined in `<head>`.

> [!WARNING]
> If you generate CSS in the browser at runtime, inject it before the matching `Interact.create()` call and before you reveal any initially hidden content. Runtime generation cannot fully prevent FOUC on its own.

## Preventing FOUC {#fouc}

An entrance animation starts from a hidden or offset frame — `opacity: 0`, a `translateY`, a `scale`. Between first paint and the moment the animation engine applies that first frame, the element renders in its final, visible state: a **flash of unstyled content (FOUC)**. The CSS from `generate()` closes that window by holding the element in a neutral hidden state until the animation actually starts.

FOUC prevention is fully automatic. You do not add an attribute, a class, or an inline style to opt in — generating the CSS and embedding it before first paint is the whole mechanism.

### What the generated CSS emits

For a qualifying entrance animation, `generate()` emits two guarded rules alongside the normal ones. For an interaction keyed `hero` with a fade-in:

```css
[data-interact-key="hero"]:not([data-interact-enter]) {
  visibility: hidden;
  clip-path: none !important;
  transform: none !important;
  translate: none !important;
  scale: none !important;
  rotate: none !important;
}
[data-interact-key="hero"]:not([data-interact-enter="done"]) {
  --anm-0: fadeIn 600ms 0ms ease-out 1 paused;
  /* … */
}
```

The first rule is the guard. It hides the element and neutralizes `clip-path` and the four transform properties, so nothing renders in a half-applied position and an entrance whose first keyframe clips or moves the element away cannot hide it from the viewport observer that starts the animation. The `!important` flags are deliberate: without them an author stylesheet or an inline style could re-apply a transform and defeat the guard. They are expected in DevTools and are not a bug.

The second rule carries the animation custom properties and stops applying once the animation reports `done`, so a finished entrance leaves no animation shorthand behind.

By default both rules sit inside `@media (prefers-reduced-motion: no-preference)`. Under `reduce` a collapsed entrance keeps only the guard: the element stays hidden until it enters the viewport, then appears in its end state at once. An effect whose `reducedMotionPolicy` is `'ignore'` gets both rules with no media query. See [Reduced motion](understanding-conditions.md#reduced).

### `data-interact-enter`

`data-interact-enter` is written by the runtime and read by the generated CSS. It is **read-only for authors** — never set it in your markup or your own JavaScript.

::: columns name desc desc

| Value | Set when | Consequence |
| --- | --- | --- |
| *(absent)* | Initial state, before the animation plays. | Both rules apply — the element is hidden and the animation is staged. |
| `start` | The runtime plays the animation. | The hide rule stops matching, so the element becomes visible and animates. |
| `done` | The animation finishes, or a CSS-driven animation is aborted. | Both rules stop matching. A CSS entrance returns to the element’s resting styles. |

It is not exclusive to `viewEnter`. Event-triggered time effects with `triggerType: 'repeat'` or `'once'` also clear the attribute each time they replay and re-set it to `done` when the animation finishes or aborts — clearing it is what re-arms the animation custom properties in the second rule so a CSS animation can run again.

### When FOUC prevention does not apply

The guard rules are emitted only when all three of these hold:

- the trigger is `viewEnter`,
- the effect's `triggerType` is `once` (the default), and
- the effect targets the same element the interaction is keyed to.

Everything else — `repeat`, `alternate`, `state`, and any `viewEnter` effect that animates a different element — gets no guard rule, and the target renders in its natural state until the animation runs.

If that first frame would be visibly wrong, apply the starting keyframe yourself and set `fill: 'both'` so the animation holds both ends of the range:

```html
<div data-interact-key="card">
  <div data-interact-key="card-content" style="opacity: 0">…</div>
</div>
```

```ts
// inside interactions[]
{
  key: 'card',
  trigger: 'viewEnter',
  effects: [
    {
      duration: 600,
      fill: 'both',
      key: 'card-content',
      triggerType: 'repeat',
      keyframeEffect: {
        name: 'fadeIn',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
      },
    },
  ],
}
```

> [!RESULT]
> **Result:** the card content is transparent from first paint, fades in each time it scrolls into view, and stays transparent between repeats instead of flashing to full opacity.

> [!NOTE]
> **Note:** Scroll-driven effects (`viewProgress`) need no FOUC handling. Their progress is bound to scroll position, so the first painted frame is already the correct one.

> [!NOTE]
> **Note:** A named view timeline is visible only to its source element and that element's descendants. When a `viewProgress` effect targets some other element — a sibling of the source, for example — `generate()` also lists the timeline in a `:root { timeline-scope: … }` rule, so the target can bind to it.

> [!NOTE]
> **Note:** `generate()` covers the whole config, not just entrance triggers. Always embed its output, even on a page that only uses `hover` and `click`.

## Static API reference {#api}

Each `Interact.create(config)` call returns an Interact instance. Keep a reference if you need to dynamically bind elements, or to destroy that instance later.

| Member | Type | Default | Description |
| --- | --- | --- | --- |
| `Interact.create(config, options?)` | `Interact` | — | Initializes a runtime for the config and returns the instance. Multiple configs create separate instances. |
| `Interact.registerEffects(effects)` | `void` | — | Registers `namedEffect` presets into the effects registry. Call before `generate()` and `create()` when using named effects. Register `CustomMouse` for custom pointer effects. |
| `Interact.setup(options)` | `void` | — | Sets global defaults for `viewProgress`, `pointerMove`, `viewEnter` and reduced motion, and toggles the accessible trigger upgrades. Call before `create()`. |
| `Interact.use(name, plugin, options?)` | `void` | — | Registers a plugin under `name`, invoked for a matching `$<name>` config field. Call before `create()`. `options.defer` holds it back until `Interact.ready()`. |
| `Interact.ready(name, key?)` | `void` | — | Releases a plugin `defer` name — for every element, or only for `key` — and applies what was deferred on it. See [Deferring plugins](plugins.md#defer). |
| `Interact.getPlugin(name)` | `InteractPlugin \| undefined` | — | Returns the plugin registered under `name`. |
| `Interact.getPluginsNames()` | `Set<string>` | — | Returns the names of all registered plugins. |
| `Interact.getRegisteredEffect(name)` | `EffectModule \| null` | — | Returns the preset registered under `name` through `registerEffects()`. |
| `Interact.destroy()` | `void` | — | Tears down **all** instances (e.g. on full page navigation). |
| `instance.destroy(options?)` | `void` | — | Tears down a single instance created by `Interact.create()`. Pass `{ clearCache: true }` to also remove the instance's element controllers from Interact's shared cache. |
| `Interact.forceReducedMotion` | `boolean` | false | Apply the reduced-motion outcome of every effect's `reducedMotionPolicy` regardless of the OS setting. Set it through `Interact.setup()`. |
| `Interact.reducedMotionPolicy` | `ReducedMotionPolicy` | 'collapse' | What effects do for users who prefer reduced motion, unless an effect, sequence or interaction sets its own. Set it through `Interact.setup()`. See [Reduced motion](understanding-conditions.md#reduced). |
| `Interact.allowA11yTriggers` | `boolean` | true | Upgrades `hover` to `interest` and `click` to `activate` when triggers are bound. See below. |

### `Interact.create(config, options)`

```ts
const instance = Interact.create(config, { useCustomElement: true });
```

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `config` | `InteractConfig` | — | The config to run. |
| `options.useCustomElement` | `boolean` | entry-point driven | Selects custom-element mode. Must match the `useFirstChild` value passed to `generate()`. |
| `options.configIndex` | `number` | — | This config's index when several configs are on the same page. Must match the `configIndex` passed to `generate()` for the same config. See [Several configs on one page](#config-index). |
| `options.reducedMotionPolicy` | `ReducedMotionPolicy` | from `setup()` | Overrides the `Interact.setup()` policy for this instance. Pass the same value to `generate()`. |
| `options.forceReducedMotion` | `boolean` | from `setup()` | Overrides the `Interact.setup()` flag for this instance. Pass the same value to `generate()`. |

`useCustomElement` defaults to `true` when the `@wix/interact/web` entry point has been imported — importing it is what registers `<interact-element>` — and `false` otherwise. Pass it explicitly only when you import the web entry point but do not wrap your markup in `<interact-element>`.

> [!NOTE]
> **Note:** `Interact.create()` is a no-op where there is no `window` (server rendering) or no `window.customElements`. Generating CSS on the server and creating the runtime in the browser is the intended split.

### `Interact.setup(options)`

Configure global defaults before creating any instances:

```ts
Interact.setup({
  viewEnter: { threshold: 0.25, inset: '10%' },
  scrollOptionsGetter: () => ({
    /* … */
  }),
  pointerOptionsGetter: () => ({
    /* … */
  }),
  allowA11yTriggers: true,
  reducedMotionPolicy: 'collapse',
  forceReducedMotion: false,
});
```

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `viewEnter` | `Partial<ViewEnterParams>` | {} | Default `threshold`, `inset` and `useSafeViewEnter` for every `viewEnter` trigger. |
| `scrollOptionsGetter` | `() => Partial<scrollConfig>` | — | Returns options merged into every scroll controller Interact creates for `viewProgress`. |
| `pointerOptionsGetter` | `() => Partial<PointerConfig>` | — | Returns options merged into every pointer controller Interact creates for `pointerMove`. |
| `allowA11yTriggers` | `boolean` | true | Toggles the accessible trigger upgrades described below. |
| `reducedMotionPolicy` | `ReducedMotionPolicy` | 'collapse' | What effects do for users who prefer reduced motion, unless an effect, sequence or interaction sets its own: `'collapse'`, `'ignore'`, `'cancel'` or an effect id. See [Reduced motion](understanding-conditions.md#reduced). |
| `forceReducedMotion` | `boolean` | false | Apply the reduced-motion outcome of every effect regardless of the OS setting. |

The two getters are called each time Interact builds a scroll or pointer controller, and their result is spread last — so they also override Interact's own defaults, such as the scroll root. Use them for global smoothing, velocity or a custom scroll root. The full option lists belong to the underlying `fizban` (scroll) and `kuliso` (pointer) controllers; see the [@wix/motion package](https://github.com/wix/interact/tree/master/packages/motion) for how Interact drives them.

> [!WARNING]
> `Interact.setup()` **replaces**, it does not merge. Every key you pass overwrites the previous value for that key outright — a second call with `{ viewEnter: { inset: '10%' } }` discards a `threshold` set by the first call, and a second `scrollOptionsGetter` replaces the earlier getter. Keys you omit are left untouched. Pass the complete set of defaults in a single call.

`generate()` reads the two reduced-motion defaults at the moment it runs, so call `Interact.setup()` before generating — or pass the same values to `generate()` directly — to keep the CSS and the runtime in agreement.

Per-effect `params` still win: a `viewEnter` trigger that declares its own `threshold` overrides the global default for that trigger only.

### Accessible trigger upgrades `(allowA11yTriggers)`

`hover` and `click` are pointer-only. With `Interact.allowA11yTriggers` left at its default `true`, Interact substitutes the accessible variant when it binds those triggers:

::: columns name name desc

| Declared trigger | Bound as | Listens to |
| --- | --- | --- |
| `hover` | `interest` | `mouseenter` / `focusin` in, `mouseleave` / `focusout` out |
| `click` | `activate` | `click`, plus `keydown` filtered to Enter and Space |

The `interest` upgrade also sets `tabIndex = 0` on the source element so it can receive keyboard focus, and it ignores focus moves that stay inside the source. The `activate` upgrade does not add focusability — the source still needs to be natively focusable or carry its own `tabindex`.

Set `allowA11yTriggers: false` when the upgrade fights your own markup: for example when the source already contains a real `<button>` that handles keyboard interaction, or when adding it to the tab order would disturb a deliberately authored focus order.

> [!NOTE]
> **Note:** `allowA11yTriggers` only affects the `hover` and `click` triggers. Declaring `trigger: 'interest'` or `trigger: 'activate'` explicitly always binds the accessible behavior, regardless of the flag.

> [!WARNING]
> `allowA11yTriggers` is read when triggers are bound, so it must be set before `Interact.create()`.

### Plugins

`Interact.use(name, plugin, options?)` registers an extension that runs whenever an interaction or effect carries a matching `$<name>` field. Interact never inspects the field's value — it just routes it to the plugin.

```ts
import { Interact } from '@wix/interact';

Interact.use('splitText', (value, context) => {
  /* … */
  return () => {
    /* cleanup, run on disconnect */
  };
});
```

> [!WARNING]
> Register every plugin **before** `Interact.create()`. A `$<name>` field with no registered plugin is silently ignored.

To style plugin-owned elements before the plugin has run — which is what prevents FOUC on, say, pre-split text — pass a matching build-time generator in `generate()`'s `plugins` option. That is a separate callback from the one given to `Interact.use()`. See [Plugins](plugins.md#css) for the full contract.

In an app that hydrates server-rendered markup, a plugin that changes the DOM has to wait for hydration. Register it with `{ defer: 'hydrated' }` and call `Interact.ready('hydrated')` once hydration is done. See [Deferring plugins](plugins.md#defer).

## Browser support {#browsers}

Interact targets evergreen browsers and degrades where a platform feature is missing.

| Feature | Behavior |
| --- | --- |
| ViewTimeline (scroll-driven CSS) | Feature-detected. Where it exists, `viewProgress` runs as a native scroll-driven animation; otherwise Interact falls back to the `fizban` scroll polyfill. |
| `:state()` custom state selectors | Generated state rules list `:state(x)`, the legacy `:--x` syntax, and a `[data-interact-effect~="x"]` attribute fallback, so one rule works across all three. |
| Custom Elements | **Required.** `Interact.create()` returns without binding anything when `window.customElements` is unavailable — including during server rendering. |

Because the fallbacks live in the generated CSS and the runtime, no configuration or feature flag is needed on your side.

## Choosing an entry point {#choose}

- **Server-rendered HTML or a design tool output?** Use **web** (`<interact-element>`) — binding is automatic and works without hydration.
- **React app?** Use **react** (`<Interaction>`) — lifecycle and binding are handled for you.
- **Full control over the DOM, or a non-React framework?** Use **vanilla** — call `add()`/`remove()` at the right moments in your own lifecycle.

All three produce identical animations from the same config; pick the one that matches how you render markup.

## See also

- [Set up your first interaction](first-interaction.md)
- [The config object](config-object.md)
- [Named effects](named-effects.md)
- [What is a trigger?](what-is-a-trigger.md)
