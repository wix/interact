# Integration Guides

Framework integration guides for `@wix/interact`.

## Package Entry Points

`@wix/interact` provides three entry points optimized for different use cases:

| Entry Point           | Use Case           | Key Exports                                                                 |
| --------------------- | ------------------ | --------------------------------------------------------------------------- |
| `@wix/interact/react` | React applications | `Interact`, `Interaction`, `createInteractRef`, `add`, `remove`, `generate` |
| `@wix/interact/web`   | Web Components     | `Interact`, `add`, `remove`, `generate`                                     |
| `@wix/interact`       | Vanilla JS         | `Interact`, `add`, `remove`, `generate`                                     |

## Framework Integration

### React

- [**React Integration**](react.md) - Complete React setup guide
  - [Interaction Component](react.md#the-interaction-component) - React component for interactive elements
  - [createInteractRef](react.md#the-createinteractref-function) - Ref callback for manual control
  - [Configuration Patterns](react.md#configuration-patterns) - useEffect and custom hooks
  - [TypeScript Support](react.md#typescript-support) - Full type inference
  - [SSR Compatibility](react.md#server-side-rendering-ssr) - Next.js, `generate()`, and deferring plugins until hydration

### Vanilla JavaScript and Web Components

- [**Getting Started (Vanilla JavaScript)**](../guides/getting-started.md#your-first-interaction-vanilla-javascript) - `add()` on keyed elements, no framework required
- [**Custom Elements**](../guides/custom-elements.md) - `<interact-element>` from `@wix/interact/web`
- [**Standalone Functions**](../api/functions.md) - `add()`, `remove()` and `generate()`
- [**Lists and Dynamic Content**](../guides/lists-and-dynamic-content.md) - Items added after `Interact.create()`

### Other Frameworks

Vue, Angular, Svelte and other frameworks use the `@wix/interact/web` custom element. See the [Vue and Angular snippets](#basic-integration) below.

## Server-Side Rendering and FOUC

- [**`generate()`**](../api/functions.md#generateconfig-options) - Build-time CSS for every interaction, including FOUC prevention for entrance animations
- [**Several configs on one page**](../api/functions.md#several-configs-matching-runtime-options) - `configIndex`, and passing the same reduced-motion options to `generate()` and `Interact.create()`
- [**Deferring plugins until hydration**](../guides/plugins.md#deferring-plugins) - `Interact.use(name, plugin, { defer })` and `Interact.ready()`
- Live chapters: [CSS generation](https://wix.github.io/interact/docs/chapters-v2/html-integration.html#generate) and [several configs on one page](https://wix.github.io/interact/docs/chapters-v2/html-integration.html#config-index)

## Accessibility

- [**Reduced Motion Policy**](../guides/conditions-and-media-queries.md#reduced-motion-policy) - Effects collapse by default when the user prefers reduced motion: finite animations jump to their end state, and looping and scroll- or pointer-driven ones are dropped
- [**Accessible triggers**](../guides/understanding-triggers.md) - `click` and `hover` also respond to keyboard and focus by default

## Installation

See the live [Installation chapter](https://wix.github.io/interact/docs/chapters-v2/installation.html) for npm installs and entry points, and the [HTML integration chapter](https://wix.github.io/interact/docs/chapters-v2/html-integration.html#web) for loading `@wix/interact` and `@wix/motion-presets` from a CDN.

## Quick Reference

### Installation Commands

```bash
# npm
npm install @wix/interact

# yarn
yarn add @wix/interact

# pnpm
pnpm add @wix/interact
```

### Entry Point Imports

```typescript
// React applications (recommended for React)
import { Interact, Interaction, createInteractRef, InteractRef } from '@wix/interact/react';

// Web Components
import { Interact, add, remove } from '@wix/interact/web';

// Vanilla JavaScript
import { Interact, add, remove } from '@wix/interact';
```

### Basic Integration

**React:**

```tsx
import { useEffect } from 'react';
import { Interact, Interaction } from '@wix/interact/react';

const config = {
  /* your config */
};

function App() {
  useEffect(() => {
    const instance = Interact.create(config);
    return () => instance.destroy();
  }, []);

  return (
    <Interaction tagName="div" interactKey="my-element">
      Interactive content
    </Interaction>
  );
}
```

**Web Components:**

```typescript
import { Interact } from '@wix/interact/web';

const config = {
  /* your config */
};

// Initialize
Interact.create(config);
```

```html
<interact-element data-interact-key="my-element">
  <div>Interactive content</div>
</interact-element>
```

**Vanilla:**

```typescript
import { Interact, add } from '@wix/interact';

const config = {
  /* your config */
};

// Initialize
Interact.create(config);

add(document.querySelector('[data-interact-key="my-element"]'));
```

```html
<div data-interact-key="my-element">Interactive content</div>
```

**Vue:**

```vue
<template>
  <interact-element data-interact-key="my-element">
    <div>Interactive content</div>
  </interact-element>
</template>

<script setup>
import { onMounted, onUnmounted } from 'vue';
import { Interact } from '@wix/interact/web';

const config = {
  /* your config */
};

let instance;

onMounted(() => {
  instance = Interact.create(config);
});

onUnmounted(() => {
  instance?.destroy();
});
</script>
```

**Angular:**

```typescript
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Interact } from '@wix/interact/web';

@Component({
  template: `
    <interact-element data-interact-key="my-element">
      <div>Interactive content</div>
    </interact-element>
  `,
})
export class MyComponent implements OnInit, OnDestroy {
  private instance?: Interact;

  ngOnInit() {
    this.instance = Interact.create(config);
  }

  ngOnDestroy() {
    this.instance?.destroy();
  }
}
```

`instance.destroy()` tears down only that component's config. The static `Interact.destroy()` tears down every instance on the page; reserve it for full-page teardown.

For detailed examples and step-by-step instructions, explore the specific integration guides above.
