---
pills:
  install: Install
  entry: Entry points
  validate: Validation
---

# Installation and entry points

Interact ships as one package with three entry points. Install `@wix/interact`, pick the entry point that matches your stack, and write the same configuration either way.

## Install {#install}

Install `@wix/interact` using your project's package manager:

```bash
npm install @wix/interact
```

Use `yarn add @wix/interact` or `pnpm add @wix/interact` instead when appropriate.

`@wix/motion` is a dependency of `@wix/interact` and is installed automatically. Do not install it separately.

## Optional: ready-made named effects {#presets}

Install [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets) to use the ready-made named effect library:

```bash
npm install @wix/motion-presets
```

Register the presets once, before creating an Interact instance:

```ts
import { Interact } from '@wix/interact/web';
import { FadeIn } from '@wix/motion-presets';

Interact.registerEffects({ FadeIn });
```

Keyframes and custom callbacks for time or scroll effects work without this package. A [custom pointer callback](../guides/custom-effects.md#pointer) uses `CustomMouse` from `@wix/motion-presets`. Register it before `Interact.create()`.

## Entry points {#entry}

Choose the entry point that matches your project:

::: columns name text text

| Entry point | Binding mechanism | Use when |
| --- | --- | --- |
| `@wix/interact/web` | `<interact-element data-interact-key="hero">` custom element | Static HTML, Web Components, SSR, or most non-React frameworks |
| `@wix/interact/react` | `<Interaction interactKey="hero">` component, or `createInteractRef()` | React, Next.js, or Remix |
| `@wix/interact` | `add(element, 'hero')` and `remove('hero')` called by you | Vanilla JavaScript or manual DOM management |

### Web Components

```tsx
import { Interact, generate } from '@wix/interact/web';

<interact-element data-interact-key="hero">
  <section className="hero">Hello, animated world!</section>
</interact-element>
```

### React

```tsx
import { Interact, Interaction, generate } from '@wix/interact/react';

<Interaction tagName="section" interactKey="hero">
  Hello, animated world!
</Interaction>
```

### Vanilla JavaScript

```ts
import { Interact, add, remove, generate } from '@wix/interact';

const hero = document.querySelector<HTMLElement>('#hero');
if (hero) add(hero, 'hero');
```

All three entry points use the same configuration format, triggers, and effects, and all three export the same `Interact` class, the same `generate()` function for build-time or server-side CSS, and the same types. They differ only in how elements are connected to interactions.

## Optional: configuration validation {#validate}

For agent-generated configurations, or for build-time and CI checks, install [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) as a development dependency:

```bash
npm install --save-dev @wix/interact-validate
```

The validator checks configurations statically, without a browser or a DOM.

## See also

- [About Interact](introduction.md)
- [My first interaction](first-interaction.md)
- [HTML integration](html-integration.md)
- [The config object](../guides/config-object.md)
- [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate)
