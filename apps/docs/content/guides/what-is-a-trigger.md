---
pills:
  list: Trigger list
---

::: banner #tgPreview #tgFrame

[TRIGGERS](../../visual-examples/combo%20what%20is%20trigger.html "One board showing all five triggers at once: a bead following the pointer, a hexagon that opens on click, a creature crawling in on view enter, a deck of cards fanning on hover, and nine circles driven by scroll")

:::

# What is a trigger?

A trigger is the event that starts — or continuously drives — an interaction. It's the bridge between something that happens (a hover, a click, a scroll, the cursor moving, an element entering the screen) and the effects Interact plays in response.

> [!NOTE]
> Everything in the banner above is one trigger each — try moving the pointer across it, clicking the hexagon, hovering the cards, and scrolling over the circles.

In Interact you don't wire up your own event listeners or observers. Instead you describe interactions declaratively: each interaction binds one trigger to one or more effects on a keyed element, and the library handles the listening, observing, and cleanup for you.

```ts
// inside interactions[]
{
  key: 'my-element',    // which element (its data-interact-key)
  trigger: 'viewEnter', // the event that fires the effects
  effects: [{
    duration: 400,
    fill: 'backwards',
    keyframeEffect: { name: 'fade-in', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  }],
}
```

## Trigger list and overview {#list}

Interact ships with nine triggers, spanning pointer input, the viewport, scrolling, and animation chaining:

::: columns name desc type

| Trigger | Fires when… | params |
| --- | --- | --- |
| [`hover`](click-hover.md) | the pointer enters or leaves the element | none |
| [`click`](click-hover.md) | the element is clicked | none |
| [`interest`](click-hover.md) | accessible hover — pointer *or* keyboard focus | none |
| [`activate`](click-hover.md) | accessible click — click, Enter, or Space | none |
| [`viewEnter`](viewenter.md) | the element scrolls into the viewport | `ViewEnterParams`, optional |
| [`viewProgress`](viewprogress.md) | continuously, mapped to scroll position | none — the range lives on the effect, as `rangeStart` / `rangeEnd` |
| [`scrollState`](scrollstate.md) | the page, or another scroller, is scrolled past a position | `ScrollStateParams`, optional |
| [`pointerMove`](pointermove.md) | continuously, mapped to the cursor's position | `PointerMoveParams`, optional |
| [`animationEnd`](animationend.md) | another effect finishes (for chaining) | `AnimationEndParams`, required — the `effectId` to wait on |

> [!NOTE]
> **Note:** `hover`, `click`, `interest` and `activate` take no `params` at all. What they do is configured entirely on the effect — for example `triggerType: 'once'` on a time effect, or `stateAction` on a state effect.

Each trigger has its own chapter with its full options and examples. The four pointer triggers share one: [Click and hover](click-hover.md) covers `interest` and `activate` alongside `hover` and `click`, because they are the accessibility-aware counterparts of the same two gestures. `interest` adds keyboard focus to `hover`, `activate` adds Enter and Space to `click`, and while `Interact.allowA11yTriggers` is on — it is on by default — `hover` and `click` already behave that way too.

## See also

- [The config object](config-object.md)
- [What is an interaction?](what-is-an-interaction.md)
- [Click and hover](click-hover.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [Reacting to scroll position (scrollState)](scrollstate.md)
- [Multi-interaction compositions](multi-interaction.md)
