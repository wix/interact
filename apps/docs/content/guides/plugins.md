---
pills:
  how: How it works
  register: Registering
  field: $ fields
  defer: Deferring
  css: Pre-generated CSS
  example: Example
---

# Plugins

A plugin is external code that Interact hands a piece of your configuration to. Reach for one when an effect needs DOM that does not exist yet — splitting a headline into per-character spans, wrapping content in an overlay, mounting a canvas — or when the behavior you need falls outside what triggers and effects can express. Where [customEffect](custom-effects.md) is the escape hatch *inside* an animation, a plugin is the escape hatch *around* it: it runs before the animations are wired up, so it can change the elements they will target.

Interact is a generic bridge here. It knows a plugin only by the name it was registered under, and it never inspects what the plugin does or what its configuration contains. `@wix/interact` ships no plugins and depends on no plugin package, and a plugin package (such as [@wix/splittext](https://github.com/wix/interact/tree/master/packages/splittext)) needs no dependency on `@wix/interact`.

## How it works {#how}

1. Register a callback under a name with `Interact.use()`.
2. Add a `$<name>` field to an interaction or an effect in the config.
3. When the keyed element connects, Interact calls the plugin with that field's value and a context describing where the field was found.
4. If the plugin returns a function, Interact keeps it and runs it as cleanup on teardown. A plugin may also return a promise of one — see [Async plugins](#async).

A `$` field naming a plugin that was never registered is ignored — no warning, no error.

## Registering a plugin {#register}

Register plugins before `Interact.create()`. Elements can connect as soon as the configuration is created, and only the plugins present in the registry at that moment run.

```ts
import { Interact } from '@wix/interact';

Interact.use('myPlugin', (value, context) => {
  // `value` is whatever the config put in the `$myPlugin` field
  // `context` describes where it was found
  // return an optional cleanup function, or a promise of one
});
```

| Member | Description |
| --- | --- |
| `Interact.use(name, plugin, options?)` | Registers `plugin` under `name`. Registering the same name again replaces the previous plugin. `options.defer` names what the plugin waits for — see [Deferring plugins](#defer). `options.schema` describes the `$<name>` value — see [Value schemas](#schema). |
| `Interact.ready(name, key?)` | Releases a `defer` name — for every element, or only for the element keyed `key` — and applies everything that was deferred on it. |
| `Interact.getPlugin(name)` | Returns the plugin registered under `name`, or `undefined`. |
| `Interact.getPluginSchema(name)` | Returns the JSON Schema of the `$<name>` value — `options.schema`, else the plugin's own `schema` — or `undefined`. |
| `Interact.getPluginsNames()` | Returns a `Set` of every registered plugin name. |

The registry is static and shared: the same members exist on the `Interact` class exported from `@wix/interact`, `@wix/interact/web`, and `@wix/interact/react`, and a plugin registered through one entry point is visible to all of them.

## The $<name> field {#field}

Plugin configuration lives in fields whose names start with `$`. The rest of the field name is the registered plugin name, so `$splitText` routes to the plugin registered as `splitText`. JavaScript and TypeScript allow the unquoted key `$splitText`. JSON requires double quotes around every key, including `"$splitText"`.

The value is opaque. Interact passes it through untouched, so it can be any shape the plugin understands.

A `$` field is valid on an **interaction** and on an **effect**, and its placement decides which element the plugin acts on:

::: columns name text text default

| Placement | context.root | context.key | context.scope |
| --- | --- | --- | --- |
| On an interaction | The interaction's keyed element. | The interaction's key. | `'interaction'` |
| On an effect | The effect's target keyed element. | The effect's key, or the interaction's key when the effect has none. | `'effect'` |

```ts
// inside interactions[]
{
  key: 'hero',
  trigger: 'viewEnter',
  $myPlugin: { any: 'value' },
  effects: [{
    duration: 400,
    fill: 'backwards',
    keyframeEffect: { name: 'fade-in', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  }],
}
```

> [!WARNING]
> Plugin fields are recognized on interactions and effects only. A `$` field on a sequence or at the top level of the config is never routed to a plugin, and [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) rejects it.

### Typing plugin fields

`$` fields are typed through declaration merging on the `InteractPluginConfigMap` interface, keyed by the **unprefixed** plugin name. Interact ships it empty, and your app is usually the only place that knows about both packages:

```ts
declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    myPlugin: { any: string };
  }
}
// `$myPlugin` is now typed as `{ any: string }` on interactions and effects
```

Fields for plugins you have not declared stay legal — any other `$`-prefixed key is accepted with an unknown value.

### Value schemas {#schema}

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

Interact never reads the schema. It is kept for [@wix/interact-validate](#validation) and `Interact.getPluginSchema(name)`. Use the keywords that zod's `z.fromJSONSchema` supports: conditional keywords (`if` / `then` / `else`) are not supported, `minItems` / `maxItems` apply only next to `items`, and `required` only to keys listed in `properties`. Prefer one object with `additionalProperties: false` to `allOf`, where unknown properties go unreported. Give fields a `description`: the validator returns it as the `hint` of an invalid value. Shipped plugins carry theirs: `splitTextPlugin.schema` (`@wix/splittext/plugin`) and `canvasPlugin.schema` (`@wix/interact-canvas`).

## When plugins run {#when}

Plugins run at connect time, **before** Interact resolves the effect targets. DOM that a plugin creates is therefore already in place when an effect's `selector` runs, which is what lets an effect animate elements that only the plugin knows how to produce.

Two further rules:

- Each distinct plugin value is applied at most once per connect, even when several triggers on the same element carry it. Values are told apart by identity, so make plugin values objects.
- A `$` field on an interaction runs only while that interaction's [conditions](understanding-conditions.md) match, so a plugin scoped to a media condition does not run outside it.

### Async plugins {#async}

A plugin that prepares the DOM asynchronously — after a font or a module has loaded, for example — can return a promise, optionally resolving to its cleanup:

```ts
Interact.use('myPlugin', async (value, { root }) => {
  await document.fonts.ready;
  const undo = prepare(root, value);
  return undo;
});
```

Until the promise settles, Interact holds back the whole interaction that carries the field — its effects and its sequences — and attaches it once the plugin's DOM is in place, so selectors never resolve against unprepared markup. Every other interaction is applied immediately.

- The plugin starts only once its element is connected, and runs once per connect: other resolution passes wait for the same promise instead of calling the plugin again.
- A primitive value such as `$fonts: true` has no identity to wait on, so it is not awaited and holds nothing back. Use an object.
- If the element disconnects, or reconnects after a media-query change, while the promise is pending, the resolved cleanup runs right away and nothing is applied for the stale connection.
- A rejected promise is logged with `console.error`, and the held-back parts are applied without the plugin.

A `viewEnter` entrance or an `animationEnd` chain that fires while its interaction is held back is not lost — see [what is replayed](#defer-replay).

## Teardown {#teardown}

A plugin that changes the DOM should return a cleanup function that undoes the change:

```ts
Interact.use('overlay', (value, { root }) => {
  const el = document.createElement('div');
  el.className = 'overlay';
  root.appendChild(el);

  return () => el.remove();
});
```

Interact runs the stored cleanups when:

- the keyed element disconnects,
- `Interact.destroy()` tears everything down,
- the element reconnects after a media-query change — the cleanup runs on the way out, and the plugin runs again on the way back in.

Cleanups run after Interact has torn down the animations that were attached to the (possibly plugin-generated) elements. Each cleanup is called in isolation: one that throws is logged to the console, and the remaining cleanups still run.

> [!WARNING]
> The cleanup must fully undo the plugin's work. Because a media-query change re-runs the plugin on reconnect, anything left behind is applied twice.

## Deferring plugins {#defer}

A plugin that changes the DOM can collide with a framework that owns it. React, for example, hydrates server-rendered markup and expects to find it unchanged. If a plugin such as `@wix/splittext` runs first — `<interact-element>` connects while the HTML is still being parsed — hydration can wipe its work and leave the animations bound to detached elements.

Pass `defer` to `Interact.use()` to hold a plugin back, and release it with `Interact.ready()`:

```ts
Interact.use('splitText', splitTextPlugin, { defer: 'hydrated' });
Interact.create(config);

// React client root — effects run after the hydration commit
useEffect(() => Interact.ready('hydrated'), []);
```

The name is yours to choose; it stands for whatever event the plugin has to wait for. While it is unreleased, the plugin does not run, and neither does the interaction that carries its `$` field — wherever the field sits: on the interaction, on one of its effects (inline or in the `effects` map), or on an effect of one of its sequences. An interaction's effects and sequences wait for each other, so they attach and play together. Everything else in the config is applied immediately, and once the name is released the deferred parts are applied exactly as they would have been on connect.

| Call | Description |
| --- | --- |
| `Interact.ready(name)` | Releases `name` for every element. |
| `Interact.ready(name, key)` | Releases `name` for the element keyed `key` only — for pages that hydrate in parts, such as Suspense boundaries. |

`defer` also accepts several names, and the plugin stays deferred until all of them are released. Splitting text into lines measures it, so that mode should wait for fonts as well:

```ts
Interact.use('splitText', splitTextPlugin, { defer: ['hydrated', 'fonts'] });
document.fonts.ready.then(() => Interact.ready('fonts'));
```

- A release lasts until `Interact.destroy()`. An element that connects after a name was released is not deferred on it.
- Pre-generated CSS keeps applying while deferred: content hidden by a plugin's style generator (`hideUntilReady`) or by the entrance [FOUC rules](../getting-started/html-integration.md#fouc) stays hidden until the name is released.

### What is replayed {#defer-replay}

Holding an interaction back — deferred, or waiting on an [async plugin](#async) — does not lose the two triggers that fire on their own:

- **`viewEnter`** — Interact keeps observing the source. If it entered the viewport in the meantime, a `once` entrance plays as soon as the trigger attaches, even if the element has already scrolled back out. The `repeat`, `alternate` and `state` types pick up the element's current visibility when they attach.
- **`animationEnd`** — Interact records the source's `animationend` events. If one matches the trigger's `effectId`, the chained effect plays once when the trigger attaches, however many matched.

Other triggers are not replayed: a `click` or `hover` that happens while the interaction is held back is ignored.

> [!NOTE]
> **Note:** When an interaction finds its sources through its own `selector` or `listContainer`, it attaches to the sources that exist once the plugin is done. An `animationend` is recorded for sources the plugin creates as well. A `viewEnter` entry is replayed only for sources that existed before the plugin ran and that the plugin kept; a source the plugin creates or replaces is observed from the moment the trigger attaches, so its entrance plays then if it is in view, or the next time it enters the viewport.

## Pre-generating plugin CSS {#css}

A runtime plugin can only touch the DOM once JavaScript has loaded. To style the element *before* that — typically to hide content the plugin is about to replace, avoiding a flash of unstyled content (FOUC) — a plugin also supplies a build-time style generator. This is a **second, separate callback**, passed to `generate()` rather than to `Interact.use()`.

```ts {partial}
import { generate } from '@wix/interact/web';

const css = generate(config, {
  useFirstChild: true,
  plugins: { myPlugin: myPluginStyle },
});
```

`generate()`'s second argument is a `GenerateOptions` bag (it still accepts a bare boolean as the legacy `useFirstChild` form). These are the two options a plugin setup needs; [HTML integration](../getting-started/html-integration.md#generate) lists the rest:

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `useFirstChild` | `boolean` | true | Whether to target the keyed element's first child. `true` for the web entry point; `false` for the vanilla and React integrations. |
| `plugins` | `InteractPluginStyles` | none | Map of plugin name to style generator. `InteractPluginStyles` is `Record<string, InteractPluginStyleGenerator>`. |

A style generator receives the same opaque value as the runtime plugin, plus a DOM-free context, and returns partial CSS rules:

```ts
type InteractPluginStyleGenerator = (
  value: unknown,
  context: {
    key: string;
    scope: 'interaction' | 'effect';
    config: Record<string, unknown>;
  },
) => {
  declarations: { name: string; value: string | number }[];
  selectorSuffix?: string;
}[];
```

Each returned rule is emitted as `[data-interact-key="<key>"]<selectorSuffix> { … }`, with `declarations` written out as CSS property/value pairs. If the interaction or effect carries media conditions, the rule is wrapped in the matching `@media` query.

> [!NOTE]
> **Note:** `generate()` never inspects a `$` field's value — it only routes it to the matching generator and appends whatever comes back. A `$` field with no matching entry in `plugins` is skipped, and calling `generate()` without the `plugins` option emits no plugin CSS at all.

The usual pairing is for the build-time rule to hide the element until a marker attribute appears, and for the runtime plugin to set that attribute once it has finished.

## Validation {#validation}

[@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) accepts a `$`-prefixed key as plugin configuration. This is the only unknown key it accepts on an interaction or an effect. Every other unrecognized key is reported as `SCHEMA_UNRECOGNIZED_KEYS`, so typos are still caught, including a plugin field that lost its `$`. The prefix must be followed by a name: a key of just `$` is not a plugin field.

The validator has no knowledge of any plugin. It checks a `$<name>` value against the [schema](#schema) of the plugin registered under `<name>`, so **register plugins with `Interact.use()` before validating**:

- A value that does not match the schema is an error (`PLUGIN_INVALID_VALUE`). A property the schema does not declare is a warning (`PLUGIN_UNKNOWN_PROPERTY`).
- A `$<name>` field with no registered plugin is reported as info (`PLUGIN_NOT_REGISTERED`), and a registered plugin without a schema is not checked.

To validate a `$splitText` value on its own, outside a config, use the dedicated `@wix/interact-validate/splittext` entry point — `validateSplitTextPluginConfig()`, or the `SplitTextPluginConfigSchema` zod schema to embed in your own.

## Example: splitting a headline and staggering its characters {#example}

[@wix/splittext](https://github.com/wix/interact/tree/master/packages/splittext) splits an element's text into `<span>` wrappers — `.split-c` for characters, `.split-w` for words, `.split-l` for lines, `.split-s` for sentences. Those spans do not exist in the markup, so nothing can target them until the split has run; the plugin ordering guarantee is what makes the pattern work.

Do not hand-roll the adapter. `@wix/splittext/plugin` ships both callbacks — `splitTextPlugin` for the runtime and `splitTextStyle` for build-time CSS — already paired on a `data-splittext-ready` marker.

```ts Config
const config: InteractConfig = {
  effects: {
    'char-rise': {
      keyframeEffect: {
        name: 'char-rise',
        keyframes: [
          { opacity: 0, transform: 'translateY(0.4em)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
      duration: 400,
      easing: 'ease-out',
      fill: 'backwards',
    },
  },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      // split `.title` into characters before the sequence resolves its targets
      $splitText: { container: '.title', type: 'chars', hideUntilReady: true },
      sequences: [
        {
          offset: 30,
          offsetEasing: 'quadIn',
          // stagger the generated character spans
          effects: [{ effectId: 'char-rise', selector: '.split-c' }],
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="hero">
  <section class="hero">
    <h1 class="title">Motion, made declarative</h1>
    <p class="subtitle">Describe the interaction; the library runs the animation.</p>
  </section>
</interact-element>
```

```ts Setup {partial}
import { Interact, generate } from '@wix/interact/web';
import { splitTextPlugin, splitTextStyle } from '@wix/splittext/plugin';

Interact.use('splitText', splitTextPlugin);
// In an app that hydrates this markup, also pass { defer: 'hydrated' } — see Deferring plugins

// At build or server-render time — inject the result into <head>
const css = generate(config, {
  useFirstChild: true,
  plugins: { splitText: splitTextStyle },
});

Interact.create(config);
```

```ts Types
// Type the $splitText field once, in the single module that imports both packages.
import type { SplitTextPluginConfig } from '@wix/splittext/plugin';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    splitText: SplitTextPluginConfig;
  }
}
```

> [!RESULT]
> **Result:** On first paint the headline is invisible, because `hideUntilReady` made `splitTextStyle` emit `[data-interact-key="hero"] .title:not([data-splittext-ready]) { visibility: hidden; }` into the pre-generated CSS. As soon as the hero element connects, the plugin rewrites the headline into one `.split-c` span per character and marks the container ready, so the headline is revealed — now composed of one span per character — and the sequence has real elements to bind to. When the hero scrolls into view, each character fades and lifts into place 30 ms after the one before it, with the stagger interval eased by `quadIn`. If the element is later removed, the plugin's cleanup reverts the split and restores the original text.

## See also

- [Custom effects](custom-effects.md)
- [The config object](config-object.md)
- [HTML integration: preventing FOUC](../getting-started/html-integration.md#fouc)
- [@wix/splittext](https://github.com/wix/interact/tree/master/packages/splittext)
- [@wix/interact-canvas](https://github.com/wix/interact/tree/master/packages/interact-canvas)
- [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate)
