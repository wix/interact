---
pills:
  properties: Three properties
  points: Key points
  entrance: List entrance
  inside: Inside each item
  dynamic: Dynamic lists
---

# Using lists

Most real interfaces repeat a shape many times: product grids, feeds, galleries, navigation menus, search results. Wiring an interaction to each item by hand is tedious and breaks the moment the data changes. Interact solves this with **lists** — you point one interaction at a *container*, and Interact applies the behavior to every child, observes direct additions and removals, and can stagger them into a sequence.

## The three properties that define a list {#properties}

A list is described by up to three properties, which appear **both** on the interaction (the trigger side) and on the effect (the target side):

| Property | What it does |
| --- | --- |
| `listContainer` | A CSS selector, resolved **within the interaction's root element**, that finds the container holding the items. This is what turns an interaction into a list. |
| `selector` | Optional. On initial binding, Interact runs `querySelectorAll(selector)` **inside the container** and treats each match as the target. For an added item it uses `querySelector(selector)` inside that item. Without a selector, every **direct child** of the container is a target. |
| `listItemSelector` | Optional. Restricts the generated CSS and state styles to matching children. All direct children still participate at runtime. |

## Key points {#points}

1. **`listContainer` is not inherited from the interaction to its effects.** If the trigger uses `listContainer`, each effect that should also operate per item must repeat it and set its own selector if needed. An effect without `listContainer` falls back to normal key or selector resolution.
2. The container selector is resolved **relative to the interaction's root element** (the element identified by `key`), not the whole document. With the Web Components entry that root is the `<interact-element>`; the container must live inside it.

## A basic list entrance {#entrance}

The most common list interaction is a [viewEnter](viewenter.md) entrance applied to each item. Note how `listContainer` appears on the interaction **and** on the effect.

### Example: a feature list that fades up as it scrolls into view {#ex-features}

```ts Config
const config = {
  interactions: [
    {
      key: 'feature-list',
      listContainer: '.features', // turns this into a list
      trigger: 'viewEnter',
      params: { threshold: 0.15 },
      effects: [
        {
          key: 'feature-list',
          listContainer: '.features', // repeat on the effect
          keyframeEffect: {
            name: 'fade-up',
            keyframes: [
              { opacity: '0', transform: 'translateY(24px)' },
              { opacity: '1', transform: 'translateY(0)' },
            ],
          },
          duration: 600,
          easing: 'ease-out',
          fill: 'both',
        },
      ],
    },
  ],
};

Interact.create(config);
```

```html Markup
<interact-element data-interact-key="feature-list">
  <ul class="features">
    <li>Fast</li>
    <li>Declarative</li>
    <li>Framework-agnostic</li>
    <li>Accessible</li>
  </ul>
</interact-element>
```

> [!RESULT]
> **Result:** Each `<li>` now fades and slides up independently as the list scrolls into view. Add a fifth `<li>` before binding and it animates too — no config change required.

> [!NOTE]
> **Tip:** Avoid a flash of unstyled content (FOUC). For entrance effects, pass the config through `generate(config, { useFirstChild: true })` and inject the returned CSS into `<head>` so items start hidden before JavaScript runs. `useFirstChild` defaults to `true`, which is the mode that matches the `<interact-element>` markup used here; pass `false` when the keyed element itself is the animation target (vanilla JS or React). See [preventing FOUC](../getting-started/html-integration.md#fouc).

## Targeting elements inside each item {#inside}

Combine `listContainer` with `selector` to reach a specific descendant of every item. Here the hover trigger listens on each card, and the effect zooms only the image inside that card:

### Example: zooming the image inside each gallery card {#ex-gallery}

```ts Config
// inside interactions[]
{
  key: 'gallery',
  listContainer: '.gallery-grid',
  trigger: 'interest', // accessible hover (pointer + keyboard)
  effects: [
    {
      key: 'gallery',
      listContainer: '.gallery-grid',
      // effect on the image within the item
      selector: '.gallery-item img',
      keyframeEffect: {
        name: 'zoom',
        keyframes: [
          { transform: 'scale(1)' },
          { transform: 'scale(1.08)' },
        ],
      },
      duration: 300,
      easing: 'ease-out',
      fill: 'both',
    },
  ],
}
```

```html Markup
<interact-element data-interact-key="gallery">
  <div class="gallery-grid">
    <figure class="gallery-item" tabindex="0">
      <img src="1.jpg" alt="" />
      <figcaption class="overlay">View</figcaption>
    </figure>
    <figure class="gallery-item" tabindex="0">
      <img src="2.jpg" alt="" />
      <figcaption class="overlay">View</figcaption>
    </figure>
  </div>
</interact-element>
```

> [!RESULT]
> **Result:** Pointing at a gallery card — or reaching it with the keyboard — scales that card's image from 1 to 1.08 over 300 ms, easing out. The caption and the rest of the card stay put.

The trigger uses each direct child. The effect’s `selector` matches one image per child, so the sources and targets line up by index.

## Dynamic lists {#dynamic}

Interact observes direct children of a `listContainer`. A [shared trigger with a list of targets](what-is-a-list.md#dynamic) picks up new targets when you append them. Removing a child cleans up its bindings.

> [!NOTE]
> In Interact 2.8.8, using the same list for both sources and targets can pair an appended source with the first existing target. With a `viewEnter` entrance, this can replay the first row and leave the new row hidden.

### Independent entrances for a growing feed {#ex-feed}

For an entrance per post, give each post its own `<interact-element>`. The key pattern `post[]` matches distinct keys such as `post[1]` and `post[2]`. Each wrapper binds when it connects, so this example needs no `listContainer`.

```ts
import { Interact, type InteractConfig } from '@wix/interact/web';

const config: InteractConfig = {
  interactions: [
    {
      key: 'post[]',
      trigger: 'viewEnter',
      effects: [
        {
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
    },
  ],
};

Interact.create(config);

function appendPost(id: number, title: string) {
  const wrapper = document.createElement('interact-element');
  wrapper.dataset.interactKey = `post[${id}]`;
  const post = document.createElement('article');
  post.textContent = title;
  wrapper.append(post);
  document.querySelector('.feed-items')?.append(wrapper);
}

appendPost(1, 'First post');
appendPost(2, 'New post');
```

> [!RESULT]
> Start with an empty `<div class="feed-items"></div>`. Each post slides into place the first time it enters the viewport. Use a unique ID for every post you append.

## See also

- [What is a list?](what-is-a-list.md)
- [What is a sequence?](what-is-a-sequence.md)
- [Using sequences](using-sequences.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [HTML integration](../getting-started/html-integration.md)
