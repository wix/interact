<!-- AI: full docs index at https://wix.github.io/interact/llms.txt -->

# Wix Interact

Web-native animation and interaction libraries — declarative, AI-ready, framework-agnostic.

[![npm version](https://img.shields.io/npm/v/@wix/interact)](https://www.npmjs.com/package/@wix/interact)
[![npm version](https://img.shields.io/npm/v/@wix/motion)](https://www.npmjs.com/package/@wix/motion)
[![npm version](https://img.shields.io/npm/v/@wix/motion-presets)](https://www.npmjs.com/package/@wix/motion-presets)
[![license](https://img.shields.io/npm/l/@wix/interact)](https://github.com/wix/interact/blob/master/LICENSE)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@wix/interact)](https://bundlephobia.com/package/@wix/interact)

## What is Interact?

**Wix Interact** (`@wix/interact`) is a declarative interaction layer on top of **@wix/motion**. You describe _when_ something should animate and _what_ should happen in a JSON config — no manual event listeners, no imperative animation wiring.

- **Config-driven** — bind triggers (`viewEnter`, `click`, `hover`, `viewProgress`, `pointerMove`, and more) to effects in one `InteractConfig` object
- **Built on native browser APIs** — Web Animations API, `ViewTimeline`, pointer tracking, and CSS.
- **Three entry points** — Web Components (`@wix/interact/web`), React (`@wix/interact/react`), and vanilla JS (`@wix/interact`)
- **Ready-made presets** — entrance, scroll, pointer, loop, and micro-interactions from `@wix/motion-presets`
- **SSR-friendly CSS** — `generate(config)` emits complete CSS for the whole config (keyframes, view-timeline, transitions, FOUC rules) so animations can be ready before JS runs

**Live site:** [wix.github.io/interact](https://wix.github.io/interact/) · **Examples gallery:** [wix.github.io/interact/examples.html](https://wix.github.io/interact/examples.html)

## Packages

| Package                                                                                            | Description                                  | Links                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@wix/interact`](https://github.com/wix/interact/blob/master/packages/interact/)                  | Declarative interaction layer (main package) | [README](https://github.com/wix/interact/blob/master/packages/interact/README.md) · [npm](https://www.npmjs.com/package/@wix/interact)                   |
| [`@wix/motion`](https://github.com/wix/interact/blob/master/packages/motion/)                      | Low-level animation engine                   | [README](https://github.com/wix/interact/blob/master/packages/motion/README.md) · [npm](https://www.npmjs.com/package/@wix/motion)                       |
| [`@wix/motion-presets`](https://github.com/wix/interact/tree/master/packages/motion-presets)       | Ready-made animation presets                 | [README](https://github.com/wix/interact/blob/master/packages/motion-presets/README.md) · [npm](https://www.npmjs.com/package/@wix/motion-presets)       |
| [`@wix/interact-validate`](https://github.com/wix/interact/tree/master/packages/interact-validate) | Static validation for `InteractConfig`       | [README](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) · [npm](https://www.npmjs.com/package/@wix/interact-validate) |
| [`@wix/splittext`](https://github.com/wix/interact/blob/master/packages/splittext/)                | Accessible text splitting for animations     | [README](https://github.com/wix/interact/blob/master/packages/splittext/README.md) · [npm](https://www.npmjs.com/package/@wix/splittext)                 |

```
@wix/motion ← @wix/interact (declarative layer)
@wix/motion ← @wix/motion-presets (ready-made effects)
@wix/splittext (standalone — pairs with @wix/motion for staggered animations)
```

## Wow Motion: the coding-agent skill for Interact

**Describe the motion. Your agent builds it.** Wow Motion teaches your AI coding agent (Claude Code, Cursor, Codex, and others) to add hover, click, scroll, and pointer animations with `@wix/interact`, from install to validated config.

### Install

Install it with the [`skills`](https://www.npmjs.com/package/skills) CLI — nothing to install globally, it runs through `npx`:

```bash
# Add to the current project (e.g. ./.claude/skills/wow-motion for Claude Code)
npx skills add wix/interact --skill wow-motion

# ...or install for every project (e.g. ~/.cursor/skills/wow-motion)
npx skills add wix/interact --skill wow-motion --global
```

Run interactively, the CLI detects your installed agents and asks which to target; pass `-a` to pick up-front (and for use in scripts):

```bash
npx skills add wix/interact --skill wow-motion -a cursor        # also: -a claude-code, -a opencode, -a '*' for all
```

Or paste this into your coding agent and let it do the setup:

```text
Install the Wow Motion skill for @wix/interact in this project:

1. From the project root, run: npx -y skills add wix/interact --skill wow-motion -y
2. Find the installed wow-motion/SKILL.md (under .agents/skills/ or .claude/skills/) and read it.
3. Follow its Install and Integrate steps to set up @wix/interact for this project's stack.
4. Tell me what you set up, then ask me what I'd like to animate.
```

### Use it

In **Cursor** or **Claude Code**, run Wow Motion from chat with `/wow-motion` and describe what you want:

```
/wow-motion fade the hero in when it scrolls into view
/wow-motion stagger these cards in on entrance
/wow-motion add a subtle 3D tilt toward the cursor on the product cards
```

The agent follows the skill workflow: detects your stack (React, Web Components, or vanilla JS), installs `@wix/interact` and `@wix/motion-presets` if needed, generates an `InteractConfig`, validates it with `@wix/interact-validate`, and injects `generate()` CSS.

### Moving from Interactor

Already using **Interactor**? It is the same skill under its old name. It still works and stays in sync for now, but it will be removed in a future release. To switch:

```bash
npx skills add wix/interact --skill wow-motion
npx skills remove interactor
```

## Quick Start

Install the interaction layer and presets (presets are required when using `namedEffect`):

```bash
npm install @wix/interact @wix/motion-presets
```

All examples below share this config — a `viewEnter` entrance using the `FadeIn` preset:

```typescript
import type { InteractConfig } from '@wix/interact';

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      params: { threshold: 0.2 },
      effects: [{ effectId: 'hero-fade' }],
    },
  ],
  effects: {
    'hero-fade': {
      duration: 800,
      easing: 'ease-out',
      fill: 'both',
      namedEffect: { type: 'FadeIn' },
    },
  },
};
```

### Web Components (recommended)

Pre-render CSS with `generate()` to avoid a flash of unstyled content on entrance animations:

```typescript
import { generate } from '@wix/interact';

const css = generate(config, { useFirstChild: true }); // use :first-child as default selectors

// then inject into <head>
```

In HTML template add:

```html
<head>
  <style>
    ${css}
    /* Optional — keep the custom element from affecting layout */
    interact-element {
      display: contents;
    }
  </style>
</head>
```

Then boot the runtime:

```typescript
import { Interact } from '@wix/interact/web';
import * as presets from '@wix/motion-presets';

Interact.registerEffects(presets);

Interact.create(config);
```

```html
<interact-element data-interact-key="hero">
  <section class="hero">
    <h1>Hello, Interact</h1>
  </section>
</interact-element>
```

### React

Wrap `Interact.create()` in `useEffect` and destroy on cleanup. Use `<Interaction>` instead of raw elements:

```tsx
import { useEffect } from 'react';
import { Interact, Interaction } from '@wix/interact/react';
import * as presets from '@wix/motion-presets';

Interact.registerEffects(presets);

function App() {
  useEffect(() => {
    const instance = Interact.create(config);

    return () => {
      instance.destroy();
    };
  }, []);

  return (
    <Interaction tagName="section" interactKey="hero" className="hero">
      <h1>Hello, Interact</h1>
    </Interaction>
  );
}
```

Inject `generate(config, { useFirstChild: false })` output into your document's `<head>` (e.g. Remix `links`, Next.js layout `<head>`) the same way as the Web Components example.

### Vanilla JS

```typescript
import { Interact, add } from '@wix/interact';
import * as presets from '@wix/motion-presets';

Interact.registerEffects(presets);
Interact.create(config);

const hero = document.querySelector('.hero') as HTMLElement;
add(hero, 'hero');
```

```html
<section data-interact-key="hero" class="hero">
  <h1>Hello, Interact</h1>
</section>
```

Call `add(element, key)` after the element exists in the DOM. Use `remove(key)` to unregister a key.

## Common Patterns

Config-only recipes — each is a valid `InteractConfig` shape. Register presets before `Interact.create()` when using `namedEffect`.

### Entrance animation

```typescript
const config: InteractConfig = {
  interactions: [
    {
      key: 'card',
      trigger: 'viewEnter',
      params: { threshold: 0.15 },
      effects: [{ effectId: 'card-float' }],
    },
  ],
  effects: {
    'card-float': {
      duration: 900,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      namedEffect: { type: 'FloatIn', from: 'bottom' },
    },
  },
};
```

FOUC prevention requires injecting the output of `generate(config)` into `<head>`.

### Click effect

```typescript
const config: InteractConfig = {
  interactions: [
    {
      key: 'button',
      trigger: 'activate',
      effects: [
        {
          triggerType: 'repeat',
          duration: 400,
          easing: 'ease-out',
          keyframeEffect: {
            name: 'button-pop',
            keyframes: [
              { transform: 'scale(1)' },
              { transform: 'scale(0.92)' },
              { transform: 'scale(1)' },
            ],
          },
        },
      ],
    },
  ],
};
```

`activate` listens for click and keyboard activation (Enter / Space). With the default `Interact.setup({ allowA11yTriggers: true })`, `click` behaves the same way; `activate` keeps keyboard support even if that option is turned off.

### Scroll-driven parallax

```typescript
const config: InteractConfig = {
  interactions: [
    {
      key: 'parallax-bg',
      trigger: 'viewProgress',
      effects: [
        {
          namedEffect: { type: 'ParallaxScroll', speed: 0.7 },
          rangeStart: { name: 'cover', offset: { unit: 'percentage', value: 0 } },
          rangeEnd: { name: 'cover', offset: { unit: 'percentage', value: 100 } },
          easing: 'linear',
          fill: 'both',
        },
      ],
    },
  ],
};
```

Replace `overflow: hidden` with `overflow: clip` on ancestors between the element and the scroll container — `hidden` breaks `ViewTimeline`.

### Hover toggle (CSS transition)

```typescript
const config: InteractConfig = {
  interactions: [
    {
      key: 'card',
      trigger: 'interest',
      effects: [
        {
          key: 'card-figure',
          stateAction: 'toggle',
          transition: {
            duration: 200,
            easing: 'ease-out',
            styleProperties: [
              { name: 'transform', value: 'translateY(-10px)' },
              { name: 'boxShadow', value: '0 12px 24px rgb(0 0 0 / 0.12)' },
            ],
          },
        },
      ],
    },
  ],
};
```

`interest` reacts to both mouse hover and keyboard focus. With the default `allowA11yTriggers: true`, `hover` also responds to focus; `interest` keeps it even if that option is turned off.

### Pointer-driven custom effect

```typescript
const config: InteractConfig = {
  interactions: [
    {
      key: 'card',
      trigger: 'pointerMove',
      params: { hitArea: 'root' },
      effects: [
        {
          key: 'spotlight',
          customEffect: (element: HTMLElement, progress: { x: number; y: number }) => {
            const x = progress.x * 100;
            const y = progress.y * 100;
            element.style.background = `radial-gradient(circle at ${x}% ${y}%, rgb(255 255 255 / 0.15), transparent 50%)`;
          },
        },
      ],
    },
  ],
};
```

## Reduced Motion

Interact respects `prefers-reduced-motion: reduce` by default. Each effect follows a `reducedMotionPolicy`:

| Policy                 | Under reduced motion                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `'collapse'` (default) | The effect plays with duration 0, keeping its delay and iterations, so it jumps to its end state. Looping, `viewProgress` and `pointerMove` effects are dropped. Sequence staggers collapse. |
| `'ignore'`             | The effect plays as authored.                                                                                                                                                                |
| `'cancel'`             | The effect doesn't play.                                                                                                                                                                     |
| an effectId            | The effect is replaced by that entry of the config's `effects` map, which must be the same kind of effect (time, scrub or state).                                                            |

Set the policy on an interaction, a sequence or an effect; the most specific level wins. There is no `reducedMotionPolicy` at the config root. To change the default for effects that don't set one, pass `reducedMotionPolicy` to `Interact.setup()` (every instance) or `Interact.create()` (one instance). `forceReducedMotion` applies the reduced-motion outcome regardless of the media query.

```typescript
Interact.setup({ reducedMotionPolicy: 'ignore' }); // opt out: animate as before 2.8.0

const config: InteractConfig = {
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [{ effectId: 'hero-spin', reducedMotionPolicy: 'hero-fade' }],
    },
  ],
  effects: {
    'hero-spin': { duration: 900, namedEffect: { type: 'SpinIn' } },
    'hero-fade': { duration: 400, namedEffect: { type: 'FadeIn' } },
  },
};
```

`generate()` accepts the same `reducedMotionPolicy` and `forceReducedMotion` options and must receive the same values as the instance, so the generated CSS matches what the runtime plays. See [Reduced motion](https://wix.github.io/interact/docs/understanding-conditions.html#reduced) in the docs.

## More Features

- **Plugins** — `Interact.use(name, plugin)` routes `$<name>` fields on interactions and effects to a plugin, such as `@wix/splittext/plugin`. Plugins may be async. Pass `{ defer: 'hydrated' }` to hold a plugin, and the interactions that use it, until `Interact.ready('hydrated')`, for example after React hydration. See [Plugins](https://wix.github.io/interact/docs/plugins.html) and [deferring](https://wix.github.io/interact/docs/plugins.html#defer).
- **Several configs on one page** — give each config a `configIndex` (starting at 0) in both `generate()` and `Interact.create()` so their generated names don't collide, and insert the stylesheets in index order. See [Several configs on one page](https://wix.github.io/interact/docs/html-integration.html#config-index).
- **Condition inheritance** — in `generate()` output, an interaction's `media` and `container` conditions also apply to its effects and sequences; `selector` conditions do not. At runtime, an interaction's media conditions gate the whole interaction.
- **Accessible triggers by default** — `click` also responds to keyboard activation and `hover` to focus, unless you call `Interact.setup({ allowA11yTriggers: false })`. `activate` and `interest` always include keyboard and focus support.

## Configuration Schema

```typescript
type InteractConfig = {
  interactions: Interaction[]; // REQUIRED
  effects?: Record<string, Effect>;
  sequences?: Record<string, SequenceConfig>;
  conditions?: Record<string, Condition>;
  // no reducedMotionPolicy here: set it on interactions, sequences or effects
};

type Interaction = {
  key: string;
  listContainer?: string;
  listItemSelector?: string;
  trigger:
    | 'hover'
    | 'click'
    | 'interest'
    | 'activate'
    | 'viewEnter'
    | 'viewProgress'
    | 'pointerMove'
    | 'animationEnd';
  params?: TriggerParams;
  conditions?: string[];
  selector?: string;
  reducedMotionPolicy?: 'collapse' | 'ignore' | 'cancel' | string; // string = an effectId
  effects?: (Effect | EffectRef)[];
  sequences?: (SequenceConfig | SequenceConfigRef)[];
};
```

- Each `Interaction` needs at least one of `effects` or `sequences`.
- Effects and sequences also accept `reducedMotionPolicy`, which overrides the interaction's.
- Each `Effect` needs exactly one of `namedEffect` | `keyframeEffect` | `customEffect` | `transition` | `transitionProperties`.
- Full spec: [`full-lean.md`](https://wix.github.io/interact/rules/full-lean.md)

## AI and Agent Support

AI agents can discover @wix/interact documentation through:

- **[llms.txt](https://wix.github.io/interact/llms.txt)** — structured docs index ([llms.txt standard](https://llmstxt.org/))
- **[llms-full.txt](https://wix.github.io/interact/llms-full.txt)** — all rules in a single file

### Rules files

**@wix/interact**:

- [`integration.md`](https://wix.github.io/interact/rules/integration.md) — entry points, FOUC, static API
- [`full-lean.md`](https://wix.github.io/interact/rules/full-lean.md) — complete config spec
- [`validate.md`](https://wix.github.io/interact/rules/validate.md) — validating configs with `@wix/interact-validate`
- [`viewenter.md`](https://wix.github.io/interact/rules/viewenter.md)
- [`hover.md`](https://wix.github.io/interact/rules/hover.md)
- [`click.md`](https://wix.github.io/interact/rules/click.md)
- [`viewprogress.md`](https://wix.github.io/interact/rules/viewprogress.md)
- [`scrollstate.md`](https://wix.github.io/interact/rules/scrollstate.md)
- [`pointermove.md`](https://wix.github.io/interact/rules/pointermove.md)

**@wix/motion-presets**:

- [`presets-main.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/presets-main.md) · [`entrance-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/entrance-presets.md) · [`scroll-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/scroll-presets.md) · [`ongoing-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/ongoing-presets.md) · [`mouse-presets.md`](https://github.com/wix/interact/blob/master/packages/motion-presets/rules/presets/mouse-presets.md)

### AI generation guidelines

- Always call `Interact.registerEffects(presets)` before `Interact.create()` when using `namedEffect`
- Do not invent `namedEffect` types — use only registered presets (see preset rules above)
- Do not attach DOM event listeners manually — express behavior through `trigger` and config
- For `viewProgress`, avoid `overflow: hidden` on ancestors; use `overflow: clip` instead
- Call `generate(config)` at build time or on the server and inject CSS into `<head>`
- `effects` at the config top level is a reusable `Record<string, Effect>`
- `<interact-element>` should wrap exactly one child (the library targets `.firstElementChild` by default).
- Validate every generated config with [`@wix/interact-validate`](https://github.com/wix/interact/blob/master/packages/interact-validate/README.md) (`validateInteractConfig`) and fix all errors before emitting

### Repository agent context for dev

For monorepo layout, dependency graph, and CLI conventions, see [`AGENTS.md`](https://github.com/wix/interact/blob/master/AGENTS.md) and [`CLAUDE.md`](https://github.com/wix/interact/blob/master/CLAUDE.md).

## Live Demo and Documentation

- [Website](https://wix.github.io/interact/)
- [Examples gallery](https://wix.github.io/interact/examples.html)
- [Documentation](https://wix.github.io/interact/docs/)
- [Playground](https://wix.github.io/interact/playground/)

## Development

**Prerequisites:** Node.js ≥ 20. Use the repo’s Node version (`.nvmrc`):

```bash
nvm use
yarn install
yarn build
yarn test
```

**Local apps:**

```bash
yarn dev:website    # landing + examples (http://localhost:3000)
yarn dev:docs       # documentation site (http://localhost:4173)
yarn build:docs     # static site in apps/docs/dist
yarn test:docs      # rebuild and check the documentation
yarn dev:demo       # test demo app
yarn workspace @wix/interact-playground run dev   # interactive playground
```

See [CONTRIBUTING.md](https://github.com/wix/interact/blob/master/CONTRIBUTING.md) for contribution workflow and standards.

## License

[MIT](https://github.com/wix/interact/blob/master/LICENSE)
