---
name: Interact Gallery Playground
overview: Plan 2 of 3 — match the Interact website and docs. Start with a gallery of eight working examples, open any example in a focused editor, and export a plain InteractConfig. This is a standalone alternative to Plan 1.
todos:
  - id: gallery-design
    content: Build the branded gallery and focused editor around the hero word-reveal flow.
    status: pending
  - id: gallery-examples
    content: Refresh all eight templates, starter configs and target metadata; verify rendering and input.
    status: pending
  - id: gallery-authoring
    content: Implement per-example drafts and visual editing for all supported config fields, presets and SplitText.
    status: pending
  - id: gallery-preview
    content: Unify validation, live preview, timeline, JSON editing and plain config export.
    status: pending
  - id: gallery-acceptance
    content: Test coverage, round-trips, accessibility and deployment paths; update the playground spec.
    status: pending
isProject: false
---

# Plan 2 — Interact gallery playground

Make the playground feel like the editable counterpart to the Interact Examples page. Visitors can try an effect before learning the controls. Returning authors can skip the gallery with **Resume**, **Start blank** or **Import JSON**.

## 1. Design the gallery and editor together

- Adapt [website tokens](apps/website/assets/css/variables.css) and [docs tokens](apps/docs/design-system/docs/docs-tokens.css) in [theme.css](apps/playground/src/styles/theme.css). Use the `#111` background, warm charcoal panels, fine borders, rounded preview cards and restrained gold highlights for active controls. Use Inter for the interface, JetBrains Mono for config and Geist for preview controls. Keep the existing Web Components and Vit`e build independent of both static sites.
- Rework [pg-app.ts](apps/playground/src/components/app/pg-app.ts) and [pg-component-selector.ts](apps/playground/src/components/toolbar/pg-component-selector.ts) around two views. **Gallery** follows the [Examples page](apps/website/examples.html): a compact Interact header, trigger filters and an image-led grid. Each tile names the component, describes the gesture and offers **Try** and **Customize**. Use still previews until activated; run only one live example at a time.
- **Editor** keeps the selected scene prominent, with the docs’ Full screen, Code and Replay controls outside the animated content. Place an interaction list and expandable settings beside the scene, with Timeline below. On narrow screens, stack preview and settings and keep the active field visible. Returning to the gallery restores filters, scroll position and focus.
- Build one complete flow first: **Hero → Try word reveal → Customize → change words to characters → Replay → Code → Copy JSON**. Use it to verify the visual direction and editing model before refreshing the other seven examples.

## 2. Turn the eight stubs into working examples

- Extend [ComponentDefinition](apps/playground/src/library/types.ts) with thumbnail, gesture hint, starter config and preview sizing. Keep each starter separate from the editable draft. Use the same [component library](apps/playground/src/library/) for gallery previews and editing, with bundled assets, real copy and responsive layouts.
- **Card, list, grid:** product image hover, staggered editorial rows and a portfolio grid with per-item targets. **Hero, figure:** SplitText headline reveal and a scroll-linked image with a separately targetable caption. **Header, navigation, carousel:** a working disclosure, keyboard-accessible link highlights and horizontally scrollable slides with functioning controls.
- Preserve component IDs, keys and existing list selectors. Fix the missing `carousel-title` target. Verify every advertised target resolves, highlight matches on request and explain unmatched imported selectors without rewriting them.

## 3. Expose the full visual editor behind Customize

- In [types.ts](apps/playground/src/types.ts) and [reducer.ts](apps/playground/src/store/reducer.ts), track edits by location in the config. Keep independent session drafts per example, support undo and make reset explicit. Distinguish editing a shared definition from overriding a single use; support inline items, reuse, duplication, ordering and safe rename/delete.
- Organize the [inspector](apps/playground/src/components/inspector/) as **Trigger, Target, Motion, Conditions and Accessibility**. Cover `hover`, `click`, `interest`, `activate`, `viewEnter`, `viewProgress`, `pointerMove` and `animationEnd` with their [parameters](packages/interact/src/types/triggers.ts). Offer both scene picks and free key, selector and list inputs for sources and targets.
- Cover all serializable [effect fields](packages/interact/src/types/effects.ts) and [config options](packages/interact/src/types/config.ts): timing and playback, scrub ranges and pointer smoothing, keyframe properties and composition, state actions and both transition formats, sequences and reference overrides, media/container/selector conditions, and inherited reduced-motion policies or replacement effects. Keep advanced fields discoverable without requiring JSON.
- Drive [preset controls](apps/playground/src/components/inspector/pg-named-effect-picker.ts) from [registered preset schemas](packages/motion-presets/src/library/) across all five categories. Reuse fixes already on master. Add all serializable [SplitText options](packages/splittext/src/types.ts) on interactions and effects. Preserve unknown plugin data in JSON and flag external code requirements without executing custom JavaScript.

## 4. Keep preview, code and export consistent

- Add validation and SplitText dependencies in [package.json](apps/playground/package.json). Use [Interact Validate](packages/interact-validate/src/index.ts) and [SplitText validation](packages/interact-validate/src/splittext.ts) for imports, Code edits and visual controls. Accept configs without an `effects` map, retain invalid drafts beside the last working preview, and link errors to fields. Copy and download only plain `InteractConfig`, never gallery or preview settings.
- In [InteractManager.ts](apps/playground/src/interact/InteractManager.ts), match generated CSS and runtime settings, register [SplitText](packages/splittext/src/plugin/index.ts), clean up on scene changes and avoid restarting playback on panel changes. Provide replay, reduced-motion preview and real scroll space. Distinguish container resizing from viewport media queries.
- In [TimelineEngine.ts](apps/playground/src/timeline/TimelineEngine.ts), resolve sequence and list targets correctly. Show timed tracks, progress for scrub effects and a live-preview indication where timing would be misleading.

## 5. Acceptance criteria

- All eight examples work from gallery to editor and back without losing edits. A blank config and an imported config can reach the same controls. Every supported built-in JSON field is visually editable and survives an unrelated edit and export.
- Add tests for preset and field coverage, template targets, reference overrides, plugin preservation and invalid imports. Verify keyboard and touch operation, reduced motion, narrow layouts, fullscreen focus return, and the hero flow in a browser. Compare gallery and editor styling against the [website](apps/docs/design-system/styleguide.html) and [docs](apps/docs/design-system/docs/docs-styleguide.html) style guides.
- Update [SPEC.md](apps/playground/SPEC.md). Run `nvm use`, then playground tests, lint and build. Check gallery assets and direct editor entry under the deployed `/playground/` base path.
