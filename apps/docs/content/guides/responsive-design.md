---
pills:
  cascading: Cascading effects
  signals: Multiple signals
  swapping: Swapping models
  practices: Best practices
---

# Responsive animation design

Conditions let you adapt interactions to different screen sizes and user preferences without duplicating your entire animation system. A condition is a named predicate you declare once in the config's `conditions` map and then reference by name from an interaction, a sequence, or a single effect entry.

This page covers the three patterns you reach for most often: cascading effect variants across breakpoints, gating one interaction behind several signals at once, and swapping the interaction model entirely between mobile and desktop. For the mechanics of conditions themselves, see [understanding conditions](understanding-conditions.md).

## Cascading effects {#cascading}

Effects in the same `effects` array cascade like CSS: when several of them target the same element and animate the same output, whichever conditions match decide what runs, and the entry placed later wins. [Effects array and cascading logic](effects-array.md) has the full rules.

For responsive variants this means writing the base effect first, with no conditions, then layering more specific breakpoint overrides after it.

> [!WARNING]
> Cascading happens only between entries in one interaction's `effects` array. Put the conditions on the effect entries, not on the interaction — a condition on the interaction gates the whole interaction on or off instead of layering variants inside it.

### Example: mobile-first card slide-in {#ex-card}

```ts Config
const responsiveConfig: InteractConfig = {
  conditions: {
    tablet: {
      type: 'media',
      predicate: '(min-width: 768px)',
    },
    desktop: {
      type: 'media',
      predicate: '(min-width: 1024px)',
    },
  },

  effects: {
    'slide-mobile': {
      keyframeEffect: {
        name: 'slide-mobile',
        keyframes: [
          { transform: 'translateY(100%)' },
          { transform: 'translateY(0)' },
        ],
      },
      duration: 600,
      easing: 'backOut',
    },
    'slide-tablet': {
      keyframeEffect: {
        name: 'slide-tablet',
        keyframes: [
          { transform: 'translateY(50%)' },
          { transform: 'translateY(0)' },
        ],
      },
      duration: 400,
      easing: 'ease-in-out',
    },
    'slide-desktop': {
      keyframeEffect: {
        name: 'slide-desktop',
        keyframes: [
          { transform: 'translateY(100px)' },
          { transform: 'translateY(0)' },
        ],
      },
      duration: 400,
      easing: 'ease-out',
    },
  },

  interactions: [
    {
      key: 'product-card',
      trigger: 'viewEnter',
      effects: [
        {
          effectId: 'slide-mobile',
        },
        {
          conditions: ['tablet'],
          effectId: 'slide-tablet',
        },
        {
          conditions: ['desktop'],
          effectId: 'slide-desktop',
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="product-card">
  <article class="product-card">
    <h3>Trail runner</h3>
    <p>Lightweight, all-terrain.</p>
  </article>
</interact-element>
```

> [!RESULT]
> **Result:** The card slides up into place the first time it scrolls into view. On a phone it travels its own full height over 600 ms with a springy overshoot. From 768px the tablet entry takes over: the card starts halfway up and settles in 400 ms. From 1024px the desktop entry wins in turn, moving a fixed 100px with a plain ease-out. Exactly one variant plays at any given width — the last entry whose condition matches.

> [!NOTE]
> **Note:** The order of the array is what makes this work. Reversing it so that `slide-desktop` comes first would leave the unconditional `slide-mobile` entry last, and it would win everywhere.

## Combining multiple responsive signals {#signals}

Responsive animation design is not limited to viewport width. You can combine media conditions and user-preference conditions to gate more advanced effects. When an interaction lists several conditions, all of them must match before it runs.

### Example: gating a hero animation on viewport width {#ex-hero}

```ts Config
const complexConfig: InteractConfig = {
  conditions: {
    desktop: {
      type: 'media',
      predicate: '(min-width: 1024px)',
    },
    'motion-ok': {
      type: 'media',
      predicate: '(prefers-reduced-motion: no-preference)',
    },
  },

  interactions: [
    {
      key: 'hero-animation', // SOURCE
      trigger: 'viewEnter',
      conditions: ['desktop', 'motion-ok'],
      effects: [
        {
          key: 'hero-background', // TARGET
          keyframeEffect: {
            name: 'focus-background',
            keyframes: [
              { transform: 'scale(1.1)', filter: 'blur(2px)' },
              { transform: 'scale(1)', filter: 'blur(0)' },
            ],
          },
          duration: 1200,
          easing: 'ease-out',
        },
        {
          key: 'hero-content', // TARGET
          keyframeEffect: {
            name: 'slide-content',
            keyframes: [
              { opacity: 0, transform: 'translateY(80px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
          },
          duration: 800,
          delay: 400,
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="hero-animation">
  <section class="hero">
    <interact-element data-interact-key="hero-background">
      <img src="/hero.jpg" alt="" />
    </interact-element>
    <interact-element data-interact-key="hero-content">
      <div class="hero__copy">
        <h1>Built for the long run</h1>
        <a href="/shop">Shop the range</a>
      </div>
    </interact-element>
  </section>
</interact-element>
```

> [!RESULT]
> **Result:** On a wide screen, as the hero scrolls into view, the background image pulls back from a slightly blurred 110% crop to a sharp 100% over 1.2 seconds, and the headline and button fade up from 80px below starting 400 ms in. Below 1024px neither effect is created and the hero simply appears.

Use this pattern when the animation should only run in environments that can support it comfortably.

## Swapping interaction models by breakpoint {#swapping}

Sometimes the right responsive behavior is not just a milder or stronger version of the same animation. Sometimes the interaction model itself should change. For example:

- On mobile, a menu should open on tap.
- On desktop, navigation should respond to hover.

In that case, use separate interactions rather than trying to cascade effect variants inside one interaction. Each interaction carries its own trigger and its own condition, so only one of them is ever active.

### Example: tap to open on mobile, hover to open on desktop {#ex-nav}

```ts Config
const navigationConfig: InteractConfig = {
  conditions: {
    mobile: {
      type: 'media',
      predicate: '(max-width: 767px)',
    },
    desktop: {
      type: 'media',
      predicate: '(min-width: 768px)',
    },
  },

  interactions: [
    {
      key: 'menu-toggle', // SOURCE
      trigger: 'activate',
      conditions: ['mobile'],
      effects: [
        {
          key: 'mobile-menu', // TARGET
          keyframeEffect: {
            name: 'mobile-menu-slide',
            keyframes: [
              { transform: 'translateX(-100%)' },
              { transform: 'translateX(0)' },
            ],
          },
          duration: 300,
          easing: 'ease-out',
          triggerType: 'alternate',
          fill: 'both',
        },
        {
          key: 'menu-overlay', // TARGET
          keyframeEffect: {
            name: 'mobile-menu-overlay',
            keyframes: [{ opacity: 0 }, { opacity: 0.5 }],
          },
          duration: 300,
          triggerType: 'alternate',
          fill: 'both',
        },
      ],
    },

    {
      key: 'nav-item', // SOURCE
      trigger: 'hover',
      conditions: ['desktop'],
      effects: [
        {
          key: 'dropdown-menu', // TARGET
          keyframeEffect: {
            name: 'desktop-dropdown',
            keyframes: [
              { opacity: 0, transform: 'translateY(-10px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
          },
          duration: 200,
        },
      ],
    },
  ],
};
```

```html Markup
<interact-element data-interact-key="menu-toggle">
  <button type="button" aria-label="Menu">Menu</button>
</interact-element>

<interact-element data-interact-key="menu-overlay">
  <div class="overlay"></div>
</interact-element>

<interact-element data-interact-key="mobile-menu">
  <nav class="drawer">
    <a href="/shop">Shop</a>
    <a href="/about">About</a>
  </nav>
</interact-element>

<interact-element data-interact-key="nav-item">
  <div class="nav__item">
    <a href="/shop">Shop</a>
    <interact-element data-interact-key="dropdown-menu">
      <div class="dropdown">
        <a href="/shop/shoes">Shoes</a>
        <a href="/shop/packs">Packs</a>
      </div>
    </interact-element>
  </div>
</interact-element>
```

> [!RESULT]
> **Result:** Below 768px, tapping the menu button slides the drawer in from the left over 300 ms while a dark overlay fades to 50% opacity; tapping again plays both in reverse. From 768px the drawer interaction is never created — instead, hovering a navigation item fades its dropdown down into place over 200 ms, and moving the pointer away plays it back out. The two models never overlap, because their conditions are mutually exclusive.

Use this approach when different breakpoints need different triggers, not just different effect strengths.

## Best practices {#practices}

Name conditions for what they mean, not for the number they contain. A name like `desktop-large` or `touch-primary` survives a breakpoint change and reads well at the call site; `min-width-1200` has to be renamed the moment the design shifts.

```ts
// inside conditions
'desktop-large': { type: 'media', predicate: '(min-width: 1200px)' },
'touch-primary': { type: 'media', predicate: '(pointer: coarse)' },
'motion-safe': {
  type: 'media',
  predicate: '(prefers-reduced-motion: no-preference)',
},
```

> [!NOTE]
> **Tip:** Build by progressive enhancement. Start with a baseline interaction that works everywhere, then layer enhancements for devices and contexts that can support them. An effect entry with no conditions always matches, which makes it the natural base of a cascade.

> [!WARNING]
> Put accessibility first. Always provide a motion-safe alternative when the primary interaction depends on animation (see [reduced motion](understanding-conditions.md#reduced)).

## See also

- [Understanding conditions](understanding-conditions.md)
- [Effects array and cascading logic](effects-array.md)
- [Multi-interaction compositions](multi-interaction.md)
- [Entrance animations (viewEnter)](viewenter.md)
- [Click and hover](click-hover.md)
