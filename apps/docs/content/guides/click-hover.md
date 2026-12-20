---
pills:
  payloads: Payloads
  a11y: Accessibility
  hover: Hover
  click: Click
  state: States
---

::: hero

[HOVER](../../visual-examples/hover-modes.html "The four hover trigger types — alternate, repeat, once and state — on one object")

# Click and hover

Click and hover are the triggers of direct manipulation: the visitor does something, and the interface answers — a card lifts to meet the cursor, a menu unfolds on tap, a button pulses to confirm. They use the same declarative config as everything else in Interact, so the library owns animation playback, event listeners, and cleanup. Application state that carries meaning — whether a menu is open, for example — still belongs to your UI code and accessibility layer.

## One trigger, two kinds of payloads {#payloads}

Here's the key mental model for this page. Click and hover can drive both effect families:

- **Time effects** — `keyframeEffect`, `namedEffect`, or `customEffect` with a duration. A choreographed piece of motion that plays, reverses, restarts, or pauses when the trigger fires.
- **State effects** — `transition` / `transitionProperties`. A set of target CSS values the element should move to, animated by a CSS transition. Firing the trigger switches the state on or off; think of it as a class toggle that comes with its transition built in.

The rule of thumb: if you're describing motion — keyframes, a bounce, a multi-step sequence — use a time effect. If you're describing a second look for the element — "while hovered, the button is dark and lifted" — use a state effect, and let the transition handle getting there and back.

Both behaviors are configured on the effect itself: time effects with `triggerType` (how the animation behaves across repeated triggers), state effects with `stateAction` (how the state is switched). Both are covered below.

As with `viewEnter`, the interaction's `key` identifies the keyed root used to resolve the source, and each effect's `key` identifies its target root. Interaction-level `selector` or `listContainer` fields can resolve descendant or list-item sources; effect-level selection does the same for targets. Omit the effect `key` to use the source root as the target root, or add `selector` to target descendants inside it.

Time effects can also be grouped into a sequence when one click or hover should coordinate several targets. See [using sequences](using-sequences.md).

## Accessibility upgrades: interest and activate {#a11y}

Pointer-only interactions exclude keyboard users, so Interact ships an accessible counterpart for each pointer trigger and swaps them in by default:

::: columns name name desc

| Pointer trigger | Accessible upgrade | Events it listens to |
| --- | --- | --- |
| `hover` | `interest` | `mouseenter` + `focusin` on enter; `mouseleave` + `focusout` on leave |
| `click` | `activate` | `click` + `keydown` |

`interest` adds focus to the hover pair. The source element gets `tabIndex = 0` so it can receive focus at all, focus in maps to pointer enter, and focus out maps to pointer leave. Focus moving between descendants of the source does not re-fire the effect — only focus crossing the source's own boundary counts.

`activate` handles Enter and Space on `keydown` and prevents Space from scrolling the page. Both `click` and `activate` accept clicks with a nonempty `pointerType` or a positive `detail` (click count). This includes Safari pointer clicks without `pointerType`. A keyboard-generated click with neither signal is ignored, avoiding a second activation.

Both upgrades are on by default and cost you nothing to configure — writing `trigger: 'hover'` or `trigger: 'click'` is enough. Writing `trigger: 'interest'` or `trigger: 'activate'` explicitly is also valid, and is the way to opt a single interaction in regardless of the global setting.

> [!WARNING]
> `Interact.allowA11yTriggers` (default `true`) gates the automatic upgrade. Setting it to `false`, either directly or through `Interact.setup({ allowA11yTriggers: false })`, makes `hover` listen for `mouseenter`/`mouseleave` only and `click` for pointer clicks only. Keyboard users then get no animation at all, and hover sources are no longer made focusable. Turn it off only when you are wiring keyboard behavior yourself.

Two things about configuring them:

- They take no `params`. Like `hover` and `click`, everything about their behavior is configured per effect, with `triggerType` for time effects or `stateAction` for state effects.
- Their default `triggerType` is `alternate`, the same default `hover` and `click` use.

Semantic state remains your responsibility: a toggled menu must still update `aria-expanded` — Interact only animates. `prefers-reduced-motion` is handled for you: by default an effect jumps to its end state, and a transition switches instantly. See [Reduced motion](understanding-conditions.md#reduced) to change that per effect.

## Use conditions for input capabilities and motion preferences {#conditions}

Hover is not a dependable interaction on coarse-pointer touch devices. For decorative pointer-only effects, add a media condition so the interaction is installed only on devices that can hover accurately. Don't use this condition to suppress a focus treatment keyboard users need — use [interest](#a11y) for that.

```ts
const config: InteractConfig = {
  conditions: {
    'fine-hover': {
      type: 'media',
      predicate: '(hover: hover) and (pointer: fine)',
    },
  },
  interactions: [
    {
      key: 'decorative-card', // SOURCE
      trigger: 'hover',
      conditions: ['fine-hover'],
      effects: [
        {
          selector: '.artwork', // TARGET
          keyframeEffect: {
            name: 'decorative-tilt',
            keyframes: [{ transform: 'rotate(0deg)' }, { transform: 'rotate(2deg)' }],
          },
          duration: 250,
          easing: 'ease-out',
          fill: 'both',
        },
      ],
    },
  ],
};
```

> [!RESULT]
> **Result:** On a laptop with a mouse, hovering the card tilts the artwork inside it. On a phone, the interaction is never installed, so nothing is bound and nothing can get stuck mid-tilt.

## Hover {#hover}

The pointer path for hover uses enter and leave; with the default accessibility upgrade, focus in and focus out follow the same playback behavior. For time effects, `triggerType` decides how those paired events map onto playback:

::: release

::: columns name desc desc

| triggerType | On enter (pointer in, focus in) | On leave (pointer out, focus out) |
| --- | --- | --- |
| `alternate` (default) | Plays forward | Reverses from wherever it is |
| `repeat` | Restarts from the first keyframe | Cancels — the target snaps back to its unanimated state |
| `once` | Plays once, then the listener is removed | No leave listener is attached |
| `state` | Plays, or resumes if paused; does nothing once the animation has finished | Pauses, keeping its progress |

`alternate` is the natural hover feel and the default: the effect builds up while the pointer arrives and unwinds when it leaves. It's fully interruption-safe — if the pointer leaves mid-animation, the direction simply flips from wherever it is, with no jumps or restarts. Give `alternate` effects `fill: 'both'` so the target holds the hovered look while the pointer stays, and holds the rest look after unwinding.

`repeat` replays an attention effect — a wiggle, a pulse — from the top on every enter. Use `fill: 'both'` for `repeat` effects as well, so the animation remains available for efficient replay. `state` turns hover into a play/pause control for a loop (`iterations: Infinity`): spinning while hovered, frozen when not. Once a finite `state` animation finishes, it is not restarted by later hover entries, so use an infinite iteration count when ongoing play/pause behavior is required.

> [!NOTE]
> **Note:** With the default accessibility upgrade, `once` applies independently to pointer entry and keyboard focus — each gets its own one-shot listener. A pointer entry and a later focus can therefore each play the effect once. Do not use this mode as a global exactly-once business guard.

> [!WARNING]
> Keep the hover hit area stable. If an animation moves, scales, or rotates the hovered element itself, the element can slide out from under the pointer, fire leave, reverse, and settle back under the pointer again — a flicker loop. Prefer a stationary source with a separate animated child; see [source and target resolving](source-target.md) for the full treatment.

:::

### Example: a card that responds in layers

One hover, eleven effects. The keyed element is `.hl-hit` — a box the exact size of the *finished* card, which never itself animates — and every effect reaches a descendant through `selector`, so nothing the pointer is standing on can move out from under it. The card grows up out of a bottom edge that never moves, four layers open from the edge nearest each of them, the toggle travels and turns, and each numeral fades in as its shape settles. All of it is `alternate`, the hover default, so leaving unwinds the whole build in reverse from wherever it had got to.

::: example #hoverLayersPreview

[HOVER · LAYERS](../../visual-examples/hover-layers.html "A card that builds itself in layers while hovered")

```ts Config
const config = {
  interactions: [
    {
      // SOURCE — the finished card's box, which never animates
      key: 'hover-layers',
      trigger: 'interest',       // hover — and focus, below
      sequences: [
        {
          // the hover default: forward in, reverse out
          triggerType: 'alternate',
          // TARGETS — every one a descendant, via selector
          effects: [
            { effectId: 'open',  selector: '.hl-card',  fill: 'both' },
            { effectId: 'slide', selector: '.hl-knob',  fill: 'both' },
            { effectId: 'turn',  selector: '.hl-glyph', fill: 'both' },
            // one per layer, then one per numeral
            ...[1, 2, 3, 4].flatMap((n) => [
              { effectId: `open-${n}`,
                selector: `.hl-layer--${n}`, fill: 'both' },
              { effectId: `num-${n}`,
                selector: `.hl-layer--${n} .hl-num`,
                fill: 'both' },
            ]),
          ],
        },
      ],
    },
  ],
  effects,                    // see the Effects tab
};

// focus behaves exactly like hover
Interact.allowA11yTriggers = true;
```

```ts Effects
// ONE duration governs the whole build, and every part waits its
// turn INSIDE its own keyframes with a linear hold — never with a
// `delay`. That is what makes the eleven effects reverse as a
// single unit on pointer-out, from any point mid-build.
const DUR = 840;

// One spring family, amplitude sized to the room each move has.
const SNAP   = 'cubic-bezier(0.34, 1.56, 0.64, 1)';  // ~9.8%
const SPRING = 'cubic-bezier(0.34, 1.36, 0.64, 1)';  // ~4.3%
const NUDGE  = 'cubic-bezier(0.34, 1.28, 0.64, 1)';
const HOLD   = 'linear';

const u = (n) => `calc(var(--u) * ${n})`;

// A part that runs between t0 and t1 of the shared timeline:
// wait at `from`, travel on `ease`, then hold at `to`.
const at = (name, [t0, t1], from, to, ease) => ({
  keyframeEffect: { name, keyframes: [
    ...(t0 > 0 ? [{ offset: 0, ...from, easing: HOLD }] : []),
    { offset: t0, ...from, easing: ease },
    { offset: t1, ...to,   easing: HOLD },
    ...(t1 < 1 ? [{ offset: 1, ...to }] : []),
  ] },
  // The keyframes carry their own easing, so the effect-level
  // one MUST be linear — otherwise the two compose and every
  // offset above quietly drifts out of time.
  duration: DUR, easing: HOLD, fill: 'both',
});

const effects = {
  // Pinned by its bottom in CSS, so height is all that moves —
  // and it carries the BIGGEST spring, which is what makes the
  // whole gesture feel quick: a spring arrives early and
  // finishes late, so the card is still settling at 0.89.
  open: at('open', [0, 0.89],
           { height: u(21.75) }, { height: u(63.29) }, SNAP),

  // The toggle travels on one axis and lands FIRST, at 0.36.
  slide: at('slide', [0, 0.36],
            { transform: 'translateX(0)' },
            { transform: `translateX(${u(59.93)})` }, SPRING),

  // + becomes ×. Same window as the travel, so the glyph turns
  // across the whole path, not just the first third of it.
  turn: at('turn', [0, 0.36],
           { transform: 'rotate(0deg)' },
           { transform: 'rotate(45deg)' }, SNAP),

  // One per layer. The windows overlap and are graded in
  // LENGTH, so the four settle 1 → 2 → 3 → 4 as a ripple
  // instead of stopping together on one frame.
  'open-1': at('open-1', [0.12, 0.60],
             { width: '0px' }, { width: u(33.08) }, SPRING),
  'open-2': at('open-2', [0.16, 0.66],
             { height: '0px' }, { height: u(19.23) }, SPRING),
  'open-3': at('open-3', [0.20, 0.72],
             { height: '0px' }, { height: u(19.23) }, SPRING),
  'open-4': at('open-4', [0.32, 1.00],
             { width: '0px' }, { width: u(77.13) }, NUDGE),
  'num-1': at('num-1', [0.46, 0.60], { opacity: 0 }, { opacity: 1 }, HOLD),
  'num-2': at('num-2', [0.52, 0.66], { opacity: 0 }, { opacity: 1 }, HOLD),
  'num-3': at('num-3', [0.58, 0.72], { opacity: 0 }, { opacity: 1 }, HOLD),
  'num-4': at('num-4', [0.84, 1.00], { opacity: 0 }, { opacity: 1 }, HOLD),
};
```

```html Markup
<!-- The SOURCE is .hl-hit. Everything that moves is inside it. -->
<interact-element data-interact-key="hover-layers">
  <div class="hl-hit" role="button" tabindex="0"
       aria-label="Hover to build the card in layers">
    <div class="hl-card"></div>

    <!-- One per layer. The numeral is a CHILD, so it can fade in
         on its own effect while the layer is still opening. -->
    <div class="hl-layer hl-layer--4">
      <span class="hl-num">4</span>
    </div>
    <!-- …hl-layer--1, --2 and --3 exactly the same way -->

    <div class="hl-knob">
      <!-- the glyph is its own element, so the disc's translate
           and the glyph's rotate never contend for `transform` -->
      <svg class="hl-glyph" viewBox="0 0 82.1 82.1">
        <line x1="25.05" y1="41.05"
              x2="57.05" y2="41.05" />
        <line x1="41.05" y1="25.05"
              x2="41.05" y2="57.05" />
      </svg>
    </div>
  </div>
</interact-element>
```

```css CSS
/* The hit area is the FINISHED card's box. At rest the reader
   hovers the region the card is about to fill; at full height
   the two are the same rectangle. It never moves, which is what
   keeps enter and leave symmetric. */
.hl-hit { position: absolute; width: 82.51u; height: 63.29u; }

/* AT-REST PAINT LIVES HERE, not in the animation's first
   keyframe. Pinned by its bottom, so the card grows upward. */
.hl-card {
  position: absolute; left: 0; right: 0; bottom: 0;
  height: calc(var(--u) * 21.75);   /* the rest height */
}

/* Each layer is ZERO along the axis it opens on — and opacity
   backs that up, because a border-box of width 0 with 1px
   borders can still paint a 2px tick. */
.hl-layer {
  position: absolute; border: 1px solid #ffd882; opacity: 0;
}
/* opens rightwards from a left edge that never moves */
.hl-layer--1 { left: 2.69u; top: 23.11u; width: 0; }
/* opens upwards from a bottom edge that never moves */
.hl-layer--2 { left: 37.85u; bottom: 20.95u; height: 0; }

/* each numeral is faded in by its own effect */
.hl-num { opacity: 0; }
```

:::

**Match your CSS to the first keyframe.** Before the first hover nothing has animated yet, so the elements render exactly as the stylesheet says — which means the stylesheet has to agree with each animation's opening frame. Here every layer is zero-width or zero-height with `opacity: 0`, and the card sits at its rest height; if any of those disagreed, the first hover would flash. `fill: 'both'` covers the other end, holding the built card while the pointer stays and the rest state once it has unwound. (This is the pointer-trigger cousin of the entrance-flash problem covered in the viewEnter chapter.)

::: sticky #clickHexPreview

[CLICK](../../visual-examples/click%20example/click-hexagon.html "Three nested hexagons; click to play a quarter turn, with one mode per triggerType")

## Click {#click}

Click fires once per activation — there's no natural "opposite" event like leave — so `triggerType` decides what successive activations mean:

| triggerType | On each activation (click, or Enter/Space with `activate`) |
| --- | --- |
| `alternate` (default) | The first activation plays forward; each later one reverses direction — a toggle |
| `repeat` | Restarts from the first keyframe |
| `once` | Plays once, then the listener is removed |
| `state` | Plays; pauses while running, resumes while paused; does nothing once the animation has finished |

`alternate` turns any animation into an open/close toggle: click to play forward, click again to reverse — even mid-animation, where the direction just flips in place. `repeat` is for feedback bursts that confirm an action. `state` makes the click a play/pause button while the animation is unfinished; once a finite animation reaches its finished state, later clicks do not restart it. Use `iterations: Infinity` for a persistent play/pause control. If your element starts in the "open" pose and the first click should close it, add `reversed: true` to the effect to flip the initial direction.

Use `fill: 'both'` for `alternate` and `repeat` click effects so their endpoints remain applied and the animation can be replayed or reversed efficiently. For a once-only effect with a delay, `fill: 'backwards'` holds the first keyframe during that delay.

> [!WARNING]
> As with hover, `once` installs independent pointer and keyboard listeners, so it is not a global exactly-once guard across input methods. The keyboard listener is itself one-shot, so pressing any key while the source is focused consumes it — even a key that is neither Enter nor Space. Do not use this mode as an exactly-once business guard.

:::

## State effects: toggle a look, not a timeline {#state}

State effects flip the target between its stylesheet look and a declared alternate look. Instead of keyframes, you declare the destination values, and a transition carries the element there:

```ts
// inside interactions[]
{
  key: 'pricing-card', // SOURCE
  trigger: 'hover',
  effects: [
    {
      key: 'pricing-card',
      selector: '.cta-button', // TARGET — hovering the card highlights its button
      transition: {
        duration: 250,
        easing: 'ease-out',
        styleProperties: [
          { name: 'background-color', value: '#111' },
          { name: 'color', value: '#fff' },
        ],
      },
    },
  ],
}
```

> [!NOTE]
> **Note:** Property names in `styleProperties` are written in kebab-case here — `background-color`, not `backgroundColor` — because that is literally what the browser receives in the generated CSS rule. Both casings are accepted: Interact normalizes every state-effect property name to its CSS form before writing the rule (`getStateStyleProperties()` calls `toCSSPropertyName()`). Kebab-case is the idiomatic choice for state effects; camelCase is the idiomatic choice for `keyframeEffect` keyframes, because those are handed to the Web Animations API, which expects camelCase. Custom properties (`--accent-color`) are case-sensitive and pass through untouched.

This is `:hover` with superpowers: it can target a different element than the one being hovered, it can be switched by clicks as well as hovers, and its on/off behavior is configurable via `stateAction` on the effect:

::: columns name desc desc

| stateAction | On hover / interest enter | On each click / activate |
| --- | --- | --- |
| `toggle` (default) | Adds the state on enter and removes it on leave | Flips the state on and off |
| `add` | Adds the state on enter; leave does not remove it | Adds the state; repeat activations are a no-op |
| `remove` | Removes the state on enter; leave does nothing | Removes the state; repeat activations are a no-op |
| `clear` | Removes every active state on the target, on enter | Removes every active state on the target |

`remove` only has something stable to remove when it refers to the same `effectId` that was previously added. `clear` is not scoped to this effect — it empties the target's whole set of active states.

Under the hood, Interact generates the CSS for you: your `styleProperties` are applied while the state is on, and the transition rule lives on the target — so both directions animate, into the state and back out. States persist until something removes them. For users who prefer reduced motion the transition collapses to 0 ms by default, at runtime and in pre-generated CSS alike. Custom properties (`--accent-color`) can be set as state values; register them with CSS `@property` if they must interpolate smoothly. If you need different timing per property, use `transitionProperties` instead of `transition` — each entry carries its own duration, delay, and easing.

> [!WARNING]
> A state effect declared inline inside `interactions[]` is given a randomly generated `effectId` the first time the config is resolved, and that id is baked into the generated CSS selector (`[data-interact-effect~="…"]`). That is fine when `generate(config)` and `Interact.create(config)` run against the same in-memory config object, because the id is written back onto it. A server or build process and a separately evaluated client bundle are two different objects, so they mint two different ids and the pre-generated CSS never matches the state the client toggles. For deterministic pre-generated state CSS, declare the state effect in the top-level `effects` map and reference it by a stable `effectId`, as below.

Because a state outlives the interaction that set it, several interactions can drive the same state. Declare the effect once in the top-level `effects` map, and reference it by `effectId`:

```ts
const config: InteractConfig = {
  effects: {
    'cart-open': {
      key: 'cart-panel', // TARGET
      transition: {
        duration: 400,
        easing: 'ease-in-out',
        styleProperties: [{ name: 'transform', value: 'translateX(0)' }],
      },
    },
  },
  interactions: [
    {
      key: 'open-cart-button', // SOURCE
      trigger: 'click',
      effects: [{ effectId: 'cart-open', stateAction: 'add' }], // opening an open cart is a no-op
    },
    {
      key: 'close-cart-button', // SOURCE
      trigger: 'click',
      effects: [{ effectId: 'cart-open', stateAction: 'remove' }],
    },
  ],
};
```

```css
.cart-panel {
  position: fixed;
  inset: 0 0 0 auto;
  transform: translateX(100%); /* the "off" look — off-screen to the right */
}
```

> [!RESULT]
> **Result:** The cart button slides the panel in; the × slides it out. Because `add` and `remove` are idempotent, mashing either button never gets the drawer into a broken half-state — the two interactions just converge on the same shared `cart-open` state.

## Presets from @wix/motion-presets {#presets}

For pointer feedback, reach for ongoing presets from [@wix/motion-presets](https://github.com/wix/interact/tree/master/packages/motion-presets) that return to a neutral pose: `Bounce`, `Breathe`, `Cross`, `Flash`, `Flip`, `Fold`, `Jello`, `Poke`, `Pulse`, `Rubber`, `Spin`, `Swing`, and `Wiggle`. They pair naturally with `triggerType: 'repeat'` for a fresh burst per interaction. For play/pause looping with `triggerType: 'state'`, also set `iterations: Infinity`.

```ts
// inside interactions[]
{
  key: 'notification-bell', // SOURCE
  trigger: 'hover',
  effects: [
    {
      key: 'notification-bell',
      selector: '.bell-icon', // TARGET — keep the hover source stationary
      triggerType: 'repeat',
      namedEffect: { type: 'Wiggle' },
      duration: 500,
      easing: 'ease-in-out',
      fill: 'both',
    },
  ],
}
```

The entrance presets (`FadeIn`, `SlideIn`, `ExpandIn`, …) work here too: after registering them with `Interact.registerEffects(...)`, combine them with `triggerType: 'alternate'` and `fill: 'both'` to create reveal toggles for tooltips, menus, and overlays. Remember to match the target's stylesheet state to the hidden first keyframe, as covered above.

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [Transition effects](transition-effects.md)
- [Source and target resolving](source-target.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [Understanding conditions](understanding-conditions.md)
