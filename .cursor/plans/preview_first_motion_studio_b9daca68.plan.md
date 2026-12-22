---
name: Preview First Motion Studio
overview: Plan 1 of 3 — a canvas-first workspace for authors who tune and compare motion repeatedly. This is the recommended alternative for full visual config editing; implement independently of the gallery and guided plans.
todos:
  - id: studio-shell
    content: Prototype Pick/Play and the responsive editor around a working card-grid interaction.
    status: pending
  - id: studio-model
    content: Implement lossless inline/shared editing, validation, component drafts and plain config export.
    status: pending
  - id: studio-controls
    content: Complete field, preset, reduced-motion and SplitText controls with explicit compatibility states.
    status: pending
  - id: studio-stage
    content: Refresh all eight scenes and align live preview, targeting and timeline.
    status: pending
  - id: studio-verify
    content: Add coverage and browser checks, update the spec and verify the workspace build.
    status: pending
isProject: false
---

# Plan 1 — Preview-first motion studio

Best for frequent authors. Keep the preview visible while editing complex interactions. The tradeoff is a denser first screen than the gallery or guided alternatives.

## 1. Make the stage the workspace

- Rework [pg-app.ts](apps/playground/src/components/app/pg-app.ts), [theme.css](apps/playground/src/styles/theme.css) and [pg-stage.ts](apps/playground/src/components/stage/pg-stage.ts). Use graphite panels, crisp dividers, one bright selection accent, readable labels and aligned numeric controls. Keep a collapsible interaction outline on the left, contextual inspector on the right and resizable Timeline/JSON dock below. On small screens, show one drawer at a time.
- Open on a working card interaction. **Pick** outlines a source or target and shows its key, selector and match count. **Play** removes overlays so the component receives real input. Include keyboard selection via the outline, replay, reset, width and reduced-motion preview controls.
- First working flow: select a card grid → pick one card’s image → apply a hover effect to each matching image → adjust timing → replay → copy JSON. Keep focus and preview position while tuning values.

## 2. Make every supported option editable

- Keep the existing Web Components and store. In [types.ts](apps/playground/src/types.ts) and [reducer.ts](apps/playground/src/store/reducer.ts), address selections by exact config location, including inline items and repeated references. Distinguish **Edit shared definition** from **Override here**. Support reorder, duplicate, detach, safe rename/delete and undo. Keep drafts per component instead of wiping work on switch.
- Map [config](packages/interact/src/types/config.ts), [triggers](packages/interact/src/types/triggers.ts) and [effects](packages/interact/src/types/effects.ts) to controls in the [inspector](apps/playground/src/components/inspector/). Cover the eight working triggers (`hover`, `click`, `interest`, `activate`, `viewEnter`, `viewProgress`, `pointerMove`, `animationEnd`) and their parameters. Group source and target keys, free selectors, list targeting, time/scrub/state options, keyframe properties and composition, both transition formats, conditions, sequences, references and overrides. Show inherited reduced-motion policy and replacement effect at every valid scope.
- Replace hard-coded options in [pg-named-effect-picker.ts](apps/playground/src/components/inspector/pg-named-effect-picker.ts) with searchable controls driven by [preset exports and schemas](packages/motion-presets/src/library/), including background scroll. Cover units, ranges, enums and defaults. Add all serializable [SplitText options](packages/splittext/src/types.ts) on interactions and effects, with matching text targets.
- Share validation across file import, JSON drafts and GUI edits using [Interact Validate](packages/interact-validate/src/index.ts) and [its SplitText entry](packages/interact-validate/src/splittext.ts). Add workspace dependencies in [package.json](apps/playground/package.json). Accept omitted `effects`, keep invalid drafts separate from the last working preview, and link issues to fields. Preserve unknown plugin JSON and flag external code requirements. Export plain `InteractConfig` only.
- Keep changes in the playground. No library changes or custom JS execution.

## 3. Replace placeholders with usable scenes

- Refresh all eight [templates and styles](apps/playground/src/library/): product card, editorial list, portfolio grid, campaign hero, captioned figure, site header, navigation and working horizontal carousel. Use local imagery, realistic copy, responsive layouts, layered media and selectable text. Preserve existing IDs and selectors; fix `carousel-title` and test every declared target against the rendered DOM.
- In [InteractManager.ts](apps/playground/src/interact/InteractManager.ts), synchronize generated CSS, runtime options and [SplitText registration](packages/splittext/src/plugin/index.ts). Clear stale styles and animations on teardown. Rebuild only for relevant changes. Provide genuine scroll space and distinguish stage width from viewport media queries.
- Make [TimelineEngine.ts](apps/playground/src/timeline/TimelineEngine.ts) resolve the correct list items, sequences and overrides. Show time tracks for timed motion, progress for scrub effects and live-only labels where simulation would mislead. Restore live input on exit.

## 4. Acceptance

- Add playground tests for field and preset coverage, inline and shared round-trips, unknown plugins, invalid drafts and all component targets. Verify keyboard-only picking, visible focus, touch drawers, reduced motion, scroll, SplitText and timeline handoff in a browser.
- Update [SPEC.md](apps/playground/SPEC.md). Run `nvm use`, then the playground workspace tests, lint and build; smoke-test the deployed `/playground/` base path.
