# Advanced Topics

Where to go for the deeper parts of `@wix/interact`: extending it, generating CSS ahead of time, accessibility, and contributing.

## Extending Interact

- [**Plugins**](../guides/plugins.md) - Run external code from `$`-prefixed config fields with `Interact.use()`, including [async plugins](../guides/plugins.md#async-plugins), [deferring until hydration](../guides/plugins.md#deferring-plugins), and [SSR styling](../guides/plugins.md#ssr-styling-fouc-prevention)
- [**Custom named effects**](https://github.com/wix/interact/blob/master/packages/motion/docs/guides/custom-effects.md) - Write an effect module for `@wix/motion` and register it with [`Interact.registerEffects()`](../api/interact-class.md#interactregistereffectseffects)
- [**Custom effects in configs**](../guides/effects-and-animations.md) - `customEffect` callbacks for behavior that keyframes can't express

## CSS Generation and Performance

- [**`generate()`**](../api/functions.md#generateconfig-options) - Pre-render animations, transitions and scroll-driven timelines as CSS, prevent FOUC, and run [several configs on one page](../api/functions.md#several-configs-matching-runtime-options)
- [**Stagger in generated CSS**](../guides/sequences.md#stagger-in-generated-css) - How sequence offsets compile to CSS
- [**Motion performance guide**](https://github.com/wix/interact/blob/master/packages/motion/docs/guides/performance.md) - Compositor-friendly properties and DOM batching in the underlying engine

## Accessibility

- [**Reduced Motion Policy**](../guides/conditions-and-media-queries.md#reduced-motion-policy) - What effects do when the user prefers reduced motion, and how to override it
- [**Accessible triggers**](../guides/understanding-triggers.md) - `click` and `hover` respond to keyboard and focus by default (`allowA11yTriggers`); `activate` and `interest` do so regardless

## Validation

- [**`@wix/interact-validate`**](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) - Static schema, referential and semantic checks for configs, for CI, build steps and generated configs

## Contributing

- [**Contributing guide**](https://github.com/wix/interact/blob/master/CONTRIBUTING.md) - Development setup, tests, and pull request conventions

For general usage, start with the [Getting Started Guide](../guides/getting-started.md) or [Examples](../examples/README.md).
