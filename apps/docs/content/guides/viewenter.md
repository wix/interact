---
shortTitle: viewEnter
pills:
  triggertype: Behavior
  observer: Observer
  fouc: Entrance flash
  examples: Example
---

::: hero

[viewEnter](../../visual-examples/viewenter-triangles.html "Four viewEnter trigger types, each demonstrated by a composition scrolling into view")

# Entrance animations (viewEnter)

Entrance animations play when an element becomes visible in the viewport. Scroll down, and content introduces itself — it is a common pattern for reveal-on-scroll sections, staggered grids, visual reveals, and ambient loops that should run only while they are on screen.

## How it works: IntersectionObserver {#how}

Interact's `viewEnter` trigger is built on the native [IntersectionObserver](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) — the browser API that reports when an element crosses in and out of the viewport. The browser tells the library when the source element becomes visible, and the library plays the animation.

### An event trigger

The `viewEnter` trigger is an **event trigger**: something happens — the element enters the viewport — and an animation plays over its duration. Once triggered, the animation runs on its own clock; scrolling faster doesn't speed it up, and scrolling back doesn't rewind it. If you want motion that tracks the scroll position itself, that's [viewProgress](viewprogress.md). If you want a self-contained animation to play the moment content appears, that's `viewEnter`.

Because the animation plays over time, `viewEnter` works with the time effect payloads — `keyframeEffect`, `namedEffect`, and `customEffect` — each paired with a duration, plus the usual timing controls: `delay`, `easing`, `fill`, `iterations`, `alternate`, `reversed`, and `composite`. It does not drive state effects (`transition` / `transitionProperties`); those respond to user input and are covered in [click and hover](click-hover.md).

`alternate` appears in two different places in the API. `triggerType: 'alternate'` controls what happens when the source enters and exits. The timing option `alternate: true` alternates the direction of successive animation iterations. They can be used together, but they solve different problems.

`reversed: true` makes the animation's initial playback direction run from its end toward its start. `composite` controls how animated values combine with other animations affecting the same properties: `'replace'` (the default), `'add'`, or `'accumulate'`.

Give every `keyframeEffect` a unique `name` within the config so its generated `@keyframes` rule cannot collide with another effect.

## Choosing a behavior with triggerType {#triggertype}

The most important decision for a `viewEnter` animation is what happens on repeat visits — because unlike a click, scrolling past an element can happen many times. That behavior is chosen with `triggerType`, set **on each effect** or on a sequence (the interaction's `params` only holds observer tuning — see the next section). The table shows the enter/exit behavior; see the threshold note below when the exact trigger point matters.

::: release

::: columns name desc desc

| triggerType | When the element enters | When the element exits |
| --- | --- | --- |
| `once` (default) | Plays once; the trigger is then removed | — |
| `repeat` | Restarts from the beginning | Resets, once the element is fully out of view |
| `alternate` | Plays forward | Plays in reverse |
| `state` | Plays or resumes | Pauses (keeping its progress), once fully out of view |

- `once` is the classic entrance: the element reveals itself the first time the visitor reaches it, and stays put. This is the default, and the right choice for most content reveals.
- `repeat` replays the animation on every visit — the element resets when it has scrolled completely out of view, ready to play again on the next encounter. Good for counters and attention moments that should feel fresh each time.
- `alternate` makes visibility reversible: the animation plays as the element enters and reverses as it exits. Note the boundary: `alternate` reverses as soon as the element crosses back below the trigger threshold, while `repeat` and `state` wait until the element is completely out of view before resetting or pausing.
- `state` treats the animation as something that's running while the element is on screen — typically a loop with `iterations: Infinity`. It resumes where it left off on entry and pauses off-screen. Like all the re-triggering types, it should use a separate source and target when the animation can change the source's intersection geometry (see the caveat below). Here a stable wrapper is observed while the orb inside it animates:

```ts
// inside interactions[]
{
  key: 'orb-section', // SOURCE — the stable wrapper is observed
  trigger: 'viewEnter',
  params: { threshold: 0.2 },
  effects: [
    {
      key: 'ambient-orb', // TARGET — only the orb animates
      triggerType: 'state',
      keyframeEffect: {
        name: 'float',
        keyframes: [{ transform: 'translateY(0)' }, { transform: 'translateY(-16px)' }],
      },
      duration: 3000,
      iterations: Infinity,
      alternate: true,
      easing: 'ease-in-out',
      fill: 'both',
    },
  ],
}
```

### Choosing a fill mode

- `repeat`, `alternate`, and `state` want `fill: 'both'`, so their endpoints remain applied and the animation stays available for replay.
- `once` entrances want `fill: 'backwards'`, so the starting keyframe applies before the animation starts and throughout any delay. Every entrance named effect in `@wix/motion-presets` already defaults to `'backwards'`; an inline `keyframeEffect` entrance should set it explicitly.
- Use `fill: 'forwards'` or `'both'` instead when a `once` effect ends in a look that differs from the element's normal CSS and that look must persist.

> [!NOTE]
> **Tip:** [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) reports an info-level `RECOMMENDED_FILL` nudge when a `viewEnter` + `once` `namedEffect` or `keyframeEffect` omits `'backwards'` or `'both'`, and a matching nudge when a re-triggering effect omits `'both'`.

## Tuning the observer: threshold and inset {#observer}

The interaction's `params` holds the observer options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `threshold` | `number` | 0.2 | Fraction of the source element that must be visible, from 0 to 1, passed to `IntersectionObserver`. |
| `inset` | `string` | '0px' | A length (`'100px'`, `'10%'`) that shrinks or grows the trigger area at the top and bottom of the viewport. |
| `useSafeViewEnter` | `boolean` | false | Falls back to a safe entry point when the configured `threshold` is unreachable because the source is taller than the viewport. |

A positive `inset` contracts the trigger area inward, so the trigger fires late — only once the element is that far inside the viewport (useful when triggering at the very edge feels premature). A negative `inset` extends the area beyond the viewport, so the trigger fires early — before the element is actually visible (useful for preparing content just off-screen). Two space-separated values set top and bottom independently (`'10% 30%'`).

> [!NOTE]
> **Note:** `threshold` is a fraction of the source element's own box, not of the viewport. When the height it asks for (source height × threshold) is greater than the viewport height, the ratio can never be reached and the animation never plays. Keep the threshold low on sources taller than the viewport, or enable `useSafeViewEnter`.

### useSafeViewEnter

With `useSafeViewEnter: true`, the library measures the source the first time the observer reports it — and only while it is still outside the trigger area. If the required visible height exceeds the viewport height, it stops observing the source with the configured options and re-observes it with a safe fallback: a threshold of 0, firing once the source reaches 10% above the bottom of the viewport. The animation runs instead of being silently skipped.

Reach for it on full-bleed sections, tall hero panels, and any source whose height is content-driven and could outgrow a short viewport on mobile — cases where you still want a meaningful threshold on ordinary screens.

> [!WARNING]
> Supply an explicit `threshold` when enabling this option. The fallback check reads the configured value only; it does not evaluate the `0.2` default, so `useSafeViewEnter` on its own does nothing. Note also that the fallback replaces the whole observer configuration, so a configured `inset` no longer applies once it kicks in.

If your whole site shares the same tuning, set it once with `Interact.setup({ viewEnter: { threshold: 0.2, inset: '-50px', useSafeViewEnter: true } })` before calling `Interact.create(config)` — this example starts every entrance 50px before its element scrolls into view, and keeps oversized sources from being skipped. Per-interaction `params` still override the global defaults. Setup changes affect handlers created afterward; they do not rebuild handlers that are already installed.

## Keep the observed element stable {#stable}

For `repeat`, `alternate`, and `state`, prefer a stable source element and animate a separate target. This matters most when the effect translates, scales, clips, or otherwise changes the source's visible geometry.

The interaction's `key` identifies the keyed root used to resolve the source. Without further selection, that resolves to the keyed element itself in vanilla JS and React, or the first child of `<interact-element>` in the Custom Elements integration. An interaction-level `selector` or `listContainer` can instead resolve one or more actual source elements inside that root. An effect's `key` identifies its target root; when it is omitted, the effect uses the source root, and effect-level selection can narrow the target further. If source and target ultimately resolve to the same element, a geometry-changing animation can affect the visibility signal that controls its own playback, causing repeated or skipped triggers.

With `once`, self-targeting is fine and common because the trigger detaches after its first play. For a re-triggering type, observe a stable wrapper or sibling and animate the content inside it. The optional `@wix/interact-validate` package also warns about same-source/target re-triggering effects.

Also avoid mixing an `alternate` effect with `repeat` or `state` effects on the same observed source in the current release. `repeat` and `state` install an additional full-exit observer whose signal is shared by the source's handlers; an `alternate` effect can therefore reverse once at its threshold and again when the source becomes fully out of view. Use separate stable source elements for those behaviors until this limitation is removed.

Also make sure the source is actually observable. A source with no rendered box (`display: none`), one fully clipped by ancestor `overflow`, `clip-path`, or a mask, or one transformed entirely outside the viewport may never intersect, so its trigger never fires. When the visual effect needs those techniques, observe a stable wrapper and apply them to a separate target.

## Preventing the entrance flash {#fouc}

An element with an entrance animation is authored in its final, visible state, so it paints at full opacity for an instant before Interact applies the first keyframe — a flash of unstyled content (FOUC). Calling `generate(config)` at build time and embedding the CSS before first paint hides those elements from the first render. For the full mechanism, embedding options, and generation script, see [preventing FOUC](../getting-started/html-integration.md#fouc).

> [!CRITICAL]
> The generated initial rules cover `viewEnter` + `once` only, and only where source and target are the same element. Nothing else gets them.

For `repeat`, `alternate`, and `state` effects, apply the starting keyframe yourself — as inline styles or a CSS rule on the target — and set `fill: 'both'` so the animation holds both endpoints once it takes over.

A `once` effect whose target is not the observed element also misses the generated rules. `fill: 'backwards'` keeps the first keyframe applied through any delay, but anything that must be hidden from the very first paint has to be styled by hand.

:::

## Example: a counter that plays on every visit {#examples}

`customEffect` receives `(element, progress)`, with `progress` eased from 0 → 1 during playback. Cancellation or cleanup can report `null`, so callbacks should handle it. Here the observed source (the section) and the animated target (the number) are separate elements, as recommended for `repeat`:

::: example #veCounterPreview

[viewEnter · Counter](../../visual-examples/viewenter-counter.html "A counter whose gold fill wipes across the box as the number counts up")

```ts Config
const config = {
  interactions: [
    {
      key: 'counter-scene',      // SOURCE — the stable stage is observed
      trigger: 'viewEnter',
      params: { threshold: 0.5 },
      effects: [{ effectId: 'count-up' }],
    },
  ],
  effects: {
    'count-up': {
      selector: '.box',          // TARGET — a descendant, never the source itself
      triggerType: 'repeat',     // counts again on every visit
      duration: 1800,
      easing: 'ease-out',
      fill: 'both',
      // ONE progress drives the value AND the gold wipe, so the two cannot disagree.
      customEffect: (element, progress) => {
        if (progress === null) return;   // cancellation / cleanup
        const value = Math.round(9999 * progress).toLocaleString('en-US');
        element.style.setProperty('--p', progress);
        element.querySelectorAll('.num').forEach((n) => { n.textContent = value; });
      },
    },
  },
};
```

```html Web
<!-- Only the SOURCE carries a key: the effect's `selector` finds the target. -->
<interact-element data-interact-key="counter-scene">
  <div class="stage">
    <div class="box">                        <!-- TARGET -->
      <div class="num">0</div>               <!-- gold, over the dark ground -->
      <div class="wipe">                     <!-- clipped by --p -->
        <div class="fill"></div>
        <div class="num num--in">0</div>    <!-- dark, over the fill -->
      </div>
    </div>
  </div>
</interact-element>
```

```tsx React
<Interaction tagName="div" interactKey="counter-scene" className="stage">
  <div className="box">
    <div className="num">0</div>
    <div className="wipe">
      <div className="fill" />
      <div className="num num--in">0</div>
    </div>
  </div>
</Interaction>
```

```html Vanilla JS
<div class="stage">
  <div class="box">
    <div class="num">0</div>
    <div class="wipe"><div class="fill"></div><div class="num num--in">0</div></div>
  </div>
</div>

// one call, not two — `selector` resolves the target inside the source
add(document.querySelector('.stage'), 'counter-scene');
```

:::

> [!RESULT]
> **Result:** Each time the scene enters the configured observer area, the number counts from 0 to 9,999 over 1.8 seconds while a gold panel wipes across the box — the fill *is* the progress and the number is the value, both read from the same `progress` so they cannot drift apart. The numerals are drawn twice, once gold and once dark, and the single clip that reveals the fill also swaps one for the other, which is what keeps the inversion exactly on the fill's edge. Scroll it fully out of view and back, and it counts again; swap to `triggerType: 'once'` if it should only ever count once.

> [!NOTE]
> **Note:** inside a fixed-size preview the element never leaves the viewport, so the re-entry that `repeat` waits for cannot happen here — use **Replay** to see it count again.

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [Scroll-driven animations](viewprogress.md)
- [Named effects](named-effects.md)
- [HTML integration: preventing FOUC](../getting-started/html-integration.md#fouc)
- [@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate)
