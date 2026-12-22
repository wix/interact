# @wix/splittext

Lightweight, accessible text splitting utility for creating staggered animations on characters, words, lines, and sentences.

[![npm version](https://img.shields.io/npm/v/@wix/splittext)](https://www.npmjs.com/package/@wix/splittext)
[![license](https://img.shields.io/npm/l/@wix/splittext)](https://github.com/wix/interact/blob/master/LICENSE)

## Features

- **Split by chars, words, lines, or sentences** — each piece wrapped in an animatable `<span>`
- **Locale-aware segmentation** — uses `Intl.Segmenter` (handles emoji, unicode, grapheme clusters)
- **Range API line detection** — accurate line breaks from browser rendering, no pre-wrapping required
- **Lazy evaluation** — DOM is only mutated when a result getter is first accessed
- **Accessible by default** — original text preserved for screen readers and SEO
- **Customizable wrappers** — add classes, inline styles, and data attributes per split type
- **CSS stagger hooks** — `--char-index`, `--word-index`, etc. on every span; `--char-count`, `--word-count`, etc. on the inner wrapper for reverse staggers
- **React hook** — `useSplitText` with automatic cleanup on unmount
- **Responsive** — optional `autoSplit` re-splits on resize and font load
- **Revertible** — restore the original DOM at any time with `result.revert()`

## Installation

```bash
npm install @wix/splittext
```

**Browser requirement:** `Intl.Segmenter` (Chrome 87+, Safari 14.1+, Firefox 125+). For older environments supply a polyfill via the `segmenter` option.

## Quick Start

```typescript
import { splitText } from '@wix/splittext';

// Lazy — DOM unchanged until getter accessed
const result = splitText('.headline');
const chars = result.chars; // DOM split into chars here, cached

// Eager — split immediately on call
const { chars } = splitText('.headline', { type: 'chars' });

// Animate with the Web Animations API
chars.forEach((char, index) => {
  char.animate(
    { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0)'] },
    { duration: 400, delay: index * 30, fill: 'forwards' },
  );
});
```

When `type` is an array of two or more values, a **nested** DOM tree is built (coarse → fine), e.g. words containing chars. Array order is normalized automatically (`lines → sentences → words → chars`). Multi-type splits require `nested: 'flatten'`.

```typescript
// Words containing chars — order in the array does not matter
splitText('.headline', {
  nested: 'flatten',
  type: ['chars', 'words'],
});
```

### Staggered CSS animation

```typescript
splitText('.headline', {
  type: 'chars',
  wrapperClass: 'char',
});
```

```css
.char {
  opacity: 0;
  animation: fadeUp 0.4s ease forwards;
  animation-delay: calc(var(--char-index) * 0.04s);
}

/* Reverse stagger: `--char-count` is set on the inner wrapper and inherited */
.char.reverse {
  animation-delay: calc((var(--char-count) - 1 - var(--char-index)) * 0.04s);
}
@keyframes fadeUp {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

### React

`useSplitText` returns `null` on the first render and during SSR because the ref is not attached yet. After mount it returns a `SplitTextResult`; the element is automatically reverted on unmount. Memoize function-valued options (`bidiResolver`, `onSplit`, `segmenter`, `ignore`) with `useCallback`/`useMemo` to avoid re-splitting on every render.

```tsx
import { useRef, useEffect } from 'react';
import { useSplitText } from '@wix/splittext/react';

function Headline() {
  const ref = useRef<HTMLHeadingElement>(null);
  const result = useSplitText(ref, { type: 'chars' });

  useEffect(() => {
    if (!result) return;
    // animate result.chars …
  }, [result]);

  return <h1 ref={ref}>Hello World</h1>;
}
```

## API

### `splitText(target, options?)`

| Parameter | Type                    | Description               |
| --------- | ----------------------- | ------------------------- |
| `target`  | `string \| HTMLElement` | CSS selector or element   |
| `options` | `SplitTextOptions`      | Configuration (see below) |

Returns a `SplitTextResult` with lazy getters: `.chars`, `.words`, `.lines`, `.sentences`.

### Options

| Option             | Type                                                                                 | Default      | Description                                                               |
| ------------------ | ------------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------------------- |
| `type`             | `'chars' \| 'words' \| 'lines' \| 'sentences'` or array of those                     | —            | Split eagerly on call instead of lazily                                   |
| `wrapperClass`     | `string` or `{ chars?: string, words?: string, lines?: string, sentences?: string }` | —            | Extra CSS class(es) on wrapper spans                                      |
| `wrapperStyle`     | CSS style object or `{ chars?, words?, lines?, sentences? }` per-type partial styles | —            | Inline styles on wrapper spans                                            |
| `wrapperAttrs`     | `Record<string, string>` or `{ chars?, words?, lines?, sentences? }` per-type attrs  | —            | Custom attributes on wrapper spans                                        |
| `contentAttribute` | `'none' \| 'both' \| 'attribute-only'`                                               | `'both'`     | `both`: text content and `data-content`; `attribute-only`: attribute only |
| `aria`             | `'auto' \| 'none'`                                                                   | `'auto'`     | ARIA handling mode                                                        |
| `preserveText`     | `boolean`                                                                            | `true`       | Insert visually-hidden original text for a11y/SEO                         |
| `partIndexing`     | `boolean`                                                                            | `true`       | Set `--*-index` on spans and `--*-count` on the inner wrapper             |
| `wordGlue`         | `'adjacent' \| 'none'`                                                               | `'adjacent'` | Glue punctuation to words, or wrap it separately                          |
| `nested`           | `'flatten' \| 'preserve' \| number`                                                  | `'preserve'` | How inner DOM structure is handled                                        |
| `autoSplit`        | `boolean`                                                                            | `false`      | Re-split on resize / font load                                            |
| `onSplit`          | `(result) => void`                                                                   | —            | Callback after each split                                                 |
| `segmenter`        | `Intl.Segmenter` or constructor                                                      | —            | Polyfill for `Intl.Segmenter`                                             |
| `ignore`           | CSS selector string or `(node) => boolean`                                           | —            | Skip matching elements during traversal (selector uses native OR via `,`) |

### Default CSS classes

Every wrapper `<span>` automatically receives a built-in class in addition to any `wrapperClass` you pass:

| Split type  | Class added automatically |
| ----------- | ------------------------- |
| `chars`     | `.split-c`                |
| `words`     | `.split-w`                |
| `lines`     | `.split-l`                |
| `sentences` | `.split-s`                |

Base styles (`display: inline-block`, etc.) are injected once via `adoptedStyleSheets`.

## Accessibility

With defaults (`aria: 'auto'`, `preserveText: true`), split content is wrapped in an `aria-hidden` inner div and a screen-reader-accessible copy of the original text is injected as a sibling:

```html
<h1>
  <span class="sr-only" data-splittext-sr>Original text</span>
  <div aria-hidden="true" data-splittext-wrapper>
    <span class="split-c" data-content="H">H</span>
    <!-- … -->
  </div>
</h1>
```

When `preserveText` is `false`, `aria-label` is set on the container instead of injecting the visually-hidden span. With `aria: 'none'`, no ARIA attributes are added — a transparent wrapper div is still used so callers have a consistent element to append split spans to.

Screen readers and crawlers see the original text; the split spans are hidden from the accessibility tree. `result.revert()` restores `originalHTML` captured at construction time. On re-split (`autoSplit`), plain text is re-read from the element so content changes are picked up.

## Schema and validation

TypeScript option types ship from `@wix/splittext`. Static Zod schemas and validators for `SplitTextOptions` and the Interact plugin shape live in `@wix/interact-validate/splittext` (keeps `@wix/splittext` free of a `zod` dependency). Schemas are checked against the hand-written types via compile-time drift guards.

```ts
import {
  SplitTextOptionsSchema,
  SplitTextPluginConfigSchema,
  validateSplitTextOptions,
  validateSplitTextPluginConfig,
} from '@wix/interact-validate/splittext';
import { z } from 'zod';

// Options passed to splitText() / useSplitText()
const optionsResult = validateSplitTextOptions({ type: ['words', 'chars'], nested: 'flatten' });

// A $splitText plugin field
const pluginConfig = {
  container: '.title',
  type: 'chars',
  hideUntilReady: true,
};

const result = validateSplitTextPluginConfig(pluginConfig);

// Embed in a larger config validator:
const HeroBlockSchema = z.object({
  split: SplitTextPluginConfigSchema,
});
```

`splitTextPlugin` also carries a JSON Schema of the `$splitText` value as `splitTextPlugin.schema` (exported as `splitTextPluginSchema` from `@wix/splittext/plugin`). Once the plugin is registered with `Interact.use('splitText', splitTextPlugin)`, `validateInteractConfig` checks every `$splitText` field against it. Function-valued options (`onSplit`, `segmenter`, `bidiResolver`, a predicate `ignore`) and the multi-type `nested` rule are left to `@wix/interact-validate/splittext` and the runtime.

## Using with `@wix/interact`

`@wix/splittext` is standalone and has **no** dependency on `@wix/interact`. To drive it declaratively through an `InteractConfig`, a ready-made adapter ships from the `@wix/splittext/plugin` entry point. It's written against Interact's plugin contract _structurally_, so it stays assignable to `InteractPlugin` without importing `@wix/interact` — the two packages remain fully decoupled.

Register `splitTextPlugin` once, before `Interact.create()`, then declare `$splitText` on any interaction or effect:

```ts
import { Interact } from '@wix/interact';
import { splitTextPlugin } from '@wix/splittext/plugin';

Interact.use('splitText', splitTextPlugin);

Interact.create({
  effects: { 'char-fade-up': { namedEffect: { type: 'FadeIn' }, duration: 400 } },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      // `hideUntilReady` hides the container until the split runs, preventing a FOUC.
      $splitText: { container: '.title', type: 'chars', hideUntilReady: true },
      sequences: [{ offset: 30, effects: [{ effectId: 'char-fade-up', selector: '.split-c' }] }],
    },
  ],
});
```

For SSR / build-time CSS, pass the companion `splitTextStyle` generator to `generate()` so the `hideUntilReady` container is hidden until the runtime split marks it ready:

```ts
import { generate } from '@wix/interact';
import { splitTextStyle } from '@wix/splittext/plugin';

const css = generate(config, { plugins: { splitText: splitTextStyle } });
```

In apps that hydrate server-rendered markup (e.g. React), splitting before hydration can be wiped by it. Defer the plugin, and release it once hydration is done:

```ts
Interact.use('splitText', splitTextPlugin, { defer: 'hydrated' });

// React client root
useEffect(() => Interact.ready('hydrated'), []);
```

`lines` splits measure rendered text, so also wait for fonts: `defer: ['hydrated', 'fonts']`, then `document.fonts.ready.then(() => Interact.ready('fonts'))`. A `once` `viewEnter` entrance or a matching `animationEnd` that happens while the plugin is deferred plays once it is released; clicks and hovers in the meantime are ignored. See [Deferring plugins](https://github.com/wix/interact/blob/master/packages/interact/docs/guides/plugins.md#deferring-plugins) in the Interact docs.

To type the `$splitText` config field, augment `InteractPluginConfigMap` from your app (the only place that imports both packages):

```ts
import type { SplitTextPluginConfig } from '@wix/splittext/plugin';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    splitText: SplitTextPluginConfig;
  }
}
```

See the `@wix/interact` [Plugins guide](https://github.com/wix/interact/blob/master/packages/interact/docs/guides/plugins.md) for the full contract.

## License

[MIT](https://github.com/wix/interact/blob/master/LICENSE)
