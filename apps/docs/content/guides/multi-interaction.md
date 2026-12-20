---
pills:
  combining: Combining triggers
  together: Living together
  composite: composite
  need: When you need it
---

# Multi-interaction compositions

[Effects array and cascading logic](effects-array.md) showed how one trigger can drive many effects across many targets. The separation of trigger and effect works just as well in the other direction: because an effect names its own target independently of any trigger, several **different triggers** can each drive their own animation on the **same** element.

This is what makes rich, layered motion possible. A single element can react to scrolling, to the pointer, and to hover — all at once — by being the target of several interactions, each built around a different trigger type. You compose the behavior not by cramming everything into one interaction, but by pointing multiple interactions at the same element.

## Combining trigger types on one target {#combining}

Here is a feature card that is alive on three axes simultaneously:

- it **drifts upward as you scroll** ([viewProgress](viewprogress.md)),
- it **tilts in 3D toward the cursor** ([pointerMove](pointermove.md), driven from the surrounding section),
- and it **scales up on hover** ([hover](click-hover.md)).

All three effects target `feature-card`. The `card-hit` wrapper gives hover a stable area. Register `ParallaxScroll` before generating CSS and creating the runtime.

> [!NOTE]
> **Tip:** For a 3D tilt like the one below, put `perspective()` inside the keyframes' `transform` value rather than setting the CSS `perspective` property on an ancestor. Reach for the CSS property only when several children need to share the same perspective-origin.

### Example: a card that reacts to scroll, pointer, and hover at once {#ex-card}

```ts Config
const config: InteractConfig = {
  conditions: {
    'hover-device': { type: 'media', predicate: '(hover: hover)' },
  },
  interactions: [
    // 1. Scroll-driven — the card parallaxes as the section scrolls through.
    {
      key: 'feature-card',
      trigger: 'viewProgress',
      effects: [
        {
          key: 'feature-card',
          namedEffect: { type: 'ParallaxScroll' },
          fill: 'both',
          rangeStart: { name: 'entry' },
          rangeEnd: { name: 'exit' },
        },
      ],
    },
    // 2. Pointer-driven — the card tilts toward the cursor. Sourced from the whole
    //    showcase section, so the tilt reacts to the pointer around the card,
    //    not only over it.
    {
      key: 'showcase', // SOURCE differs from the target
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      conditions: ['hover-device'],
      effects: [
        {
          key: 'feature-card', // TARGET — the same card
          keyframeEffect: {
            name: 'card-tilt',
            keyframes: [
              { transform: 'perspective(800px) rotateX(-15deg)' },
              { transform: 'perspective(800px) rotateX(15deg)' },
            ],
          },
          // 0.5 progress = pointer over the card's center
          centeredToTarget: true,
          fill: 'both',
          composite: 'add',
        },
      ],
    },
    // 3. Hover — the hit area stays still while the card scales.
    {
      key: 'card-hit',
      trigger: 'hover',
      conditions: ['hover-device'],
      effects: [
        {
          key: 'feature-card',
          keyframeEffect: {
            name: 'card-lift',
            keyframes: [
              { transform: 'scale(1)' },
              { transform: 'scale(1.05)' },
            ],
          },
          duration: 250,
          fill: 'both',
          composite: 'add',
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="showcase">
  <section class="showcase">
    <interact-element data-interact-key="card-hit">
      <div class="card-hit">
        <interact-element data-interact-key="feature-card">
          <article class="feature-card">...</article>
        </interact-element>
      </div>
    </interact-element>
  </section>
</interact-element>
```

> [!RESULT]
> **Result:** Scroll position, pointer position, and hover state each animate the card independently and at the same time. Notice that the sources don't all have to be the card itself — the tilt is triggered from the enclosing showcase section but still targets `feature-card`, so the card leans toward the cursor as it moves anywhere in the section.

## Effects from different interactions live together {#together}

This is the crucial difference from stacking effects inside a single interaction. As covered in [effects array and cascading logic](effects-array.md), two effects in the **same** interaction's effects array that hit the same element share one animation slot, so the later one overrides the earlier.

Effects that come from **separate** interactions behave the opposite way: each interaction contributes its own entry to the element's animation list, so the animations run **simultaneously without overriding one another** — even when they all target the same element. That's precisely why the scroll, tilt, and hover animations above coexist instead of the last one winning.

## The composite option {#composite}

"Living together" is seamless when the coexisting animations touch **different** properties (say one animates `opacity` and another `filter`). But layered motion often means several animations touch the **same** property — in the example above, the parallax, the tilt, and the hover scale all animate `transform`.

`composite` decides how an animation's value for a property combines with the value already underneath it — the value contributed by other animations on the element, or the element's own static style. It is available on every effect, time and scrub alike, and Interact writes it through to the CSS [animation-composition](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-composition) property on the target element, so the browser does the blending natively.

### Accepted values

| Value | What it does |
| --- | --- |
| `'replace'` *(default)* | The animation fully replaces the underlying value of the property. Only one contribution is visible at a time. |
| `'add'` | The animation's functions are appended after the ones already there — an underlying `translateY(…)` plus an added `rotate(…)` and `scale(…)` all apply. |
| `'accumulate'` | Arguments of matching functions are merged (`translateX(10px)` + `translateX(20px)` → `translateX(30px)`); non-matching functions concatenate as with `'add'`. |

Blending is only meaningful for properties whose values are lists the browser can combine — in practice `transform` and `filter`. For a scalar property such as `opacity` or `color`, `'add'` and `'accumulate'` have nothing to concatenate, so treat those as `'replace'` territory.

## When you need it {#need}

Set `composite` whenever two contributions to the same property must both be visible:

- **Several interactions on one element animating the same property.** The parallax, tilt, and hover animations above all write `transform`; the tilt and hover effects use `composite: 'add'` so they layer onto the parallax rather than clobbering it. Pick one animation to be the base layer and leave it at the default `'replace'`.
- **Splitting one motion across two axes.** A common `pointerMove` pattern is two interactions on the same source and target, one per axis. The second effect needs `'add'` or `'accumulate'` so both axes apply.
- **Animating on top of a static transform.** If the element already carries a `transform` in its stylesheet, a `'replace'` animation discards it for the animation's duration; `'add'` keeps it as the base.

If every animation on the element touches a different property, you can leave `composite` alone — the default is already correct.

> [!NOTE]
> **Note:** "The same element" means a matching `ElementIdentifier`. Interactions whose effects resolve to the same identifier stack on the same element; effects that resolve to different identifiers animate different elements and never interact. See [source and target resolving](source-target.md).

## See also

- [Effects array and cascading logic](effects-array.md)
- [Source and target resolving](source-target.md)
- [pointerMove](pointermove.md)
- [Scroll-driven animations](viewprogress.md)
- [Click and hover](click-hover.md)
