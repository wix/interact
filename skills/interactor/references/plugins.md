# Plugins (@wix/interact)

Extend `@wix/interact` with external packages via `Interact.use()` and `$`-prefixed
config fields. Interact is a **generic bridge** — it matches a registered name to
a `$<name>` field and passes the value through un-inspected. It never inspects
what the plugin does.

## Model

- `@wix/interact` has **no** plugin-specific code and does **not** depend on any
  plugin package.
- A plugin package (e.g. `@wix/splittext`) does **not** depend on `@wix/interact`.
- A plugin package MAY ship a ready-made adapter (e.g. `@wix/splittext/plugin`),
  typed _structurally_ against the contract below so it stays assignable to
  `InteractPlugin` without importing Interact. **Prefer the shipped adapter over
  hand-rolling one.**
- Only the **typing** glue lives in your app — the declaration merge on
  `InteractPluginConfigMap` (see [TypeScript glue](#typescript-glue)).

---

## Registration

Register before any affected element connects. In the normal setup, call
`Interact.use()` before `Interact.create()` because `create()` may immediately
connect elements already in the document:

```ts
Interact.use('<plugin-name>', (value, context) => {
  // value:   the value of the `$<plugin-name>` field
  // context: { root, key, scope: 'interaction' | 'effect', config }
  // return:  optional cleanup () => void, run on disconnect/teardown
  //          — or a promise of one (async plugin)
});
```

- An async plugin (returning a promise) holds back the interaction carrying its
  field — same scope as deferring, below — until the promise settles. It starts
  only once its element connects, so siblings already attached by then are not
  held. It runs once per connect; a primitive value (no identity to dedup by) is
  not awaited. If the element disconnects meanwhile, the resolved cleanup runs
  right away. A rejection is logged and the held-back parts apply without the
  plugin.

- `Interact.getPlugin(name)` / `Interact.getPluginsNames()` inspect the registry;
  `Interact.getPluginSchema(name)` returns a plugin's value schema.

### Value schemas (validation)

A plugin can carry a **JSON Schema** of its `$<name>` value as `plugin.schema` —
shipped plugins do (`splitTextPlugin`, `canvasPlugin`) — or get one at
registration: `Interact.use(name, plugin, { schema })`. Interact never reads it;
`@wix/interact-validate` checks every `$<name>` value against it, the way it
checks `namedEffect` params against registered effects.

- **Register plugins before validating** (in the scratch validation script too).
  An unregistered plugin's value is not checked (`PLUGIN_NOT_REGISTERED`, info).
- A hand-rolled plugin **SHOULD** pass a schema: one object with
  `additionalProperties: false` (unknown options become `PLUGIN_UNKNOWN_PROPERTY`),
  `required`, `enum`, `anyOf`, `minimum`, `pattern`, and a `description` per field
  (returned as the `hint` of an invalid value). No `if`/`then`; no `allOf` around
  `additionalProperties: false` (unknown properties go unreported there).

```ts
Interact.use('reveal', revealPlugin, {
  schema: {
    type: 'object',
    required: ['container'],
    additionalProperties: false,
    properties: {
      container: {
        type: 'string',
        minLength: 1,
        description: 'Selector of the element to reveal.',
      },
      from: { enum: ['top', 'bottom'] },
    },
  },
});
```

### Deferring until hydration (or any event)

DOM-changing plugins conflict with frameworks that hydrate server-rendered
markup (e.g. React): hydration can wipe the plugin's changes. Pass `defer` to
hold the plugin back, then release it with `Interact.ready()`:

```ts
Interact.use('splitText', splitTextPlugin, { defer: 'hydrated' });
Interact.create(config);

// React client root — effects run after the hydration commit
useEffect(() => Interact.ready('hydrated'), []);
```

- While deferred, the plugin does not run, and neither does the interaction
  carrying its `$<name>` field — wherever the field sits (interaction, effect, or
  sequence effect). The interaction's effects and sequences wait for each other,
  even when a sibling's target is another element, connected or not, so they
  attach (and play) together; releasing only that element's key attaches all of
  them. Other interactions apply immediately.
- `Interact.ready(name, key)` releases one element; `Interact.ready(name)`
  releases all.
- `defer` may list several names; all must be released, e.g.
  `{ defer: ['hydrated', 'fonts'] }` with
  `document.fonts.ready.then(() => Interact.ready('fonts'))`.
- Elements connecting after a release are not deferred. `Interact.destroy()`
  resets released names.
- A `viewEnter` `once` entry, or a source `animationend` matching an
  `animationEnd` trigger, that happens while held back (deferred or async) is
  replayed once when the trigger attaches. That includes an interaction-level
  field on an interaction with its own `selector` / `listContainer`, which
  attaches once the plugin is done — except a `viewEnter` entry of a source the plugin itself creates
  or replaces, which plays when it next enters the viewport. `click` / `hover`
  events fired while held back are not replayed.
- Content hidden by `hideUntilReady` or entrance FOUC CSS stays hidden until the
  name is released — always call `ready()` for every name you defer on.

---

## Config placement

Add a `$<plugin-name>` field on an **interaction** or an **effect**:

```ts
{
  key: 'hero',
  trigger: 'viewEnter',
  $splitText: { /* any value */ },
  sequences: [ /* ... */ ],
}
```

### Rules

- Register the plugin before the element connects (`add()` in vanilla, mount in
  React, or `Interact.create()` in the normal web-component flow). An
  unregistered `$<name>` field is silently ignored for that connection; later
  registration does not replay it until the element reconnects.
- **MUST** prefix plugin fields with `$` (e.g. `$splitText`). A non-prefixed
  unknown key on an interaction/effect is rejected by `@wix/interact-validate`.
- Plugins run at **connect time, before target resolution** — DOM a plugin
  creates is visible to the `selector` / `listContainer` queries that follow.
- A returned cleanup runs on disconnect, on `Interact.destroy()`, and on
  media-query reconnect. Use it to fully undo the plugin's work.
- Each distinct plugin value is applied **once per connect**, even across
  several triggers on the same element — the dedupe is by **object identity** on
  the same controller. Separate inline objects run separately; primitive values
  can't be deduped (and an async plugin's primitive value isn't awaited), so use
  object values.
- `root` is the keyed controller element, before `selector` / `listContainer`
  resolution. Interaction fields use the source controller; effect fields use
  the effect target's controller.

### TypeScript glue

To type a `$<name>` field, declaration-merge `InteractPluginConfigMap` in your app —
the only place that imports both packages:

```ts
import type { SplitTextPluginConfig } from '@wix/splittext/plugin';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    splitText: SplitTextPluginConfig;
  }
}
```

---

## SSR styling (FOUC prevention)

Runtime plugins mutate the DOM only after JS loads. To style the element _before_
that (e.g. hide un-split text so an entrance animation doesn't flash), pass a
**separate** per-plugin callback in the `plugins` option of `generate()`'s
options bag:

```ts
const css = generate(config, {
  useFirstChild: true,
  plugins: {
    myPlugin: (value, _context) => {
      const { container } = value as { container: string };
      // value: the opaque `$myPlugin` value;
      // context: { key, scope: 'interaction' | 'effect', config }
      // return: { declarations: { name: string; value: number | string }[]; selectorSuffix?: string }[]
      return [
        {
          declarations: [{ name: 'visibility', value: 'hidden' }],
          selectorSuffix: ` ${container}:not([data-myplugin-ready])`,
        },
      ];
    },
  },
});
```

- If the plugin package ships its own generator, pass that instead of writing one
  — e.g. `splitTextStyle` from `@wix/splittext/plugin`.
- This is **NOT** the callback registered via `Interact.use()` — it's a
  build-time styling generator.
- `generate()` does **not** inspect the `$<name>` value (same as `create()`); it
  just routes it to the generator, which returns partial CSS rule(s) data.
- `declarations` is an array of CSS property names and values; `selectorSuffix`
  refines the target — the resulting selector is
  `[data-interact-key="${key}"]${selectorSuffix}`.
- Plugin rules attach directly to that keyed selector; `useFirstChild` does not
  add its `> :first-child` combinator to plugin rules.
- Typical pattern: the runtime plugin sets a marker attribute after applying
  (e.g. `data-splittext-ready`), and the SSR rule hides until that marker is
  present.

---

## Worked example — `@wix/splittext`

Split text into `<span>`s, then target the generated spans with a normal
`selector`. Default classes: `.split-c` (chars), `.split-w` (words), `.split-l`
(lines), `.split-s` (sentences).

**Do NOT hand-roll this adapter.** `@wix/splittext/plugin` ships both callbacks
— `splitTextPlugin` (runtime) and `splitTextStyle` (SSR) — already paired on
the `data-splittext-ready` marker.

### Installation

```bash
npm install @wix/splittext
```

`@wix/splittext` is a **separate** package — it is **not** transitive inside
`@wix/interact` (unlike `@wix/motion`). Install it only when you need per-char,
per-word, or per-line text animation.

**Browser requirement:** `Intl.Segmenter` (Chrome 87+, Safari 14.1+, Firefox 125+).
For older environments supply a polyfill via the `segmenter` option.

**CDN:** `import { splitTextPlugin, splitTextStyle } from 'https://esm.sh/@wix/splittext/plugin'`

### Canonical recipe

The two plugin halves belong to **different phases**, so don't write them as one
script. `splitTextStyle` is a build-time concern and `splitTextPlugin` is a runtime
one; the CSS generation policy in `integration-recipes.md` applies here unchanged.

The shared config:

```ts
const config = {
  effects: {
    'char-fade-up': {
      // A keyframeEffect, not a preset — see "Why not a preset here?" below.
      // `em` keeps the rise proportional to the font size, which matters on a
      // headline sized with clamp().
      keyframeEffect: {
        name: 'char-fade-up', // must be unique document-wide
        keyframes: [
          { opacity: 0, transform: 'translateY(0.4em)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
      duration: 500,
      easing: 'cubicOut',
      triggerType: 'once',
      fill: 'backwards', // required — see "Staggering split spans"
    },
  },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      // `hideUntilReady` hides the container until the split runs, preventing a FOUC.
      $splitText: { container: '.title', type: 'chars', hideUntilReady: true },
      sequences: [{ offset: 30, effects: [{ effectId: 'char-fade-up', selector: '.split-c' }] }],
    },
  ],
};
```

**Phase 1 — generation (scratch script / build step, never ships):**

```ts
import { generate } from '@wix/interact/web';
import { splitTextStyle } from '@wix/splittext/plugin'; // the SSR half only

// No registerEffects() here — this config uses a keyframeEffect, not a preset.
// A config that does use presets must still register them before generate().
const css = generate(config, { useFirstChild: true, plugins: { splitText: splitTextStyle } });
// Write css into the page's <style> / a .css file — integration-recipes.md
```

**Phase 2 — runtime (the code you ship):**

```ts
import { Interact } from '@wix/interact/web';
import { splitTextPlugin } from '@wix/splittext/plugin'; // the runtime half only

Interact.use('splitText', splitTextPlugin); // BEFORE create()
Interact.create(config);
```

```html
<interact-element data-interact-key="hero">
  <section class="hero">
    <h1 class="title">Hello World</h1>
  </section>
</interact-element>
```

### `$splitText` config

`$splitText` takes `{ container, hideUntilReady?, ...SplitTextOptions }`.

| Field              | Type                                                             | Description                                                                                                                          |
| :----------------- | :--------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| `container`        | `string`                                                         | **Required.** CSS selector resolved with `querySelectorAll` within `root`; every match is split.                                     |
| `hideUntilReady`   | `boolean`                                                        | Opt into the SSR hide rule emitted by `splitTextStyle`.                                                                              |
| `type`             | `'chars' \| 'words' \| 'lines' \| 'sentences'` or array of those | **Required for plugin use.** Without it, lazy getters are never read and no spans are created. Array order normalizes coarse → fine. |
| `wrapperClass`     | `string` or `{ chars?, words?, lines?, sentences? }`             | Extra CSS class(es) on wrapper spans.                                                                                                |
| `wrapperStyle`     | `Partial<CSSStyleDeclaration>` or per-type object                | Inline styles applied to wrapper spans.                                                                                              |
| `wrapperAttrs`     | `Record<string, string>` or per-type object                      | HTML attributes applied to wrapper spans.                                                                                            |
| `nested`           | `'flatten' \| 'preserve' \| number`                              | Single-type default `'preserve'`. For multi-type splits, omit it or use `'flatten'`; explicit `'preserve'` / numeric depth throws.   |
| `autoSplit`        | `boolean`                                                        | Default `false`; re-split on width change / initial font load. Recommended for `type: 'lines'`.                                      |
| `ignore`           | CSS selector string or `(node) => boolean`                       | Skip subtrees in preserve modes; flatten mode excludes their text.                                                                   |
| `preserveText`     | `boolean`                                                        | Default `true` — insert visually-hidden original text for a11y/SEO.                                                                  |
| `aria`             | `'auto' \| 'none'`                                               | Default `'auto'`; `'none'` disables the default screen-reader handling.                                                              |
| `partIndexing`     | `boolean`                                                        | Default `true` — set `--char/word/line/sentence-index` on spans and matching `--*-count` on the inner wrapper.                       |
| `wordGlue`         | `'adjacent' \| 'none'`                                           | Default `'adjacent'`; glue punctuation to words or wrap it separately.                                                               |
| `contentAttribute` | `'none' \| 'both' \| 'attribute-only'`                           | Default `'both'`; applies to character and word spans only.                                                                          |
| `segmenter`        | `Intl.Segmenter` instance or constructor                         | Supply a polyfill when native `Intl.Segmenter` is unavailable.                                                                       |
| `bidiResolver`     | `(text) => { text, direction }[]`                                | Optional bidirectional-text resolver; adds `.split-ltr` / `.split-rtl` run wrappers.                                                 |
| `onSplit`          | `(result) => void`                                               | Callback after each split, including automatic re-splits.                                                                            |

### Generated hooks

Every wrapper `<span>` automatically receives a built-in class:

| Split type  | Class added automatically |
| :---------- | :------------------------ |
| `chars`     | `.split-c`                |
| `words`     | `.split-w`                |
| `lines`     | `.split-l`                |
| `sentences` | `.split-s`                |

Base styles are injected once per document. Character, word, and sentence spans are
`inline-block`; line spans are `block`. With `partIndexing: true` (default), each
span gets `--char-index`, `--word-index`, `--line-index`, or
`--sentence-index`, and the inner `[data-splittext-wrapper]` sets inherited
`--char-count`, `--word-count`, `--line-count`, or `--sentence-count` for the
built type(s).

### Staggering split spans

Staggering split spans is the same one-trigger `selector` case as any other list
of targets — use a **sequence** with `offset`, put `selector` on the **effect**
(not the interaction), and set `fill: 'backwards'` on the entrance effect
(the effect's `.split-*` selector makes its element identifier differ from the
interaction's, so `generate()` emits no built-in FOUC-hiding rule for the spans).

```ts
sequences: [{ offset: 30, effects: [{ effectId: 'char-fade-up', selector: '.split-c' }] }];
```

Match the selector to the class the chosen `type` produces: `.split-c` for
`chars`, `.split-w` for `words`, `.split-l` for `lines`, `.split-s` for
`sentences`.

## Other plugin — `@wix/interact-canvas`

`$canvas` declares canvas/WebGL scenes and drives them with `customEffect` value stops. It is
**runtime-only** — there is no SSR generator, so nothing goes into `generate()`'s `plugins`
option for it. Full wiring, templates and failure modes: `canvas.md`.

## Other plugin — `@wix/interact-html-in-canvas`

`$htmlInCanvas` draws an element of the page through a canvas effect, on top of `$canvas`: register
it as `Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin))` next to the canvas
plugin. **Runtime-only**, and Chrome-only: elsewhere it does nothing and holds nothing back. Full
wiring, effects and rules: `html-in-canvas.md`.

## Failure modes

Most plugin mistakes are silent at runtime; the exceptions are noted below.

1. **Registration after connect** — the plugin is not replayed automatically.
   Register before `create()` in the standard flow, or reconnect the element.
2. **SSR generator without runtime plugin** — with `hideUntilReady: true`, the
   matching container stays hidden because its ready marker is never set.
3. **`hideUntilReady` without `splitTextStyle`** — there is no FOUC protection,
   so unsplit text may flash before the animation.
4. **Missing `type`** — the adapter creates a lazy result but reads no getter, so
   no `.split-*` spans are created.
5. **Wrong `container` scope** — `querySelectorAll` searches descendants of the
   keyed `root`; it cannot match `root` itself. If content is inserted only after
   connect, reconnect so the plugin can process it.
6. **Wrong `.split-*` selector** — the effect resolves zero targets.
7. **`type: 'lines'` without `autoSplit`** — line wrappers do not update after
   width or initial font-layout changes.
8. **`defer` without `ready()`** — the plugin and everything carrying its field
   never apply; with `hideUntilReady`, the content stays hidden.
9. **Splitting before hydration** — without `{ defer: 'hydrated' }`, a React app
   that hydrates the markup may wipe the split spans, leaving animations bound to
   detached elements.
10. **Long per-character copy** — N characters create N animation targets; prefer
    word splitting for longer passages and keep the accessibility defaults.

With `splitTextPlugin` registered, `@wix/interact-validate` checks `$splitText`
values against its schema: a missing `container`, an unknown `type`, a bad enum or
a misspelled option is reported. It does not check that `container` matches an
element, or the multi-type rule: at runtime, an invalid `container` selector throws
a `DOMException`, and multi-type splitting with explicit `nested: 'preserve'` or a
numeric nesting depth throws an error.
