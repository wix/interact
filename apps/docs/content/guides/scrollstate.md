---
shortTitle: scrollState
pills:
  how: How it works
  params: Parameters
  options: Effect options
  css: Generated CSS
  examples: Examples
  caveats: Caveats
---

# Reacting to scroll position (scrollState)

`scrollState` switches something on once the page has scrolled past a position, and off again when it scrolls back. Reach for it when an element has two looks and the scroll position picks one: a header that shrinks or hides, a back-to-top button that appears, a toolbar that gains a shadow.

## How it works {#how}

`scrollState` is an event trigger with an enter and a leave, like `hover`. It enters when the scroll offset passes `offset`, and leaves when it returns to `offset` or above. If you also set `direction`, it is active only while the last scroll went that way.

It differs from the other two scroll triggers in what it watches:

::: columns name desc desc

| Trigger | Watches | Drives |
| --- | --- | --- |
| [`viewEnter`](viewenter.md) | whether an element is in the viewport | an animation that plays over its own duration |
| [`viewProgress`](viewprogress.md) | how far an element has passed through the viewport | an animation scrubbed by the scroll |
| `scrollState` | how far a scroller has been scrolled | a state or an animation, switched on and off |

The interaction's `key` still has to name an element on the page, but by default that element's own position plays no part. The trigger follows the page's scroll.

## Trigger parameters {#params}

These go in `params` on the interaction. All four are optional.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `offset` | `number \| LengthPercentage` | 0 | The position to pass. A number is pixels, and a percentage is of the scroll range. Must be zero or greater. |
| `direction` | `'end' \| 'start'` | either | Also requires the last scroll to go this way: `'end'` is down or right, `'start'` is up or left. |
| `axis` | `'y' \| 'x'` | 'y' | Which scroll axis to follow. |
| `scroller` | `ScrollStateScroller` | 'root' | What scrolls: the page, or an element on it. |

With `direction` set, the trigger stays inactive after a page load until the visitor scrolls, even if the browser restores a position past `offset`.

### scroller

Keep the default, `'root'`, when the document itself scrolls. Many app layouts scroll inside an element instead, with `overflow: hidden` on the body. There the page's own offset never changes, so name the element that scrolls:

```ts
// inside interactions[]
{
  key: 'site-header',
  trigger: 'scrollState',
  params: { offset: 80, scroller: { scrollerSelector: '#app-main' } },
  effects: [{ effectId: 'header-compact' }],
}
```

`scroller` also accepts `'self'`, `'nearest'` and a `containerName`. Prefer `scrollerSelector` where you can, because `generate()` can pre-render it. The [ScrollStateParams reference](../../../../packages/interact/docs/api/types.md#scrollstateparams) describes how each form finds its element.

## Effect-level options {#options}

As with `hover`, playback is set on each effect rather than in `params`. A `scrollState` interaction takes state effects, time effects and sequences.

- A [state effect](transition-effects.md) uses `stateAction`. The default, `'toggle'`, adds the state on enter and removes it on leave. `'add'`, `'remove'` and `'clear'` act on enter only.
- A [time effect](keyframe-effects.md#time) uses `triggerType`. The default, `'alternate'`, plays forward on enter and in reverse on leave. `'once'`, `'repeat'` and `'state'` are available too. Set `fill: 'both'` so the end state holds while the trigger is active.
- A [sequence](using-sequences.md) uses its own `triggerType`, which also defaults to `'alternate'`.

For users who prefer reduced motion, effects collapse as usual: the header still changes, without the movement. See [Reduced motion](understanding-conditions.md#reduced).

## Generated CSS {#css}

[generate()](../getting-started/html-integration.md#generate) can write a `scrollState` interaction as plain CSS, so the header is right even before JavaScript loads. It does so for:

- state effects with `stateAction: 'toggle'`, with or without `direction`
- time effects without `direction`

Both need a scroller that CSS can address: `'root'` or a `scrollerSelector`. With a `scrollerSelector`, a state effect's target must also sit inside that scroller. Time effects with `direction`, sequences, custom effects, the other state actions and the `'self'` and `'nearest'` scrollers are played by the runtime. So is anything the visitor's browser has no CSS support for. The [scroll-state CSS reference](../../../../packages/interact/docs/api/functions.md#scroll-state-css-scrollstate) has the full list, including scrollers given by `containerName`.

### Tell the runtime the CSS is there {#marker}

The runtime has to know which effects the page's CSS already drives, or it plays them a second time. Mark the stylesheet with the config's index, which is `0` unless you pass a `configIndex`:

```html
<style data-interact-style="0">
  /* output of generate(config) */
</style>
```

Only a `<style>` element is detected. For a linked stylesheet, pass the option instead:

```ts
Interact.create(config, { hasGeneratedCSS: true });
```

## Examples {#examples}

### Example: a header that shrinks past 80 pixels {#ex-compact}

```ts Config
import { Interact, type InteractConfig } from '@wix/interact/web';

const config: InteractConfig = {
  effects: {
    'header-compact': {
      transition: {
        duration: 200,
        easing: 'ease-out',
        styleProperties: [
          { name: 'padding-block', value: '8px' },
          { name: 'box-shadow', value: '0 1px 12px rgb(0 0 0 / 0.15)' },
        ],
      },
    },
  },
  interactions: [
    {
      key: 'site-header',
      trigger: 'scrollState',
      params: { offset: 80 },
      effects: [{ effectId: 'header-compact' }],
    },
  ],
};

Interact.create(config);
```

```html Markup
<interact-element data-interact-key="site-header">
  <header class="site-header">Acme</header>
</interact-element>
<main>…</main>
```

```css CSS
.site-header {
  position: fixed;
  inset: 0 0 auto;
  padding-block: 24px;
  background: white;
}
main {
  padding-top: 80px; /* room for the full-size header */
}
```

> [!RESULT]
> **Result:** Once the page has scrolled more than 80 pixels, the header tightens and gains a shadow over 200 ms. Scrolling back to the top restores it.

`position: fixed` matters here. A sticky header takes up space in the page, so shrinking it changes the page's height and can shift the scroll position back across the offset.

### Example: hiding the header while scrolling down {#ex-hide}

```ts
// inside interactions[]
{
  key: 'site-header',
  trigger: 'scrollState',
  params: { offset: 120, direction: 'end' },
  effects: [
    {
      keyframeEffect: {
        name: 'header-hide',
        keyframes: [{ translate: '0 0' }, { translate: '0 -100%' }],
      },
      duration: 300,
      easing: 'ease-out',
      fill: 'both',
    },
  ],
}
```

> [!RESULT]
> **Result:** Past 120 pixels, scrolling down slides the header out of view. Any scroll up brings it straight back, wherever the visitor is on the page.

This one combines a time effect with `direction`, so the runtime plays it even when the generated CSS is on the page.

## Caveats {#caveats}

- **The generated CSS uses the scroller's own properties.** For state effects it sets `animation` on the scroller, and `container-name` and `container-type` where it needs them. Do not set those yourself on `:root` or on the `scrollerSelector` element.
- **The scroller has to exist first.** If a `scrollerSelector` matches nothing when the runtime attaches the effect, the effect is not attached. It does not fall back to the page.
- **State styles have normal specificity.** An inline style on the target overrides them, so keep the resting look in a stylesheet.
- **`direction` in generated CSS follows the visitor.** It relies on the browser's `scroll-state(scrolled)` query, which does not react to a jump made with `scrollTo()`.

[@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) reports a negative `offset` as `NEGATIVE_OFFSET`. It also raises an info-level `SCROLL_STATE_NAME_ONLY_OFFSET` for a toggled state effect with an `offset` whose scroller is given only by `containerName`. CSS cannot place that offset, so the state waits for the runtime. Add a `scrollerSelector` to pre-render it.

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [Transition effects](transition-effects.md)
- [Scroll-driven animations](viewprogress.md)
- [HTML integration](../getting-started/html-integration.md)
- [Understanding conditions](understanding-conditions.md)
