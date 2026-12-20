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

An interaction connects something the visitor does to something on the page that animates. This page builds the smallest complete one, and it is the circle beside you: clicking it opens an aperture onto a message that was there all along, and clicking it again closes it.

The same interaction is built three times below, once per entry point, so you can follow the variant that matches your stack. Each variant runs through the same four steps: add the markup, define the config, create the runtime, clean up.

## Set up an interaction {#setup}

An interaction is a plain object with three parts:

- **key** — the string that binds the interaction to an element on the page.
- **trigger** — what starts it.
- **effects** — an array of what animates, and for how long.

Interactions live in the `interactions` array of an `InteractConfig`, which you hand to `Interact.create()`. Nothing else is required: the `effects`, `sequences`, and `conditions` registries are optional and can stay out of the config until you need them.

### Types of triggers

Interact ships eight triggers: `hover` and `click`, their keyboard-accessible counterparts `interest` and `activate`, `viewEnter` for entrance animations, `viewProgress` and `pointerMove` for effects that follow scroll or pointer position, and `animationEnd` for chaining one effect after another. This page uses `click`, because a click works the same way on a mouse, a touch screen and a keyboard. See [What is a trigger?](../guides/what-is-a-trigger.md)

### Types of effects

An effect describes what animates. Pick exactly one kind per effect: `keyframeEffect` for keyframes you write yourself, `namedEffect` for a ready-made animation from `@wix/motion-presets`, `customEffect` for a callback you drive frame by frame, or `transition` / `transitionProperties` for CSS transitions between style states. This page uses `keyframeEffect`. See [What are effects?](../guides/what-are-effects.md)

One element listens and a different one animates: every variant below keys the interaction to the `.orbit` wrapper and points its effect at the `.orbit-disc` inside it. See [Source and target resolving](../guides/source-target.md).

All three variants share the same styles. The last three lines are the whole trick: the ring of text is a fixed-size child that is always there and always turning, and the disc clips it — so growing the disc does not animate the ring, it *uncovers* it.

```css
.orbit {                    /* the click source — never animated */
  display: flex;
  /* clips hit testing too, so only the circle is clickable */
  border-radius: 50%;
  cursor: pointer;
}

.orbit-disc {               /* the target — the aperture */
  width: 151px;
  height: 151px;
  border: 1px solid #ffd882;
  border-radius: 50%;
  background: #111;
  /* ← the reveal: the ring is outside this box until it grows */
  overflow: clip;
}

.orbit-ring {               /* 311px, so it is hidden at 151 and fully shown at 311 */
  position: absolute;
  inset: 50% auto auto 50%;
  translate: -50% -50%;
  width: 311px;
  height: 311px;
  animation: spin 18s linear infinite;   /* CSS, not Interact — see the note below */
}

@keyframes spin { to { rotate: 360deg; } }
```

> [!NOTE]
> **Note:** The ring's rotation is a plain CSS animation and deliberately not part of the interaction. It has no end state to unwind to, so putting an endless loop on a `triggerType: 'alternate'` timeline would give the library nothing to reverse. Interact animates one thing here: the size of the disc.

> [!NOTE]
> **Note:** A `click` source that is not a native button needs two attributes from you before a keyboard can reach it: `role="button"` and `tabindex="0"`. Interact upgrades `click` to [activate](../guides/click-hover.md#a11y) by default, so Enter and Space already fire the effect, but it does not make a click source focusable — that part is yours. So is the toggle's state, since Interact animates and nothing else: the live example sets `aria-pressed` as the aperture opens and closes.

## React `(@wix/interact/react)` {#react}

### 1. Add the markup

Wrap the element you want to bind in the `Interaction` component. It renders the tag you pass in `tagName` and sets `data-interact-key` from `interactKey`, so `<Interaction tagName="div" interactKey="welcome-orbit">` renders a `<div data-interact-key="welcome-orbit">`.

```tsx
import { Interaction } from '@wix/interact/react';

function LogoCard() {
  return (
    <Interaction tagName="div" interactKey="welcome-orbit" className="orbit" role="button" tabIndex={0}>
      <div className="orbit-disc">
        <svg className="orbit-ring">…</svg>
        <span>Click</span>
      </div>
    </Interaction>
  );
}
```

### 2. Define the config

```ts
import type { InteractConfig } from '@wix/interact/react';

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',   // SOURCE — the wrapper, which is never animated
      trigger: 'click',
      effects: [
        {
          triggerType: 'alternate', // the next click plays it backwards
          selector: '.orbit-disc', // TARGET — the child that grows
          keyframeEffect: {
            name: 'aperture',
            // width and height together, so the aperture stays a circle and opens
            // evenly on all sides — the ring appears at once, not from one edge
            keyframes: [
              { width: '151px', height: '151px' },
              { width: '311px', height: '311px' },
            ],
          },
          duration: 1200,
          easing: 'cubic-bezier(0.3, 0.7, 0.7, 1)',
          fill: 'both',
        },
      ],
    },
  ],
};
```

`fill: 'both'` keeps the last frame applied for as long as the aperture stays open, and the first frame once it has been closed again.

### 3. Create the runtime

Call `Interact.create()` inside a `useEffect()` hook so it only ever runs in the browser, never during server rendering.

```tsx {partial}
import { useEffect } from 'react';
import { Interact, Interaction } from '@wix/interact/react';

export default function App() {
  useEffect(() => {
    Interact.create(config);
  }, []);

  return (
    <Interaction tagName="div" interactKey="welcome-orbit" className="orbit" role="button" tabIndex={0}>
      <div className="orbit-disc">
        <svg className="orbit-ring">…</svg>
        <span>Click</span>
      </div>
    </Interaction>
  );
}
```

### 4. Clean up

Keep the instance `Interact.create()` returns and destroy it from the effect's cleanup function, so the interaction is torn down when the component unmounts — and re-created cleanly when React remounts it in `<StrictMode>`.

```ts
useEffect(() => {
  const instance = Interact.create(config);

  return () => instance.destroy();
}, []);
```

> [!RESULT]
> **Result:** Clicking the circle opens it from 151 px to 311 px over 1,200 ms, uncovering the ring of text; clicking it again plays the same animation backwards and the ring goes back behind the surface. Because `alternate` makes the second activation the close, the same two gestures work with a mouse, a finger or the Enter key.

## Web Components `(@wix/interact/web)` {#web}

### 1. Add the markup

Wrap the content in `<interact-element>` and give it a `data-interact-key`. The element binds itself as soon as it connects to the DOM, so there is no binding call to write. It must contain at least one child element.

```html
<body>
  <interact-element data-interact-key="welcome-orbit">
    <div class="orbit" role="button" tabindex="0">
      <div class="orbit-disc">
      <svg class="orbit-ring">…</svg>   <!-- the ring of text -->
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

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',   // SOURCE — the wrapper, which is never animated
      trigger: 'click',
      effects: [
        {
          triggerType: 'alternate', // the next click plays it backwards
          selector: '.orbit-disc', // TARGET — the child that grows
          keyframeEffect: {
            name: 'aperture',
            // width and height together, so the aperture stays a circle and opens
            // evenly on all sides — the ring appears at once, not from one edge
            keyframes: [
              { width: '151px', height: '151px' },
              { width: '311px', height: '311px' },
            ],
          },
          duration: 1200,
          easing: 'cubic-bezier(0.3, 0.7, 0.7, 1)',
          fill: 'both',
        },
      ],
    },
  ],
};
```

### 3. Create the runtime

Importing from `@wix/interact/web` is what registers the `<interact-element>` custom element; `Interact.create()` starts the runtime and returns the instance.

```ts {partial}
import { Interact } from '@wix/interact/web';

const instance = Interact.create(config);
```

### 4. Clean up

Hold on to the instance and call `instance.destroy()` when the markup goes away — on a client-side route change, for example. `Interact.destroy()` tears down every instance at once.

```js
instance.destroy();
```

> [!RESULT]
> **Result:** The disc opens on the first click and closes on the next — the same interaction, bound a different way. Because `<interact-element>` binds on connect, markup added later — by a template, a partial, or another framework — starts working without any extra wiring. This is the entry point the example beside you uses.

## Vanilla JavaScript `(@wix/interact)` {#vanilla}

The vanilla entry point leaves binding to you: call `add(element, key)` once the element exists in the DOM.

### 1. Add the markup

No wrapper element is needed here — a plain container is enough.

```html
<body>
  <div class="orbit" role="button" tabindex="0">
    <div class="orbit-disc">
      <svg class="orbit-ring">…</svg>   <!-- the ring of text -->
      <span>Click</span>
    </div>
  </div>

  <script type="module" src="./main.js"></script>
</body>
```

### 2. Define the config

```ts
import type { InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'welcome-orbit',   // SOURCE — the wrapper, which is never animated
      trigger: 'click',
      effects: [
        {
          triggerType: 'alternate', // the next click plays it backwards
          selector: '.orbit-disc', // TARGET — the child that grows
          keyframeEffect: {
            name: 'aperture',
            // width and height together, so the aperture stays a circle and opens
            // evenly on all sides — the ring appears at once, not from one edge
            keyframes: [
              { width: '151px', height: '151px' },
              { width: '311px', height: '311px' },
            ],
          },
          duration: 1200,
          easing: 'cubic-bezier(0.3, 0.7, 0.7, 1)',
          fill: 'both',
        },
      ],
    },
  ],
};
```

### 3. Create the runtime

```ts {partial}
import { Interact, add } from '@wix/interact';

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
```

> [!RESULT]
> **Result:** The same reveal runs, but you decide exactly when the element is bound — useful when the markup arrives from a fetch, a template engine, or another framework's render.

> [!NOTE]
> The **Code** panel shows how the live example also keeps `aria-pressed` in sync and changes the playback rate so the disc closes in 480 ms.

> [!NOTE]
> **Tip:** Instead of writing your own keyframes, you can use [named effects](../guides/named-effects.md) — ready-made animations from the [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets) package. Register them with `Interact.registerEffects()` before calling `Interact.create()`, then swap `keyframeEffect` for `namedEffect`.

:::

::: release

## See also

- [Installation and entry points](installation.md)
- [HTML integration](html-integration.md)
- [The config object](../guides/config-object.md)
- [Click and hover](../guides/click-hover.md)
- [Source and target resolving](../guides/source-target.md)
