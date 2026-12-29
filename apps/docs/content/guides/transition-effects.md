---
pills:
  how: How it works
  params: Parameters
  stateaction: stateAction
  examples: Examples
  caveats: Caveats
---

# Transition effects

State effects are also called transition effects, after the `transition` field that declares them. Instead of playing a keyframe timeline from start to finish, a state effect flips the target between its normal CSS look and a declared alternate look, and lets the browser's native CSS transition animate the change.

Reach for a state effect when you are describing a second look for an element — "while hovered, the button is dark and lifted" — rather than motion across a run.

## How it works {#how}

When the trigger fires, Interact toggles a state on the target and applies your `styleProperties` (or `transitionProperties`) values while that state is active. The transition itself lives on the target, so both directions — turning the state on and turning it off — animate using the same duration, delay, and easing. There is no separate "reverse" to define and no timeline to restart: firing the trigger again mid-transition reverses smoothly from wherever the value currently is.

Interact writes two CSS rules for you:

- a state rule carrying your style property values, matched by `:state(<effectId>)`, `:--<effectId>`, and `[data-interact-effect~="<effectId>"]`
- a `transition:` shorthand on the keyed element, so the change animates in both directions

Because the effect describes a state rather than a run, that state persists until something removes it.

## Which triggers drive a state effect {#triggers}

State effects run only under the event triggers that switch something on and off:

| Trigger | Switches the state |
| --- | --- |
| `click` | On each click. |
| `hover` | On pointer enter, off on pointer leave. |
| `activate` | The keyboard-accessible upgrade of `click` — also Enter and Space. |
| `interest` | The keyboard-accessible upgrade of `hover` — also focus in / focus out. |
| [`scrollState`](scrollstate.md) | On once the scroll passes a position, off when it returns. |

`viewEnter`, `viewProgress`, `pointerMove`, and `animationEnd` drive keyframe, named, and custom effects instead, because those describe motion across a run rather than an on/off look.

## Parameters {#params}

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `key` | `string` | the interaction's key | The keyed element the state is applied to. |
| `effectId` | `string` | derived from its position | Identity of the state. Effects sharing an `effectId` drive the same state. |
| `stateAction` | `'toggle' \| 'add' \| 'remove' \| 'clear'` | 'toggle' | How the trigger changes the state. |
| `transition` | `TransitionOptions & { styleProperties: StyleProperty[] }` | — | One shared set of timing values for every property. |
| `transitionProperties` | `TransitionProperty[]` | — | Per-property values, each carrying its own timing. |

> [!NOTE]
> **Note:** Set one or the other. If both are present, `transition` wins and `transitionProperties` is ignored.

### transition

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `duration` | `number` (ms) | — | Optional in the type, but required in practice — without it the state change is applied with no transition. |
| `delay` | `number` (ms) | 0 | Delay before the transition starts, in both directions. |
| `easing` | `string` | 'ease' | A CSS easing keyword or function, or a `@wix/motion` easing name such as `easeInOut`. |
| `styleProperties` | `StyleProperty[]` | *required* | `{ name, value }` pairs applied while the state is on. |

### transitionProperties[]

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | *required* | CSS property name. |
| `value` | `string` | *required* | Value applied while the state is on. |
| `duration` | `number` (ms) | — | Optional in the type, but required in practice — entries without one are dropped from the generated `transition:`, so that property snaps instead of animating. |
| `delay` | `number` (ms) | 0 | Delay for this property only. |
| `easing` | `string` | 'linear' | Note the different default from `transition`. |

## Choosing between transition and transitionProperties {#choosing}

Use `transition` when every property shares identical timing — that is the common case, and it keeps the config to a single timing block. Reach for `transitionProperties` as soon as different properties need independent timing, for example a background fade that should be slower than an accompanying scale bounce.

| You want | Use |
| --- | --- |
| One duration, delay, and easing for all properties | `transition` |
| A different duration, delay, or easing per property | `transitionProperties` |

## stateAction {#stateaction}

| stateAction | On click / activate | On hover / interest |
| --- | --- | --- |
| `toggle` *(default)* | Each click flips the state on and off. | On while hovered — added on enter, removed on leave. |
| `add` | Switches the state on (repeat clicks are harmless). | Entering switches it on; it stays on. |
| `remove` | Switches the state off. | Entering switches it off. |
| `clear` | Clears every active state on the target. | Same, on enter. |

`add` and `remove` are useful when two different elements should independently open and close the same target — give both effects the same `effectId`, declared once in the top-level `effects` map, so they drive the same shared state.

## Property names {#names}

Every CSS-property name in a state effect accepts either kebab-case or camelCase; Interact normalises the name to kebab-case before writing the CSS. Kebab-case is the house style for state effects, because it is literally what the browser receives — the config then reads the same as the rule it produces.

> [!NOTE]
> **Note:** State effects and `keyframeEffect` keyframes have opposite idiomatic forms. Keyframes are written in camelCase, because that is the form the Web Animations API uses; state effects are written in kebab-case, because that is the form CSS uses. Both surfaces accept either. CSS custom properties (`--*`) are used verbatim and are case-sensitive.

The reference state-effect example lives on [click and hover](click-hover.md), in kebab-case.

## Examples {#examples}

### Example: a button that recolours on click {#ex-button}

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'theme-button',
      trigger: 'click',
      effects: [
        {
          transition: {
            duration: 300,
            delay: 0,
            easing: 'ease-in-out',
            styleProperties: [
              { name: 'background-color', value: '#2563eb' },
              { name: 'color', value: '#ffffff' },
              { name: 'border-radius', value: '12px' },
            ],
          },
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="theme-button">
  <button class="theme-button">Switch theme</button>
</interact-element>
```

```css CSS
.theme-button {
  background-color: #e5e7eb;
  color: #111827;
  border-radius: 4px;
}
```

> [!RESULT]
> **Result:** Clicking the button eases it over 300 ms from its light grey resting look to blue with white text and rounder corners. Clicking again eases it back along the same curve. Clicking mid-transition reverses from wherever the colour currently is.

### Example: a card whose background and scale run on different timings {#ex-card}

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'pricing-card',
      trigger: 'hover',
      effects: [
        {
          transitionProperties: [
            {
              name: 'background-color',
              value: '#ef4444',
              duration: 200,
              delay: 0,
              easing: 'ease-out',
            },
            {
              name: 'transform',
              value: 'scale(1.05)',
              duration: 300,
              delay: 100,
              easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            },
          ],
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="pricing-card">
  <article class="pricing-card">…</article>
</interact-element>
```

```css CSS
.pricing-card {
  background-color: #ffffff;
  transform: scale(1);
}
```

> [!RESULT]
> **Result:** Hovering the card flushes it red over 200 ms; the scale starts 100 ms later, overshoots slightly, and settles at 1.05 after 300 ms. Moving the pointer away reverses both on the same per-property timings.

### Example: a theme switcher driven by CSS custom properties {#ex-theme}

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'theme-toggle', // SOURCE
      trigger: 'click',
      effects: [
        {
          key: 'page-body', // TARGET
          stateAction: 'toggle',
          transition: {
            duration: 400,
            easing: 'ease-in-out',
            styleProperties: [
              { name: '--bg-color', value: '#1a1a1a' },
              { name: '--text-color', value: '#ffffff' },
              { name: '--accent-color', value: '#3b82f6' },
            ],
          },
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="theme-toggle">
  <button>Dark mode</button>
</interact-element>

<interact-element data-interact-key="page-body">
  <div class="page-body">…</div>
</interact-element>
```

```css CSS
.page-body {
  --bg-color: #ffffff;
  --text-color: #111827;
  --accent-color: #2563eb;

  background-color: var(--bg-color);
  color: var(--text-color);
}

.page-body a {
  color: var(--accent-color);
}
```

> [!RESULT]
> **Result:** Clicking the button switches the whole page to the dark palette over 400 ms. Because the stylesheet reads the three custom properties, one state effect drives every rule that references them — background, text, and link colour all change together. Clicking again switches back.

## CSS custom properties as transition targets {#customprops}

The theme switcher sets CSS custom properties (`--bg-color`, `--text-color`, `--accent-color`) as its state values rather than concrete style properties. That works because the rest of the stylesheet reads those custom properties, for example `background-color: var(--bg-color)`, so changing the custom property cascades into every rule that references it — one state effect can drive many computed styles at once.

Browsers do not interpolate custom properties smoothly by default — the value jumps instead of transitioning — unless you register the property's type with CSS [@property](https://developer.mozilla.org/en-US/docs/Web/CSS/@property):

```css
@property --accent-color {
  syntax: '<color>';
  inherits: true;
  initial-value: #3b82f6;
}
```

Register any custom property you want to transition smoothly this way.

> [!NOTE]
> **Note:** When a `transition` block contains any custom property, Interact emits `transition: all <duration>ms <easing>, visibility 0s` instead of a per-property list, so every animatable property on the keyed element shares that timing.

## Caveats {#caveats}

- `fill` and `composite` are animation-only options and do not apply to state effects.
- `remove` only has something stable to remove when it targets a shared `effectId`.
- Interact only handles the visual toggle — keeping semantic state such as `aria-expanded` in sync with the target is still your application's responsibility.
- For users who prefer reduced motion, a transition collapses to 0 ms by default: the state still applies, without the tween, and any `delay` is kept. Set `reducedMotionPolicy` on the effect to change that — see [Reduced motion](understanding-conditions.md#reduced).

> [!WARNING]
> An effect with no `effectId` gets one derived from its position in the config, such as `eff-0-1`, and that id is written straight into the state rule's selector. If the config passed to `generate()` and the one the client runs list their interactions in a different order, the ids differ and the pre-generated state never applies. Give any state effect whose CSS you pre-generate an explicit `effectId` — usually by declaring it once in the top-level `effects` map and referencing it.

## See also

- [Click and hover](click-hover.md)
- [What are effects?](what-are-effects.md)
- [Time and scrub effects](keyframe-effects.md)
- [Effects array and cascading logic](effects-array.md)
- [The config object](config-object.md)
