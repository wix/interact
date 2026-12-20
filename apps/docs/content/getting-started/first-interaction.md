---
pills:
  setup: Set up
  react: React
  web: Web Components
  vanilla: Vanilla JS
---

::: hero

[FIRST INTERACTION](../../visual-examples/first-interaction-welcome-orbit.html "A circle labelled Click; clicking it opens the circle onto a turning ring of text reading Welcome to Interact")

# My first interaction

An interaction connects a trigger to an effect. Click the circle to open it, then click again to close it. The text keeps turning in the same direction because a second interaction rotates the ring.

Choose the entry point that matches your stack. Each variant follows the same four steps: add the markup, define the config, create the runtime, clean up.

## Set up an interaction {#setup}

An interaction is a plain object with three parts:

- **key** — the string that binds the interaction to an element on the page.
- **trigger** — what starts it.
- **effects** — an array of what animates, and for how long.

Put both interactions in the `interactions` array of an `InteractConfig`. You can define an effect inline or give it a name in the `effects` registry and refer to it by `effectId`.

### Types of triggers

The two interactions share a key but start at different times:

- `click` toggles the aperture on each activation.
- `viewEnter` starts the ring when the circle first comes into view. `triggerType: 'once'` starts the effect once; `iterations: Infinity` keeps it turning.

See [What is a trigger?](../guides/what-is-a-trigger.md) for the other triggers.

### Types of effects

Both interactions listen on the `.orbit` wrapper. Each effect uses `selector` to target a different child:

- The disc uses `stateAction: 'toggle'` and `transitionProperties`. The open state sets the width and height to 311 px and the opening time to 1,200 ms. Removing that state restores the original 151 px size with `closeTiming` (480 ms). Click mid-transition and the disc changes direction from its current size.
- The ring uses a `keyframeEffect` to rotate one full turn every 18 seconds. Clicking the disc never reverses or restarts that loop.

With [reduced motion](../guides/understanding-conditions.md#reduced), Interact skips the infinite loop by default. The disc's `reducedMotionPolicy` selects the `instant` effect, which applies the same size without a transition.

See [What are effects?](../guides/what-are-effects.md) and [Source and target resolving](../guides/source-target.md).

All three variants share these styles. The examples use `…` for the SVG artwork; copy the paths and text from the **Code** panel. The ring stays the same size as the open disc. `overflow: clip` hides it until the disc grows large enough to reveal it.

```css
.orbit {
  display: inline-flex;
  border-radius: 50%;
  cursor: pointer;
}

.orbit-disc {
  position: relative;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 151px;
  height: 151px;
  border: 1px solid #ffd882;
  border-radius: 50%;
  background: #111;
  color: #ffd882;
  overflow: clip;
}

.orbit-ring {
  position: absolute;
  inset: 50% auto auto 50%;
  translate: -50% -50%;
  width: 311px;
  height: 311px;
}
```

Use `generate()` to produce the state and keyframe rules from the config before you call `Interact.create()`. The examples insert them directly. You can also [generate the CSS at build time](html-integration.md#generate).

> [!NOTE]
> **Note:** Interact upgrades `click` to [activate](../guides/click-hover.md#a11y) by default, so Enter and Space work too. On a `div`, use `role="button"` to announce the control and `tabindex="0"` to make it focusable. Keep `aria-pressed` in sync with the open state, as shown in the live example.

## React `(@wix/interact/react)` {#react}

### 1. Add the markup

Wrap the element you want to bind in the `Interaction` component. It renders the tag you pass in `tagName` and sets `data-interact-key` from `interactKey`, so `<Interaction tagName="div" interactKey="welcome-orbit">` renders a `<div data-interact-key="welcome-orbit">`.

```tsx
import { Interaction } from '@wix/interact/react';

function LogoCard() {
  return (
    <Interaction
      tagName="div"
      interactKey="welcome-orbit"
      className="orbit"
      role="button"
      tabIndex={0}
      aria-label="Click to toggle the Welcome to Interact message"
    >
      <div className="orbit-disc">
        <svg className="orbit-ring" aria-hidden="true">…</svg>
        <span>Click</span>
      </div>
    </Interaction>
  );
}
```

### 2. Define the config

```ts
import type { InteractConfig } from '@wix/interact/react';

const openSize = [
  { name: 'width', value: '311px' },
  { name: 'height', value: '311px' },
];
const closeTiming = { duration: 480, easing: 'cubic-bezier(0.3, 0, 0.7, 0.3)' };

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',
      trigger: 'click',
      effects: [{ effectId: 'aperture', selector: '.orbit-disc' }],
    },
    {
      key: 'welcome-orbit',
      trigger: 'viewEnter',
      effects: [
        {
          selector: '.orbit-ring',
          triggerType: 'once',
          keyframeEffect: {
            name: 'spin',
            keyframes: [{ rotate: '0deg' }, { rotate: '360deg' }],
          },
          duration: 18000,
          easing: 'linear',
          iterations: Infinity,
          fill: 'backwards',
        },
      ],
    },
  ],
  effects: {
    aperture: {
      stateAction: 'toggle',
      reducedMotionPolicy: 'instant',
      transitionProperties: [
        ...openSize.map((property) => ({ ...property, ...closeTiming })),
        { name: 'transition-duration', value: '1200ms' },
        { name: 'transition-timing-function', value: 'cubic-bezier(0.3, 0.7, 0.7, 1)' },
      ],
    },
    instant: { transition: { styleProperties: openSize } },
  },
};
```

### 3. Create the runtime

Generate the styles once outside the component. Call `Interact.create()` in `useEffect()` so it runs only in the browser.

```tsx {partial}
import { useEffect } from 'react';
import { Interact, generate } from '@wix/interact/react';

const css = generate(config, { useFirstChild: false });

export default function App() {
  useEffect(() => {
    Interact.create(config);
  }, []);

  return (
    <>
      <style>{css}</style>
      <LogoCard />
    </>
  );
}
```

### 4. Clean up

Keep the instance `Interact.create()` returns and destroy it from the effect's cleanup function. This tears down both interactions on unmount, including when React remounts the component in `<StrictMode>`.

```ts
useEffect(() => {
  const instance = Interact.create(config);

  return () => instance.destroy();
}, []);
```

> [!RESULT]
> **Result:** Click, tap or press Enter or Space to toggle the disc. Only the aperture changes direction; the ring keeps turning.

## Web Components `(@wix/interact/web)` {#web}

### 1. Add the markup

Wrap the content in `<interact-element>` and give it a `data-interact-key`. The element binds itself as soon as it connects to the DOM, so there is no binding call to write. It must contain at least one child element.

```html
<body>
  <interact-element data-interact-key="welcome-orbit">
    <div class="orbit" role="button" tabindex="0" aria-label="Click to toggle the Welcome to Interact message">
      <div class="orbit-disc">
        <svg class="orbit-ring" aria-hidden="true">…</svg>
        <span>Click</span>
      </div>
    </div>
  </interact-element>

  <script type="module" src="./main.js"></script>
</body>
```

### 2. Define the config

```ts
import type { InteractConfig } from '@wix/interact/web';

const openSize = [
  { name: 'width', value: '311px' },
  { name: 'height', value: '311px' },
];
const closeTiming = { duration: 480, easing: 'cubic-bezier(0.3, 0, 0.7, 0.3)' };

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',
      trigger: 'click',
      effects: [{ effectId: 'aperture', selector: '.orbit-disc' }],
    },
    {
      key: 'welcome-orbit',
      trigger: 'viewEnter',
      effects: [
        {
          selector: '.orbit-ring',
          triggerType: 'once',
          keyframeEffect: {
            name: 'spin',
            keyframes: [{ rotate: '0deg' }, { rotate: '360deg' }],
          },
          duration: 18000,
          easing: 'linear',
          iterations: Infinity,
          fill: 'backwards',
        },
      ],
    },
  ],
  effects: {
    aperture: {
      stateAction: 'toggle',
      reducedMotionPolicy: 'instant',
      transitionProperties: [
        ...openSize.map((property) => ({ ...property, ...closeTiming })),
        { name: 'transition-duration', value: '1200ms' },
        { name: 'transition-timing-function', value: 'cubic-bezier(0.3, 0.7, 0.7, 1)' },
      ],
    },
    instant: { transition: { styleProperties: openSize } },
  },
};
```

### 3. Create the runtime

Importing from `@wix/interact/web` is what registers the `<interact-element>` custom element; `Interact.create()` starts the runtime and returns the instance.

```ts {partial}
import { Interact, generate } from '@wix/interact/web';

const style = document.createElement('style');
style.textContent = generate(config, { useFirstChild: true });
document.head.appendChild(style);

const instance = Interact.create(config);
```

### 4. Clean up

Hold on to the instance and call `instance.destroy()` when the markup goes away — on a client-side route change, for example. `Interact.destroy()` tears down every instance at once.

```js
instance.destroy();
style.remove();
```

> [!RESULT]
> **Result:** The disc opens on the first click and closes on the next — the same two interactions, bound a different way. Because `<interact-element>` binds on connect, markup added later — by a template, a partial, or another framework — starts working without any extra wiring. This is the entry point the example beside you uses.

## Vanilla JavaScript `(@wix/interact)` {#vanilla}

The vanilla entry point leaves binding to you: call `add(element, key)` once the element exists in the DOM.

### 1. Add the markup

No wrapper element is needed here — a plain container is enough.

```html
<body>
  <div class="orbit" role="button" tabindex="0" aria-label="Click to toggle the Welcome to Interact message">
    <div class="orbit-disc">
      <svg class="orbit-ring" aria-hidden="true">…</svg>
      <span>Click</span>
    </div>
  </div>

  <script type="module" src="./main.js"></script>
</body>
```

### 2. Define the config

```ts
import type { InteractConfig } from '@wix/interact';

const openSize = [
  { name: 'width', value: '311px' },
  { name: 'height', value: '311px' },
];
const closeTiming = { duration: 480, easing: 'cubic-bezier(0.3, 0, 0.7, 0.3)' };

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',
      trigger: 'click',
      effects: [{ effectId: 'aperture', selector: '.orbit-disc' }],
    },
    {
      key: 'welcome-orbit',
      trigger: 'viewEnter',
      effects: [
        {
          selector: '.orbit-ring',
          triggerType: 'once',
          keyframeEffect: {
            name: 'spin',
            keyframes: [{ rotate: '0deg' }, { rotate: '360deg' }],
          },
          duration: 18000,
          easing: 'linear',
          iterations: Infinity,
          fill: 'backwards',
        },
      ],
    },
  ],
  effects: {
    aperture: {
      stateAction: 'toggle',
      reducedMotionPolicy: 'instant',
      transitionProperties: [
        ...openSize.map((property) => ({ ...property, ...closeTiming })),
        { name: 'transition-duration', value: '1200ms' },
        { name: 'transition-timing-function', value: 'cubic-bezier(0.3, 0.7, 0.7, 1)' },
      ],
    },
    instant: { transition: { styleProperties: openSize } },
  },
};
```

### 3. Create the runtime

```ts {partial}
import { Interact, add, generate } from '@wix/interact';

const style = document.createElement('style');
style.textContent = generate(config, { useFirstChild: false });
document.head.appendChild(style);

const instance = Interact.create(config);
const orbit = document.querySelector<HTMLElement>('.orbit');

if (orbit) {
  add(orbit, 'welcome-orbit');
}
```

### 4. Clean up

`remove(key)` unbinds a single key, which is what you want when one element disappears. `instance.destroy()` tears down everything the config bound.

```ts {partial}
import { remove } from '@wix/interact';

remove('welcome-orbit');
instance.destroy();
style.remove();
```

> [!RESULT]
> **Result:** The same reveal runs, but you decide exactly when the element is bound — useful when the markup arrives from a fetch, a template engine, or another framework's render.

> [!NOTE]
> The **Code** panel shows how the live example reads the active state with `getActiveEffects()` to keep `aria-pressed` in sync.

> [!NOTE]
> **Tip:** You can replace the ring's keyframes with a [named effect](../guides/named-effects.md) such as `Spin` from [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets). Use `namedEffect: { type: 'Spin' }` instead of `keyframeEffect` and call `Interact.registerEffects({ Spin })` before `generate()` and `Interact.create()`.

:::

::: release

## See also

- [Installation and entry points](installation.md)
- [HTML integration](html-integration.md)
- [The config object](../guides/config-object.md)
- [Click and hover](../guides/click-hover.md)
- [Source and target resolving](../guides/source-target.md)
