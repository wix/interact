---
pills:
  identifier: ElementIdentifier
  refined: Refined targets
  hitarea: Hit-area shift
  lists: Lists
  recap: Recap
---

# Source and target resolving

Every interaction in Interact binds a **trigger** to one or more **effects**. That binding is the key to a lot of the library's flexibility: because the trigger and the effect are described separately, the element that *listens* for the interaction (the **source**) does not have to be the element that gets *animated* (the **target**).

- The **source** is where the trigger attaches — the element that is hovered, clicked, scrolled into view, or moved over.
- The **target** is where the effect runs — the element that fades, moves, scales, or changes color.

For the majority of interactions the source and the target are the same element, and you never have to think about the distinction. But when they differ, this chapter explains exactly how each element is located.

## Source and target can be different elements {#different}

Because the trigger lives on the interaction and the animation lives on the effect, one element can drive an animation on a completely different element. A classic example is a menu button that opens a sidebar:

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'menu-button', // SOURCE — the click is detected here
      trigger: 'click',
      effects: [
        {
          key: 'sidebar', // TARGET — the animation runs here
          namedEffect: { type: 'SlideIn' },
          duration: 300,
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="menu-button">
  <button>☰ Menu</button>
</interact-element>

<interact-element data-interact-key="sidebar">
  <aside class="sidebar">...</aside>
</interact-element>
```

> [!RESULT]
> **Result:** Clicking the button slides the sidebar in. The trigger and the effect refer to two different elements, wired together purely through configuration.

The same interaction can also fan out to several targets at once — a single trigger with multiple effects, each pointing at a different element — but the underlying idea is always the same: source and target are resolved independently. For more about multiple effects on one interaction see [effects array and cascading logic](effects-array.md).

## The ElementIdentifier {#identifier}

Both the source (on the interaction) and the target (on the effect) are described with the same small shape, the `ElementIdentifier`:

```ts
type ElementIdentifier = {
  // the root element
  key: string;
  // refine to descendant(s) of the root
  selector?: string;
  // treat a container's children as a list
  listContainer?: string;
  // keep only the list's matching children
  listItemSelector?: string;
};
```

These four fields appear on the interaction (describing the **source**) and on every effect (describing the **target**).

### key — the main identifier

`key` is the primary identifier and the only required field. It matches the value you assign when binding an element:

| Integration | How the key is assigned |
| --- | --- |
| Web | `data-interact-key="hero"` on `<interact-element>` |
| React | `interactKey="hero"` on `<Interaction>` |
| Vanilla JS | `add(element, 'hero')` (or a `data-interact-key` attribute) |

On the interaction, `key` is mandatory — the trigger has to attach *somewhere*. On the effect, `key` is **optional**: when you omit it, the effect inherits the interaction's key, so the effect targets the same root as the source. This is what makes self-targeting effects so concise:

```ts
// inside interactions[]
{
  key: 'cta',
  trigger: 'hover',
  effects: [
    // No key → the effect targets 'cta', the same element as the trigger.
    { namedEffect: { type: 'Pulse' }, duration: 400 },
  ],
}
```

(If the effect is an `EffectRef` pointing at a shared entry in the `effects` registry, an omitted `key` falls back to the registry entry's key before finally falling back to the interaction's key.)

### The other selectors — granular selection

`selector`, `listContainer`, and `listItemSelector` narrow the identifier down from the root `key` to a more specific element (or set of elements). They are covered in detail in the [FOUC and refined targets](#refined) and [lists](#lists) sections below.

A `selector` matches descendants at any depth. Start it with `:scope >` to match only direct children of the root: `':scope > .background'` skips a `.background` nested deeper. With the web entry point the root is the `<interact-element>` itself.

### Identical identifiers mean the same element

Interact compares the **whole** `ElementIdentifier` — all four fields, not just `key` — to decide whether two references point at the same element. Two identifiers with the same `key`, `selector`, `listContainer`, and `listItemSelector` are treated as identifying the exact same element(s); if any field differs, they are treated as different elements.

## When source and target differ: FOUC and refined targets {#refined}

Entrance animations are a good illustration of why you sometimes *want* the source and target to differ. An element with an entrance effect (say `viewEnter` + `FadeIn`) is styled in its final, visible state. Before the runtime applies the animation's starting keyframe (for example `opacity: 0`), the element flashes at full opacity — a **flash of unstyled content (FOUC)**.

To prevent this, `generate()` emits the applied animation effect, plus initial-state CSS that may be required for first paint in special cases. The moment the identifiers diverge, Interact considers them separate elements and does not auto-generate that special initial state.

In some cases it is required to separate source and target elements. Animating the very element you observe or hover can be counter-productive:

- A `viewEnter` effect that moves or resizes the observed element can push it back out of (or into) the viewport, causing it to re-trigger.
- A `hover` or `pointerMove` effect that scales or translates the hovered element shifts its own hit-area, producing jittery enter/leave cycles. See [hit-area shift](#hitarea).

The fix is to keep the trigger on a stable outer element and refine the **target** down to an inner child with `selector`:

```ts Config
// inside interactions[]
{
  key: 'hero',            // SOURCE — observe the whole section entering
  trigger: 'viewEnter',
  effects: [
    {
      key: 'hero',        // same root element…
      selector: '.hero-content', // …but the TARGET is refined to a child
      namedEffect: { type: 'FadeIn' },
      duration: 800,
    },
  ],
}
```

```html Markup
<interact-element data-interact-key="hero">
  <section class="hero">
    <div class="hero-content">
      <!-- The animation runs here -->
      <h1>Welcome</h1>
      <p>Subtitle</p>
    </div>
  </section>
</interact-element>
```

> [!RESULT]
> **Result:** The section as a whole is observed for viewport entry, while only `.hero-content` fades in. Because the effect's identifier (`key: 'hero'` + `selector: '.hero-content'`) is no longer identical to the interaction's identifier (`key: 'hero'`), Interact treats them as different elements — so the automatic FOUC initial special state does not cover this split target, and you should apply the starting keyframe to it yourself (for example, an initial `opacity: 0` in the effect, together with `fill: 'both'`).

### These fields refine source and target independently

This is the most important rule to internalize: `selector`, `listContainer`, and `listItemSelector` **behave differently depending on where they appear**.

- On the **interaction**, they refine the **source** — which element the trigger attaches to.
- On the **effect**, they refine the **target** — which element the animation runs on.

And unlike `key`, they are **not inherited** from the interaction to the effect. Omitting `key` on an effect makes it fall back to the interaction's key; omitting `selector` on an effect does **not** make it fall back to the interaction's selector.

```ts
// inside interactions[]

// The effect has no selector, so its target is the ROOT of 'card',
//  NOT '.card-content'. The interaction's selector is not inherited.
{
  key: 'card',
  selector: '.card-content', // refines the SOURCE only
  trigger: 'hover',
  effects: [
    { key: 'card', namedEffect: { type: 'Pulse' }, duration: 300 },
  ],
}

// Refine the source and the target independently.
{
  key: 'card',
  selector: '.card-content', // SOURCE: hover is detected on .card-content
  trigger: 'hover',
  effects: [
    {
      key: 'card',
      selector: '.card-image', // TARGET: the animation runs on .card-image
      namedEffect: { type: 'Pulse' },
      duration: 300,
    },
  ],
}
```

> [!NOTE]
> **Tip:** If you need `selector` / `listContainer` / `listItemSelector` on both the source and the target, specify them explicitly in both places.

## Hit-area shift {#hitarea}

> [!CRITICAL]
> Never let a `hover`, `click`, or `pointerMove` effect change the size or position of the element the pointer is tracking. Animate a child instead.

There is one failure mode that comes up often enough to deserve its own treatment, because the config that causes it looks perfectly reasonable: a hover or click effect that moves or resizes the very element the pointer is sitting on.

The loop is easy to picture. The pointer enters the element and the effect starts. The element scales up, or slides, or grows — and in doing so its box moves out from under the pointer. The browser fires a leave event, so the effect reverses. The element returns to its original geometry, which puts it back under the pointer, so the browser fires an enter event and the effect starts again. The element flickers for as long as the visitor's pointer rests anywhere near the boundary.

This is a geometry problem, not a configuration problem. Any property that changes the interactive element's box will do it:

- transform functions: `translate(…)`, `scale(…)`, `rotate(…)`, and `matrix(…)`.
- The individual transform properties `translate`, `scale`, and `rotate`.
- Box metrics: `width`, `height`, `padding`, `margin`, `inset`, `top` / `left`, and `font-size` on an auto-sized element.

It applies to every trigger that tracks the pointer against an element's own bounds: `hover`, `click`, `interest`, `activate`, and `pointerMove` with `hitArea: 'self'`. `pointerMove` with the default `hitArea: 'root'` is immune, because the hit area is the viewport rather than the element, so moving the element cannot change it.

The fix is always the same: keep the geometry of the element that receives the pointer fixed, and animate a child instead. The source element stays exactly where it is and keeps exactly its original size, so enter and leave fire once each; the child inside it is free to move as much as the design calls for.

### Example: zooming a card image on hover without flicker {#ex-zoom}

```ts Config
// inside interactions[]

// The hovered element scales, so its own hit area moves with it.
{
  key: 'card',
  trigger: 'hover',
  effects: [
    {
      keyframeEffect: {
        name: 'card-zoom',
        keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }],
      },
      duration: 200,
      triggerType: 'alternate',
      fill: 'both',
    },
  ],
}

// The hovered element keeps its box; a child scales instead.
{
  key: 'card', // SOURCE — geometry never changes
  trigger: 'hover',
  effects: [
    {
      key: 'card',
      selector: '.card-image', // TARGET — a child is free to move
      keyframeEffect: {
        name: 'card-zoom',
        keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }],
      },
      duration: 200,
      triggerType: 'alternate',
      fill: 'both',
    },
  ],
}
```

```html Markup
<interact-element data-interact-key="card">
  <article class="card">
    <img class="card-image" src="/thumb.jpg" alt="" />
    <h3>Card title</h3>
  </article>
</interact-element>
```

```css CSS
.card {
  overflow: hidden;
}
```

> [!RESULT]
> **Result:** Hovering the card zooms the image inside it and un-zooms it on the way out. The card's own box never moves, so the pointer stays inside it for the whole gesture and the animation plays once in each direction instead of flickering. `overflow: hidden` keeps the enlarged image from spilling past the card's edge, which would otherwise re-introduce the same problem.

### What the validator catches — and what it misses

[@wix/interact-validate](https://github.com/wix/interact/tree/master/packages/interact-validate) has a rule for this, `HIT_AREA_SHIFT`, in `src/semantic/fouc.ts`. It raises a warning when an interaction uses one of the pointer-bound triggers, the effect resolves to the same element as the source, and one of the effect's keyframes carries a transform **string** containing `translate`, `scale`, or `matrix`.

> [!WARNING]
> That rule only ever inspects transform **strings** inside an inline `keyframeEffect`. Everything else slips past it silently.

In particular:

- Bare `scale`, `translate`, and `rotate` keyframe properties — the individual transform properties, which real effects do use — are never examined.
- `transform: 'rotate(…)'` is not in the pattern.
- Box metrics such as `width`, `height`, and `padding` are not in the pattern.
- Anything supplied through `namedEffect` or `customEffect` is not inspected at all, because the rule reads `keyframeEffect.keyframes` only.

A clean validation run is therefore not evidence that the hit area is stable. Check the geometry yourself whenever a pointer-driven effect targets its own source.

## Lists: listContainer and listItemSelector {#lists}

When you have a repeating structure — a grid of cards, a list of items — you rarely want to declare an interaction per item. `listContainer` tells Interact to treat the children of a container as a set, binding the same interaction (as source) or effect (as target) to each of them.

```ts Config
// inside interactions[]
{
  key: 'gallery',
  // each child of .gallery-grid is a source
  listContainer: '.gallery-grid',
  trigger: 'hover',
  effects: [
    {
      key: 'gallery',
      // each child of .gallery-grid is a target
      listContainer: '.gallery-grid',
      namedEffect: { type: 'Pulse' },
      duration: 300,
    },
  ],
}
```

```html Markup
<interact-element data-interact-key="gallery">
  <div class="gallery-grid">
    <div class="gallery-item">Item 1</div>
    <div class="gallery-item">Item 2</div>
    <div class="gallery-item">Item 3</div>
  </div>
</interact-element>
```

> [!RESULT]
> **Result:** Every direct child of `.gallery-grid` gets its own hover interaction, independently. Items added or removed later are tracked automatically.

`listItemSelector` is **optional**. It filters the list: only the direct children that match it take part, both at runtime and in the generated CSS (`.steps > .active`). Set it on the interaction to filter the sources and on the effect to filter the targets:

```ts
// inside interactions[]
{
  key: 'steps',
  listContainer: '.steps',
  // only the .active children of .steps become sources…
  listItemSelector: '.active',
  trigger: 'viewEnter',
  effects: [
    {
      key: 'steps',
      listContainer: '.steps',
      // …and each one is its own target
      listItemSelector: '.active',
      namedEffect: { type: 'FadeIn' },
      duration: 500,
    },
  ],
}
```

The filter is checked when an item is bound: on setup, and when a child is added later. Adding the `.active` class to a child that is already in the list does not bind it. A plain `selector` such as `'.steps > .active'` reaches the same children, but only once, so it misses children that arrive later. See [a list vs. a plain multi-select](what-is-a-list.md#container).

Combine `listContainer` with `selector` to reach inside the items: Interact runs `querySelectorAll` inside the container and binds every match — handy for animating one specific element within every list item. When the source and the target use the same list, each item drives the first match inside it.

Lists are also the foundation for staggered, coordinated animations. For the full picture — mutation tracking, staggered entrances, and using `listContainer` inside sequences — see [using lists](using-lists.md) and [using sequences](using-sequences.md).

## Recap: how an ElementIdentifier resolves to an element {#recap}

Both the source (on the interaction) and the target (on the effect) resolve through the same steps. The only difference between them is the starting `key`:

1. **Determine the root key.**
   - On the **interaction**, `key` is required.
   - On the **effect**, use the effect's own `key`; if omitted, fall back to the referenced registry entry's key (for an `EffectRef`), and finally to the interaction's key.
   - Resolve that key to a root element: the element registered for the key (React / Vanilla), or the `<interact-element>` that carries it (Web).
2. **If `listContainer` is set**, find the container — the first element inside the root that matches it — then pick the elements within it:
   - with `selector` → every element inside the container that matches `selector`, via `querySelectorAll`;
   - alone → every direct child of the container;
   - `listItemSelector` narrows either set to the direct children that match it.
3. **Else if `selector` is set**, use `querySelectorAll` within the root to select every matching descendant.
4. **Else**, use the root itself (React / Vanilla) or the root's first child (Web).

> [!NOTE]
> **Note:** A `selector` or `listContainer` that matches nothing resolves to no element. Interact logs a console warning and does not fall back to the root, so the interaction or effect is not attached.

The resulting element(s) become the **source** when the identifier is on an interaction, or the **target** when it is on an effect. Two identifiers that are equal across all four fields resolve to the same element(s); any difference makes them distinct.

When the source and the target use the same `listContainer` under the same key, they pair by item: each source drives the target in its own item. When they are refined in any other way, they pair by position: the first source drives the first target, the second drives the second, and so on. When only one of them is refined, every source drives the single target, or the single source drives every target.

## See also

- [What is an interaction?](what-is-an-interaction.md)
- [Effects array and cascading logic](effects-array.md)
- [Click and hover](click-hover.md)
- [pointerMove](pointermove.md)
- [Using lists](using-lists.md)
