# Getting Started

Start with the [installation guide](https://wix.github.io/interact/docs/chapters-v2/installation.html), then [build your first interaction](https://wix.github.io/interact/docs/chapters-v2/first-interaction.html). Choose the section that matches your project.

- [React](https://wix.github.io/interact/docs/chapters-v2/first-interaction.html#react)
- [Web components](https://wix.github.io/interact/docs/chapters-v2/first-interaction.html#web)
- [Vanilla JavaScript](https://wix.github.io/interact/docs/chapters-v2/first-interaction.html#vanilla)

For offline use, see the [API quick start](../api/README.md#quick-start) and the [example collection](../examples/README.md).

## Common Patterns

### Hover with Scale and Rotation

```javascript
{
    key: 'my-element',
    trigger: 'hover',
    effects: [
        {
            key: 'my-element',
            keyframeEffect: {
                name: 'twist',
                keyframes: [
                    { transform: 'scale(1) rotate(0deg)' },
                    { transform: 'scale(1.1) rotate(5deg)' }
                ]
            },
            duration: 200,
            easing: 'ease-out'
        }
    ]
}
```

### Click to Toggle State

```javascript
{
    key: 'my-button',
    trigger: 'click',
    effects: [
        {
            key: 'my-content',
            effectId: 'expand',
        }
    ]
}
```

### Entrance Animation on Viewport Entry

```javascript
{
    key: 'my-element',
    trigger: 'viewEnter',
    effects: [
        {
            key: 'my-element',
            namedEffect: { type: 'FadeIn' },
            duration: 800,
            easing: 'ease-out'
        }
    ]
}
```

> **Note**: Using `namedEffect` requires registering effects first with `Interact.registerEffects(...)` (presets from `@wix/motion-presets` or your own custom-made effects). See [Installation](https://wix.github.io/interact/docs/chapters-v2/installation.html#presets).

> **Tip**: Call `generate(config)` to produce complete CSS for all interactions — `@keyframes`, animation properties, scroll-driven timelines, state effects, and FOUC-prevention rules. The generated CSS uses attribute selectors, so animations bind reactively as elements appear in the DOM without needing JS-managed DOM references. See [generate() documentation](../api/functions.md#generateconfig-options) for details.
