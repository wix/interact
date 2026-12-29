---
pills:
  how: How it works
  anatomy: Anatomy
  complete: Example
  multiple: Multiple effects
---

# What is an interaction?

An interaction is the connection between a trigger and the effects it runs. It is the unit you configure in Interact: you declare *when* something should happen — a section scrolls into view, a button is clicked, the pointer moves across a card — and *what* should happen in response. Interact keeps the two wired together.

Concretely, an interaction names one keyed element, one trigger, and a list of effects or sequences. There is no timeline to build by hand and no listener to attach: the configuration describes the behaviour, and the runtime produces it.

## How it works {#how}

An interaction is plain data — an object in the config's `interactions` array. At runtime Interact resolves its `key` to a DOM element, sets up whatever the trigger needs (an event listener for `click` and `hover`, an `IntersectionObserver` for `viewEnter`, a scroll-driven timeline for `viewProgress`), and hands each effect to `@wix/motion`, which plays it through the Web Animations API.

Because the trigger is described on the interaction and the animation is described on the effect, the element that listens does not have to be the element that animates. [Source and target resolving](source-target.md) explains how each one is located.

## Anatomy of an interaction {#anatomy}

::: columns name type desc

| Field | Required | What it does |
| --- | --- | --- |
| `key` | yes | Identifies the element the trigger attaches to. |
| `trigger` | yes | What starts the interaction: `viewEnter`, `click`, `hover`, `viewProgress`, `scrollState`, `pointerMove`, `animationEnd`, `activate`, `interest`. |
| `params` | no | Trigger-specific options, such as the `threshold` of a `viewEnter` observer. |
| `conditions` | no | Names of conditions declared elsewhere in the config that must hold for the interaction to run. |
| `reducedMotionPolicy` | no | What the interaction's effects do for users who prefer reduced motion, unless a sequence or an effect sets its own. See [Reduced motion](understanding-conditions.md#reduced). |
| `effects` | no | The animations to run when the trigger fires. |
| `sequences` | no | Groups of effects that run together with a shared offset, for staggered motion. |

An interaction with neither `effects` nor `sequences` does nothing, so in practice at least one of the two is always present.

## A complete interaction {#complete}

### Example: fading a headline in when it enters the viewport {#ex-headline}

The smallest useful interaction: one keyed element, one trigger, one effect, and the same element on both ends.

```ts Config
const config: InteractConfig = {
  interactions: [
    {
      key: 'hero-headline',
      trigger: 'viewEnter',
      effects: [
        {
          namedEffect: { type: 'FadeIn' },
          duration: 600,
          triggerType: 'once',
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="hero-headline">
  <h1>Welcome</h1>
</interact-element>
```

The effect carries no `key` of its own, so it targets the same element the trigger is attached to.

> [!RESULT]
> **Result:** The headline is invisible until the visitor scrolls it into view, then fades up to full opacity over 600 ms. `triggerType: 'once'` means it plays on the first entry only — scrolling away and back does not replay it.

> [!NOTE]
> **Note:** An entrance-animated element is styled in its final, visible state, so it can flash at full opacity before the runtime applies the first keyframe. See [preventing FOUC](../getting-started/html-integration.md#fouc) for the CSS to emit alongside this config.

## One trigger, multiple effects {#multiple}

A single trigger can drive several effects at once, across several elements. A section entering the viewport is one trigger; revealing the headline, animating the image, staggering the cards, and transitioning the background are four effects. They all live in the same interaction's `effects` array.

That grouping is the point. Instead of four independent pieces of logic that each have to work out when to run, you describe one behaviour — when this section arrives, this is what happens — in one place.

Every effect in the array names its own target and its own animation, so the four can land on four different elements. [Effects array and cascading logic](effects-array.md) covers how a longer array behaves; when the effects should also be offset from one another, promote them to a [sequence](what-is-a-sequence.md).

## See also

- [What is a trigger?](what-is-a-trigger.md)
- [What are effects?](what-are-effects.md)
- [Source and target resolving](source-target.md)
- [Effects array and cascading logic](effects-array.md)
- [What is a sequence?](what-is-a-sequence.md)
