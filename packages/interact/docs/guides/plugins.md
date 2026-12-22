# Plugins

`@wix/interact` can route parts of your config to **plugins** — external code registered at runtime. Interact acts purely as a bridge: it knows a plugin's _name_, and when an interaction or effect carries a field named `$<name>` it hands that field's value to the plugin. Interact never knows what the plugin does.

This keeps Interact free of any plugin-specific code, and keeps plugins (like [`@wix/splittext`](https://www.npmjs.com/package/@wix/splittext)) free of any dependency on Interact. A plugin package can still ship its own adapter — `@wix/splittext/plugin` does — by typing it _structurally_ against the contract below rather than importing `@wix/interact`. Your app then only supplies the type glue.

## How it works

1. Register a plugin by name, before `Interact.create()`:

   ```ts
   import { Interact } from '@wix/interact';

   Interact.use('myPlugin', (value, context) => {
     // `value` is whatever the config put in the `$myPlugin` field
     // `context` describes where it was found (see below)
     // return an optional cleanup function
   });
   ```

2. Reference it with a `$`-prefixed field on an **interaction** or an **effect**:

   ```ts
   Interact.create({
     interactions: [
       {
         key: 'hero',
         trigger: 'viewEnter',
         $myPlugin: { any: 'value' },
         effects: [{ effectId: 'fade-in' }],
       },
     ],
   });
   ```

When the `hero` element connects, Interact sees the `$myPlugin` field, looks up the `myPlugin` plugin, and calls it with `{ any: 'value' }`. Plugins run **before** target resolution, so any DOM a plugin creates is visible to the `selector` / `listContainer` queries that follow.

If a `$`-prefixed field names a plugin that was never registered, Interact ignores it.

> **Why the `$` prefix?** It marks a field as plugin config unambiguously (no clash with real config fields), it's a valid unquoted key in JS/TS and valid JSON, and it lets `@wix/interact-validate` accept plugin fields (via `catchall`) while still flagging genuinely-unknown keys.

## The plugin contract

```ts
type InteractPlugin = (
  value: unknown,
  context: {
    root: HTMLElement; // the interaction's (or effect target's) root element
    key: string; // the interaction/effect key
    scope: 'interaction' | 'effect';
    config: Record<string, unknown>; // the interaction/effect object the field was on
  },
) => void | (() => void) | PromiseLike<void | (() => void)>; // optionally return a cleanup function, or a promise of one
```

- Plugins run at **connect** time (when the element enters the DOM / is added).
- A plugin may be **async** — see [Async plugins](#async-plugins).
- A returned **cleanup** runs on disconnect, on teardown (`Interact.destroy()`), and when an interaction re-connects after a media-query change — so plugins can fully undo their work.
- Each distinct plugin value is applied **once per connect**, even if referenced by multiple triggers on the same element. That dedup relies on the value's identity, so plugin values should be objects.

### Async plugins

A plugin that prepares the DOM asynchronously (e.g. after loading a font or a module) can return a promise, optionally resolving to its cleanup:

```ts
Interact.use('myPlugin', async (value, { root }) => {
  await document.fonts.ready;
  const undo = prepare(root, value);
  return undo;
});
```

Until the promise settles, Interact holds back the interaction that carries the field — exactly what [deferring](#deferring-plugins) holds back — and applies it once the plugin's DOM is in place, so selectors never resolve against unprepared markup. Other interactions are applied immediately.

- An async plugin starts only once its element is connected, so an effect whose target connects after its siblings were attached is held back on its own.

- The plugin runs once per connect: other resolution passes wait for the same promise instead of calling it again. Like the dedup, this relies on the value's identity: a primitive value (e.g. `$fonts: true`) is not awaited, so it holds nothing back.
- If the element disconnects (or re-connects after a media-query change) while the promise is pending, the resolved cleanup runs right away and nothing is applied for the stale connection.
- A rejected promise is logged with `console.error`, and the held-back parts are applied without the plugin.

### Plugin value schemas

A plugin can describe the value of its `$<name>` field with a **JSON Schema** (plain data), the way a registered effect describes its `namedEffect` params with `schema`. Attach it to the plugin, or pass it when registering:

```ts
const myPlugin = Object.assign((value, { root }) => prepare(root, value), {
  schema: {
    type: 'object',
    required: ['container'],
    additionalProperties: false,
    properties: { container: { type: 'string', minLength: 1 } },
  },
});

Interact.use('myPlugin', myPlugin);
// or, for a plugin without its own schema:
Interact.use('myPlugin', prepare, { schema: mySchema });
```

Interact never reads the schema — it is kept for `@wix/interact-validate` (see [Validation](#validation)) and `Interact.getPluginSchema(name)`. Use the keywords `zod`'s `z.fromJSONSchema` supports: conditional keywords (`if` / `then` / `else`) are not supported, `minItems` / `maxItems` apply only next to `items`, and `required` only to keys listed in `properties`. Prefer one object with `additionalProperties: false` to `allOf`, where unknown properties go unreported. Give fields a `description`: the validator returns it as the `hint` of an invalid value. Shipped plugins carry theirs: `splitTextPlugin.schema` (`@wix/splittext/plugin`) and `canvasPlugin.schema` (`@wix/interact-canvas`).

### Type-safe config (optional)

Augment `InteractPluginConfigMap` — keyed by the **unprefixed** plugin name — so the `$<name>` field is type-checked:

```ts
declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    myPlugin: { any: string };
  }
}
// now `$myPlugin` is typed as `{ any: string }` on interactions and effects
```

## Example: `@wix/splittext`

`@wix/splittext` splits an element's text into `<span>` wrappers (`.split-c` for chars, `.split-w` for words, `.split-l` for lines, `.split-s` for sentences). You don't need to write the adapter — it ships from the `@wix/splittext/plugin` entry point, written against the contract above _structurally_ so `@wix/splittext` keeps no dependency on `@wix/interact`. Register it, then target the generated spans with a normal `selector`:

```ts
// splitTextTypes.ts — the ONLY module that needs both packages, and only for types
import type { SplitTextPluginConfig } from '@wix/splittext/plugin';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    splitText: SplitTextPluginConfig;
  }
}
```

```ts
import { Interact } from '@wix/interact';
import { splitTextPlugin } from '@wix/splittext/plugin';

Interact.use('splitText', splitTextPlugin);

Interact.create({
  effects: {
    'char-fade-up': { namedEffect: { type: 'FadeIn' }, duration: 400 },
  },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      // split `.title` into characters before the sequence resolves
      $splitText: { container: '.title', type: 'chars' },
      sequences: [
        {
          offset: 30,
          offsetEasing: 'quadIn',
          // stagger the generated char spans
          effects: [{ effectId: 'char-fade-up', selector: '.split-c' }],
        },
      ],
    },
  ],
});
```

### Effect-level (cross-element) splitting

A `$`-prefixed field can also sit on an individual effect, using that effect's **target** element as the root — useful for splitting a different element inside a multi-effect sequence:

```ts
{
  key: 'cta',
  trigger: 'click',
  sequences: [
    {
      offset: 60,
      effects: [
        {
          key: 'heading',
          $splitText: { container: '.heading-text', type: 'chars' },
          selector: '.split-c',
          effectId: 'scatter',
        },
        { key: 'subtitle', effectId: 'fade-out' },
      ],
    },
  ],
}
```

## Example: `@wix/interact-canvas`

`@wix/interact-canvas` uses a `$canvas` field to put canvas and WebGL scenes on the page, and an
async form of the same field to hold effects until a scene is ready:

```ts
import { canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';

registerCanvasEffects({ ripple });
Interact.use('canvas', canvasPlugin);

Interact.create({
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      $canvas: { sceneId: 'hero', effect: 'ripple', container: '.media' },
      effects: [
        {
          sceneId: 'hero',
          duration: 1200,
          fill: 'both',
          customEffect: { reveal: [0, 1] },
          $canvas: { sceneId: 'hero' },
        },
      ],
    },
  ],
});
```

It has no SSR half: canvas scenes are drawn at runtime only. See the
[package README](../../../interact-canvas/README.md).

## Deferring plugins

Plugins that change the DOM can conflict with frameworks that own it. React, for example, hydrates server-rendered markup and expects it unchanged. If a plugin like `@wix/splittext` runs first (e.g. from `<interact-element>`'s `connectedCallback`, which fires while the HTML is parsed), hydration can wipe its changes, leaving animations bound to detached elements.

Pass `defer` to `Interact.use()` to hold a plugin back until you release it with `Interact.ready()`:

```ts
Interact.use('splitText', splitTextPlugin, { defer: 'hydrated' });
Interact.create(config);

// React client root: effects run after the hydration commit
useEffect(() => Interact.ready('hydrated'), []);
```

While a plugin is deferred, Interact also defers everything that may resolve against the DOM the plugin creates:

| Where the `$<name>` field sits                                                    | What is deferred                                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------ |
| On an interaction                                                                 | The whole interaction: its effects and sequences |
| On an effect in `effects` (or in its definition under the config's `effects` map) | The whole interaction: its effects and sequences |
| On any effect of a sequence                                                       | The whole interaction: its effects and sequences |

An interaction's effects and sequences wait for each other, so they attach (and play) together — whatever plugin holds one of them back, and even if its target is a different element, connected or not. Releasing only that element's key (`Interact.ready(name, key)`) attaches all of them.

Everything else in the config is applied immediately, as usual. Once released, deferred parts are applied exactly as they would have been on connect.

A `viewEnter` entrance is not lost while deferred (or while an [async plugin](#async-plugins) is pending): Interact keeps observing the source element, and if it entered the viewport meanwhile, a `once` entrance plays as soon as its trigger attaches — even if the element has already scrolled out of view. Likewise, an `animationEnd` chain is not broken: Interact records the source's `animationend` events meanwhile, and if one of them matches the trigger's `effectId`, its effect plays as soon as the trigger attaches (once, however many matched). This holds even for an interaction-level field on an interaction whose sources come from its own `selector` / `listContainer` — the interaction still attaches once the plugin is done, to the sources it finds then. Its `animationend` events are recorded for sources the plugin creates too; a `viewEnter` entry, though, only for sources that already existed before the plugin ran and that it kept — one it creates or replaces cannot be observed before it exists, so its entrance plays when it next enters the viewport. Other triggers (`click`, `hover`, …) are not replayed: events fired while held back are ignored. Repeating `viewEnter` types (`alternate`, `repeat`, `state`) pick up the element's current visibility when they attach.

- `Interact.ready(name, key)` releases a name for a single element only — useful when parts of the page hydrate separately (e.g. Suspense boundaries).
- `defer` accepts several names; the plugin stays deferred until all are released. A name can stand for any event, not just hydration — for example, `@wix/splittext`'s `lines` mode measures text, so it should wait for fonts:

  ```ts
  Interact.use('splitText', splitTextPlugin, { defer: ['hydrated', 'fonts'] });
  document.fonts.ready.then(() => Interact.ready('fonts'));
  ```

- Elements that connect after a name was released are not deferred on it. Released names are reset by `Interact.destroy()`.
- SSR styles keep applying while deferred: content hidden by a plugin's style generator (e.g. `hideUntilReady`) or by entrance FOUC-prevention CSS stays hidden until the name is released.

## SSR styling (FOUC prevention)

A plugin often needs initial CSS _before_ it runs — e.g. hiding the un-split text so an entrance animation doesn't flash the raw content. That's a build-time concern, so it lives in [`generate()`](../api/functions.md#generateconfig-options), not in the runtime `use()` callback.

Pass a **second, separate callback per plugin** in the `plugins` option of `generate()`'s options bag — `generate(config, { useFirstChild, plugins })`. For every `$<name>` field, `generate()` calls the matching generator with the field's (opaque) value and a context, and appends the returned CSS. Like `create()`, `generate()` never looks inside the value — the plugin decides what to emit (and defines its own selectors under `selectorSuffix`).

```ts
type InteractPluginStyleGenerator = (
  value: unknown,
  context: {
    key: string;
    scope: 'interaction' | 'effect';
    config: Record<string, unknown>;
  },
) => { declarations: { name: string; value: string | number }[]; selectorSuffix?: string }[];
```

`selectorSuffix` is concatenated to the base selector (`[data-interact-key="<key>"]`), to refine the target for the styling.

### SplitText example — hide until split

`@wix/splittext/plugin` ships this pairing ready-made: `splitTextStyle` is the SSR counterpart to `splitTextPlugin`, and the two agree on a `data-splittext-ready` marker. Opt in per-field with `hideUntilReady`:

```ts
import { generate } from '@wix/interact';
import { splitTextStyle } from '@wix/splittext/plugin';

const config = {
  effects: { 'char-fade-up': { namedEffect: { type: 'FadeIn' }, duration: 400 } },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      $splitText: { container: '.title', type: 'chars', hideUntilReady: true },
      sequences: [{ offset: 30, effects: [{ effectId: 'char-fade-up', selector: '.split-c' }] }],
    },
  ],
};

// Embed this CSS in <head> at build/SSR time.
const css = generate(config, { plugins: { splitText: splitTextStyle } });
// → `[data-interact-key="hero"] .title:not([data-splittext-ready]) { visibility: hidden; }`
```

On first paint the container is hidden; once the runtime plugin splits it and sets `data-splittext-ready`, the hide rule stops matching and the (individually-hidden) spans take over their entrance animation — no flash of un-split text. Without `hideUntilReady`, `splitTextStyle` emits nothing.

> Plugin styles are emitted verbatim and unconditionally. If a rule should be scoped to a media query or condition, have the generator build that itself (it receives the interaction/effect `config`).

## Validation

`@wix/interact-validate` accepts any `$`-prefixed field as plugin config. Non-prefixed unknown keys are still rejected, so a typo like `slector` (or forgetting the `$` on a plugin field) is caught.

The validator has no knowledge of any plugin: it validates a `$<name>` value against the [schema](#plugin-value-schemas) of the plugin registered under `<name>`, so **register plugins with `Interact.use()` before validating**:

- A value that does not match the schema is an error (`PLUGIN_INVALID_VALUE`); a property the schema does not declare is a warning (`PLUGIN_UNKNOWN_PROPERTY`).
- A `$<name>` field with no registered plugin is reported as info (`PLUGIN_NOT_REGISTERED`), and a registered plugin without a schema is not checked.

To check `$splitText` payloads on their own, outside a config, use the `@wix/interact-validate/splittext` subpath: `validateSplitTextPluginConfig()` validates a `$splitText` value and `validateSplitTextOptions()` validates standalone `SplitText` options (each has an `assertValid…` counterpart).
