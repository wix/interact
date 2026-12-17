# Examples & Patterns

Practical examples and common interaction patterns for `@wix/interact`. All examples are ready to copy and use in your projects. For live, editable demos, see the [interactive docs](https://wix.github.io/interact/docs/).

## Quick Start Examples

### Basic Entrance Animation

```typescript
import { Interact } from '@wix/interact/web';

const config = {
  interactions: [
    {
      trigger: 'viewEnter',
      key: 'hero',
      effects: [{ effectId: 'fade-in' }],
    },
  ],
  effects: {
    'fade-in': {
      duration: 1000,
      fill: 'backwards',
      keyframeEffect: {
        name: 'fade-in',
        keyframes: [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
      },
    },
  },
};

Interact.create(config);
```

```html
<interact-element data-interact-key="hero">
  <div class="hero-content">Welcome to our site!</div>
</interact-element>
```

## Example Pages

### 🎬 [Entrance Animations](entrance-animations.md)

Perfect for landing pages and content reveals.

- [**Fade Animations**](entrance-animations.md#basic-fade-animations) - Opacity transitions
- [**Slide Animations**](entrance-animations.md#slide-animations) - Directional movement
- [**Scale Animations**](entrance-animations.md#scale-animations) - Size transitions
- [**Rotate Animations**](entrance-animations.md#rotate-animations) - Rotation effects
- [**Sequential Animations**](entrance-animations.md#sequential-animations) - Multi-step animations
- [**Preventing FOUC**](entrance-animations.md#preventing-flash-of-unstyled-content-fouc) - Hide entrance targets until they animate

### 🖱️ [Click Interactions](click-interactions.md)

Interactive elements that respond to clicks (and, by default, keyboard activation).

- [**Button Feedback**](click-interactions.md#button-feedback) - Visual feedback on press
- [**Toggle States**](click-interactions.md#toggle-states) - On/off interactions
- [**Progressive Disclosure**](click-interactions.md#progressive-disclosure) - Reveal content
- [**Action Confirmations**](click-interactions.md#action-confirmations) - Success states
- [**Modal & Dialog Triggers**](click-interactions.md#modal--dialog-triggers) - Open and close overlays
- [**Menu Interactions**](click-interactions.md#menu-interactions) - Mobile menus and dropdowns

### 🎯 [Hover Effects](hover-effects.md)

Subtle feedback for interactive elements.

- [**Card Hover Effects**](hover-effects.md#card-hover-effects) - Elevation and highlighting
- [**Button Hover States**](hover-effects.md#button-hover-states) - Interactive feedback
- [**Image Overlays**](hover-effects.md#image-overlays) - Content reveals
- [**Navigation Hovers**](hover-effects.md#navigation-hovers) - Menu interactions
- [**Accessibility**](hover-effects.md#accessibility) - Focus behavior and reduced motion

### 📋 [List Patterns](list-patterns.md)

Comprehensive patterns for lists and dynamic content.

- [**Entrance Animations**](list-patterns.md#entrance-animations) - Fade, slide, scale effects
- [**Staggered Effects**](list-patterns.md#staggered-effects) - Progressive delays and waves
- [**Hover Interactions**](list-patterns.md#hover-interactions) - Card lifts, zooms, overlays
- [**Dynamic Management**](list-patterns.md#dynamic-list-management) - Add/remove animations
- [**Infinite Scroll**](list-patterns.md#infinite-scroll) - Load more patterns
- [**Grid Layouts**](list-patterns.md#grid-layouts) - Responsive grids
- [**Real-World Examples**](list-patterns.md#real-world-examples) - E-commerce and more

### 🎼 Sequence Animations

Coordinated multi-element animations with staggered timing via `Interaction.sequences`.

- [**Staggered List Entrance**](list-patterns.md#sequence-based-staggering) - Easing-driven stagger for list items
- [**Cross-Element Orchestration**](../guides/sequences.md#cross-element-sequences) - Effects targeting different keys in one sequence
- [**Click-Triggered Sequence**](../guides/sequences.md#click-triggered-multi-element-orchestration) - Button-triggered multi-element cascade
- [**Easing Comparison**](../guides/sequences.md#what-is-a-sequence) - Linear vs quadIn vs sineOut offset curves

## More Patterns in the Guides

Topics without a dedicated example page are covered in the guides and the interactive docs:

- **Scroll animations** - [`viewProgress` in Understanding Triggers](../guides/understanding-triggers.md#6-viewprogress-trigger) and the live [viewProgress chapter](https://wix.github.io/interact/docs/chapters-v2/viewprogress.html)
- **Pointer-driven animations** - [`pointerMove` in Understanding Triggers](../guides/understanding-triggers.md#7-pointermove-trigger) and the live [pointerMove chapter](https://wix.github.io/interact/docs/chapters-v2/pointermove.html)
- **Responsive interactions** - [Conditions and Media Queries](../guides/conditions-and-media-queries.md) and the live [Responsive design chapter](https://wix.github.io/interact/docs/chapters-v2/responsive-design.html)
- **Chained animations** - [`animationEnd` in Understanding Triggers](../guides/understanding-triggers.md#8-animationend-trigger) and the live [animationEnd chapter](https://wix.github.io/interact/docs/chapters-v2/animationend.html)
- **State management** - [State Management](../guides/state-management.md)
- **Text splitting** - [Plugins → `@wix/splittext`](../guides/plugins.md#example-wixsplittext)

## Code Templates

### Basic Templates

```typescript
// Entrance animation template
const entranceConfig = {
  interactions: [
    {
      trigger: 'viewEnter',
      key: 'element',
      params: { threshold: 0.1 },
      effects: [{ effectId: 'entrance-effect' }],
    },
  ],
  effects: {
    'entrance-effect': {
      duration: 800,
      easing: 'ease-out',
      fill: 'backwards',
      keyframeEffect: {
        name: 'entrance-effect', // Put your effect's name here
        keyframes: [
          // Add your keyframes here
        ],
      },
    },
  },
};

// Hover interaction template
const hoverConfig = {
  interactions: [
    {
      trigger: 'hover',
      key: 'element',
      effects: [{ effectId: 'hover-effect' }],
    },
  ],
  effects: {
    'hover-effect': {
      duration: 200,
      keyframeEffect: {
        name: 'hover-effect', // Put your effect's name here
        keyframes: [
          // Add your hover keyframes here
        ],
      },
    },
  },
};
```

## Next Steps

- **Try the Examples** - Copy and modify examples for your use case
- **Validate your configs** - Run [`@wix/interact-validate`](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) in tests or CI
- **Read the Guides** - Understand the concepts behind the examples

For more detailed information, see the [API Reference](../api/README.md) or [Integration Guides](../integration/README.md).
