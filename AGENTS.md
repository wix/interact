# Agent Guidelines

## Repository Overview

A monorepo for Wix's web animation and interaction libraries, built on the native Web Animations API. Human contributors: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

### Project Map

| Project   | Package                  | Directory                     | Entry points                                                      |
| --------- | ------------------------ | ----------------------------- | ----------------------------------------------------------------- |
| Motion    | `@wix/motion`            | `packages/motion/`            | `@wix/motion`                                                     |
| Interact  | `@wix/interact`          | `packages/interact/`          | `@wix/interact`, `@wix/interact/react`, `@wix/interact/web`       |
| Presets   | `@wix/motion-presets`    | `packages/motion-presets/`    | `@wix/motion-presets`, `@wix/motion-presets/browser`              |
| Validate  | `@wix/interact-validate` | `packages/interact-validate/` | `@wix/interact-validate`, `@wix/interact-validate/splittext`      |
| SplitText | `@wix/splittext`         | `packages/splittext/`         | `@wix/splittext`, `@wix/splittext/react`, `@wix/splittext/plugin` |

### Dependency Graph

```
@wix/motion              ← core animation layer
    ↑ (dependency)
    ├── @wix/interact          ← declarative interaction layer
    └── @wix/motion-presets    ← ready-made presets

@wix/interact (peer)     @wix/splittext (optional peer, types only, for /splittext)
        ↑                        ↑
        └──── @wix/interact-validate ────┘   ← static config validation

@wix/splittext           ← standalone; no @wix/motion or @wix/interact dependency
```

`@wix/splittext/plugin` is an Interact plugin that does **not** import `@wix/interact`; it is typed against Interact's plugin shapes structurally and registered by the consumer with `Interact.use('splitText', …)`.

### Motion (`@wix/motion`)

Core animation toolkit. Provides low-level APIs for running animations via the Web Animations API and CSS, including scroll-driven (ViewTimeline) and pointer-based animations. Uses `fastdom` to batch DOM reads/writes and reduce layout thrashing.

### Interact (`@wix/interact`)

Declarative, configuration-driven interaction library built on top of `@wix/motion`. Lets you wire animations to triggers via JSON config. Ships three entry points: vanilla JS (`@wix/interact`), React (`@wix/interact/react`), and Custom Elements (`@wix/interact/web`).

Concepts to know before editing config-related code or docs:

- **Triggers**: nine, listed in `packages/interact/docs/api/types.md#triggertype`. `scrollState` is a discrete enter/leave trigger driven by a scroll position (`offset`, `direction`, `axis`, `scroller`); see `packages/interact/rules/scrollstate.md`.
- **`reducedMotionPolicy`** (`'collapse'` default, `'ignore'`, `'cancel'`, or an effect id) is set on interactions, sequences and effects (most specific wins), never on the config root. Instance-wide defaults go through `Interact.setup()` / `Interact.create()` options, alongside `forceReducedMotion`.
- **Plugins**: `Interact.use(name, plugin, { defer })` handles `$<name>` fields on interactions and effects; deferred plugins wait for `Interact.ready(name, key?)`.
- **`configIndex`**: keeps the CSS and ids of several configs on one page from colliding; `create()` and `generate()` must get the same index.
- **`generate(config, options)`**: SSR/FOUC CSS. The options bag is `{ useFirstChild, plugins, configIndex, reducedMotionPolicy, forceReducedMotion }`; the reduced-motion values must match the runtime instance. A bare boolean is the legacy `useFirstChild` form.
- **Generated-CSS marker**: put `generate()`'s output in `<style data-interact-style="<configIndex>">` (`"0"` without an index), or pass `Interact.create(config, { hasGeneratedCSS: true })` when it is a linked stylesheet. Otherwise the runtime also plays the `scrollState` effects that CSS already drives.

### Presets (`@wix/motion-presets`)

Ready-made animation presets for `@wix/motion`, organized in five categories: entrance, ongoing, scroll, mouse, and background-scroll (experimental). Each preset is a separate module under `src/library/`. Consumed via `registerEffects()`. The `/browser` entry is a self-contained ES module with `@wix/motion` inlined, for CDN use without a bundler.

### Validate (`@wix/interact-validate`)

Zod-powered validator for `@wix/interact`'s `InteractConfig` (schema, referential, and semantic checks). Needs no DOM — suitable for CI, build steps, and LLM-output validation. `@wix/interact` is a peer dependency used for two things: its config **types**, kept in sync with the schemas by the compile-time drift guard in `test/type-parity.spec.ts`, and, at runtime, `Interact.getRegisteredEffect()` in `src/semantic/namedEffectParams.ts`, which checks `namedEffect` parameters against presets registered on `Interact` in the same process (unregistered `type` names are not checked). The `/splittext` entry validates SplitText options and plugin config against the optional `@wix/splittext` peer. Agent rules live at `packages/interact/rules/validate.md`.

### SplitText (`@wix/splittext`)

Lightweight, accessible text splitting utility. Splits element text into animatable `<span>` wrappers at the character, word, line, or sentence level. Uses `Intl.Segmenter` for locale-aware segmentation and the Range API for accurate line detection. Ships three entry points: vanilla JS (`@wix/splittext`), React (`@wix/splittext/react`), and the Interact plugin (`@wix/splittext/plugin`, see above). Pairs naturally with `@wix/motion` for staggered entrance animations.

## Repository Map

| Path                 | What it is                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/demo/`         | Vite workspace (`@wix/interact-demo`) for trying the packages locally.                                                                                                                                                                                                                                                                                |
| `apps/docs/`         | Documentation site (`@wix/interact-docs`), deployed to `/docs/`. `scripts/build.js` renders the Markdown chapters in `content/`, ordered by `navigation.yaml`, through EJS `templates/` into the ignored `dist/`; live demos are in `visual-examples/`. Read `apps/docs/README.md` and the visual-example rules in `apps/docs/.claude/skills/` first. |
| `apps/playground/`   | Vite workspace (`@wix/interact-playground`), deployed to `/playground/`.                                                                                                                                                                                                                                                                              |
| `apps/website/`      | Static landing and examples site (`@wix/interact-website`). See `apps/website/AGENTS.md`.                                                                                                                                                                                                                                                             |
| `packages/*/docs/`   | Markdown docs and API references for Interact and Motion. `packages/interact/docs/api/` is also the source of the docs site's API Reference, so its links into the guides must resolve through `apps/docs/scripts/routes.js`. The rest is not built into site pages.                                                                                  |
| `packages/*/rules/`  | Agent rules (see below).                                                                                                                                                                                                                                                                                                                              |
| `skills/interactor/` | The interactor agent skill (`SKILL.md`, references, examples, evals); `skills/interactor.skill` is its packaged archive.                                                                                                                                                                                                                              |
| `docs/`              | Design notes (e.g. `reduced-motion-design.md`): historical rationale, not the API contract.                                                                                                                                                                                                                                                           |
| `scripts/`           | `build-landing.sh` (website libs), `generate-llms.mjs` (`llms.txt` / `llms-full.txt`).                                                                                                                                                                                                                                                                |
| `CHANGELOG.md`       | Single changelog with a section per package.                                                                                                                                                                                                                                                                                                          |

### Rules Index

| Folder                                   | Contents                                                                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/interact/rules/`               | `full-lean.md`, `integration.md`, per-trigger rules (`click`, `hover`, `viewenter`, `viewprogress`, `pointermove`, `scrollstate`), `plugins.md`, `validate.md` |
| `packages/motion/rules/`                 | `motion-main.md`, `waapi.md`, `css-generation.md`, `scrub-scenes.md`, `sequences.md`, `custom-effects.md`                                                      |
| `packages/motion-presets/rules/presets/` | `presets-main.md` plus one reference per category (entrance, ongoing, scroll, mouse)                                                                           |

Only the Interact rules are deployed, to `https://wix.github.io/interact/rules/`, and indexed by the generated `llms.txt` / `llms-full.txt`.

## CLI Commands

Always run `nvm use` before executing any CLI commands to ensure the correct Node.js version is active.

```bash
nvm use
# then run your command, e.g.:
yarn build             # build all packages, then apps
yarn test              # run tests in every package (not scripts/)
yarn test:e2e          # Playwright e2e in motion and interact (run `npx playwright install` in the package once)
yarn lint              # eslint, zero warnings allowed
yarn format            # prettier --write
yarn format:check      # prettier --check (skips apps/docs content, visual-examples, README and most of design-system)
yarn dev:demo          # demo app (Vite)
yarn dev:docs          # build, serve and rebuild the docs site on http://localhost:4173 (run `yarn build` first)
yarn build:docs        # generate apps/docs/dist/ (run `yarn build` first)
yarn test:docs         # build the docs site and check snippets, links, routes and search (run `yarn build` first)
yarn dev:website       # website on http://localhost:3000
yarn serve             # website via http-server on port 3000 (serve:public binds 0.0.0.0)
yarn generate:llms     # regenerate llms.txt and llms-full.txt (gitignored)
```

Run a single workspace with `yarn workspace <package-name> <script>`, e.g. `yarn workspace @wix/interact test`.
