# @wix/interact Documentation

Welcome to the complete documentation for the `@wix/interact` package - a powerful, declarative interaction library for creating engaging web animations and effects.

These Markdown pages are the reference documentation. For live, editable demos of each concept, see the [interactive docs site](https://wix.github.io/interact/docs/).

## Package Entry Points

| Entry Point           | Use Case           | Key Exports                                                                 |
| --------------------- | ------------------ | --------------------------------------------------------------------------- |
| `@wix/interact/web`   | Web Components     | `Interact`, `add`, `remove`, `generate`                                     |
| `@wix/interact/react` | React applications | `Interact`, `add`, `remove`, `generate`, `Interaction`, `createInteractRef` |
| `@wix/interact`       | Vanilla JS         | `Interact`, `add`, `remove`, `generate`                                     |

## Table of Contents

### **API Reference**

- [**Core API**](api/README.md) - Main classes and functions
  - [Interact Class](api/interact-class.md) - Main interaction manager
  - [InteractionController](api/interaction-controller.md) - Controller for element interactions
  - [Standalone Functions](api/functions.md) - `add()`, `remove()`, `generate()` (complete CSS generation)
  - [Custom Element](api/interact-element.md) - `<interact-element>` API
  - [Element Selection](api/element-selection.md) - Selection priority and patterns
- [**Type Definitions**](api/types.md) - TypeScript interfaces and types
- [**Config Validation**](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) - `@wix/interact-validate`: static schema, referential, and semantic validation for `InteractConfig`

### **Guides**

- [**Getting Started**](guides/getting-started.md) - Your first interaction
- [**Core Concepts**](guides/README.md)
  - [Understanding Triggers](guides/understanding-triggers.md)
  - [Effects and Animations](guides/effects-and-animations.md)
  - [Configuration Structure](guides/configuration-structure.md)
  - [Custom Elements](guides/custom-elements.md)
  - [Lists and Dynamic Content](guides/lists-and-dynamic-content.md)
  - [State Management](guides/state-management.md)
  - [Conditions & Media Queries](guides/conditions-and-media-queries.md) - including the [Reduced Motion Policy](guides/conditions-and-media-queries.md#reduced-motion-policy)
  - [Sequences & Staggering](guides/sequences.md)
  - [Plugins](guides/plugins.md) - `Interact.use()`, async and deferred plugins, `@wix/splittext`

### **Examples**

- [**Examples**](examples/README.md)
  - [Entrance Animations](examples/entrance-animations.md)
  - [Click Interactions](examples/click-interactions.md)
  - [Hover Effects](examples/hover-effects.md)
  - [List Patterns](examples/list-patterns.md)

### **Integration**

- [**Framework Integration**](integration/README.md)
  - [React Integration](integration/react.md)

### **Advanced**

- [**Advanced Topics**](advanced/README.md) - Extending Interact, CSS generation, accessibility, and validation

## Quick Navigation

### I want to...

**Get started quickly**
→ [Getting Started Guide](guides/getting-started.md)

**Use with React**
→ [React Integration](integration/react.md)

**Understand the concepts**
→ [Core Concepts](guides/README.md)

**See code examples**
→ [Examples & Patterns](examples/README.md)

**Look up API details**
→ [API Reference](api/README.md)

**Integrate with my framework**
→ [Integration](integration/README.md)

**Extend functionality**
→ [Advanced Topics](advanced/README.md)

## Quick Start

Follow [installation and entry points](https://wix.github.io/interact/docs/installation.html) and [your first interaction](https://wix.github.io/interact/docs/first-interaction.html) for React, web components and vanilla JavaScript. The [API reference](api/README.md) is the source for signatures and options and is also available [on the docs site](https://wix.github.io/interact/docs/api.html).

## Version Information

This documentation is for `@wix/interact` v2.9.x. Two changes to know about when upgrading:

- 2.9.0 removed `container` conditions. `Condition.type` is `'media'` or `'selector'`.
- 2.8.0 made reduced motion collapse effects by default. See the [Reduced Motion Policy](guides/conditions-and-media-queries.md#reduced-motion-policy).

The [changelog](https://github.com/wix/interact/blob/master/CHANGELOG.md) lists everything else.

## Feedback

Found an issue with the documentation? Please [open an issue](https://github.com/wix/interact/issues) or contribute improvements via pull request.
