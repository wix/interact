---
pills:
  why: Why lists exist
  container: Container and items
  levels: Two levels
  dynamic: Dynamic content
  points: Key points
---

# What is a list?

A **list** is Interact's way of applying a single interaction definition to a whole collection of sibling elements at once — the children of a container — instead of writing a separate interaction for each one.

You point an interaction at a container with the **listContainer** property. Interact then finds that container, treats each of its children as a participant, and fans the trigger and effect out across all of them.

```ts Config
{
  key: 'gallery',
  listContainer: '.cards',   // ← every child of .cards participates
  trigger: 'viewEnter',
  effects: [
    {
      listContainer: '.cards',
      keyframeEffect: {
        name: 'fade-up',
        keyframes: [
          { opacity: '0', transform: 'translateY(20px)' },
          { opacity: '1', transform: 'translateY(0)' },
        ],
      },
      duration: 500,
      easing: 'ease-out',
    },
  ],
}
```

```html Markup
<interact-element data-interact-key="gallery">
  <div class="cards">
    <article class="card">One</article>
    <article class="card">Two</article>
    <article class="card">Three</article>
    <!-- include all the cards before binding this entrance -->
  </div>
</interact-element>
```

One definition covers every card present when Interact binds the gallery. For cards that arrive later, see [dynamic content](#dynamic).

## Why lists exist {#why}

- **One definition, many elements.** Describe the behavior once; it applies to every item in the container.
- **Dynamic content.** Interact observes direct additions and removals. One button can animate the current set of cards, including those added later.
- **Consistency.** Every item behaves identically because they share one definition.
- **Staggering.** Lists are the foundation for staggered, one-after-another animations (see [sequences](what-is-a-sequence.md)).

## The container and its items {#container}

- **listContainer** — a CSS selector for the container element, resolved *within* the keyed `<interact-element>`. So the keyed element wraps the container, and the container holds the items. **This is what establishes a list.**
- **Items** — by default, the container's **immediate children**.
- **listItemSelector** — optional. It narrows the CSS that Interact writes for the list — the output of `generate()` and the style rules of state effects — to the children matching it (`.container > .listItemSelector`). It does not filter the items: every immediate child still gets the trigger and the effect.

To act on only some of a container's children, skip the list and select them directly with `selector`:

```ts
{
  key: 'menu',
  // of .menu's children, only the enabled ones
  selector: '.menu > .enabled',
  trigger: 'hover',
  effects: [{
    selector: '.menu > .enabled', duration: 250, fill: 'both',
    keyframeEffect: { name: 'menu-highlight', keyframes: [{ opacity: 0.5 }, { opacity: 1 }] },
  }],
}
```

### A list vs. a plain multi-select

`listContainer` isn't the only way to touch *several* elements — a `selector` alone matches via `querySelectorAll`, so it also fans an interaction across every match. But that's a **static, one-time query**: it has none of the list semantics.

| Mechanism | Targets multiple elements? | A managed list? |
| --- | --- | --- |
| `listContainer` | The container's children. | Dynamic tracking + stagger. |
| `listContainer` + `listItemSelector` | The same children — only the CSS Interact writes is narrowed. | Dynamic tracking + stagger. |
| `selector` only | `querySelectorAll` matches. | Static — no tracking, no coordination. |

The difference is what you get for free: a list is **dynamically tracked** (children added or removed are handled automatically) and can be **coordinated into a stagger** via a sequence. A selector multi-select is just "these elements, right now."

## listContainer works at two levels {#levels}

Because both interactions and effects accept `listContainer`, you control the list on two axes:

- **On the interaction** (the *source*) — the trigger attaches to **each item**. For example `hover` fires per card, when you hover *that* card.
- **On the effect** (the *target*) — the effect applies to **each item**.

The common case uses the same container for both: each item is its own trigger *and* its own target (hover a card → that card animates). You can also combine `listContainer` with `selector` on the effect to animate a **child inside each item** — for example, hovering a card zooms the `img` within it:

```ts
{
  key: 'products',
  listContainer: '.grid',
  trigger: 'hover',
  effects: [
    {
      listContainer: '.grid',
      selector: 'img',   // animate the image inside each hovered card
      keyframeEffect: {
        name: 'zoom',
        keyframes: [
          { transform: 'scale(1)' },
          { transform: 'scale(1.1)' },
        ],
      },
      triggerType: 'alternate',
      fill: 'both',
      duration: 300,
    },
  ],
}
```

## Dynamic content {#dynamic}

Interact uses a `MutationObserver` to track direct children. For example, a button keyed `show` can animate every post inside `.feed-items`, including posts appended after setup. Here the list is on the effect only.

```ts
{
  key: 'show',
  trigger: 'click',
  effects: [
    {
      key: 'feed',
      listContainer: '.feed-items',
      triggerType: 'repeat',
      duration: 400,
      fill: 'backwards',
      keyframeEffect: {
        name: 'slide-in',
        keyframes: [
          { opacity: 0, transform: 'translateY(16px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
    },
  ],
}
```

> [!NOTE]
> When both the trigger and the effect use the same list, Interact 2.8.8 can pair a new source with the first target. For independent entrances on appended posts, see [the growing feed example](using-lists.md#ex-feed).

## Lists and sequences {#sequences}

With one shared trigger, a list of targets animates together. With a trigger per item, each can fire independently. To make items animate **one after another** (a staggered cascade) combine a list with a **sequence**: the sequence's `offset` spaces each item's start, and its `offsetEasing` shapes how that spacing is distributed. New items added to the DOM rejoin the sequence with recalculated offsets.

## Key points {#points}

- `listContainer` is resolved relative to the keyed element, so structure your markup as `<interact-element data-interact-key="gallery">` → container → items.
- One container needs only one mutation observer, even when it holds many items.
- `selector` selects every matching descendant of the root, or of the first matching `listContainer` when both are set. Without a selector, a list targets its direct children. When pairing items with descendants, give each item one match so their positions line up.

## See also

- [Using lists](using-lists.md)
- [What is a sequence?](what-is-a-sequence.md)
- [Using sequences](using-sequences.md)
- [Source and target resolving](source-target.md)
- [Entrance animations (viewEnter)](viewenter.md)
