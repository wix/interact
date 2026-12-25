---
name: Guided Interaction Builder
overview: Plan 3 of 3 — a new standalone app in apps/ that introduces Interact by teaching interaction authoring through a working example, one editable decision at a time. It lives alongside the playground and does not change or replace it; the playground stays the full editor for experienced authors, and the guided app hands its config over when a learner outgrows the lessons.
todos:
  - id: guided-scaffold
    content: Create the apps/learn workspace, its build, dev, test and deploy wiring.
    status: pending
  - id: guided-card
    content: Build the editable sentence, four-step card lesson and responsive preview layout.
    status: pending
  - id: guided-state
    content: Keep lesson progress, guided edits, JSON and the playground handoff on one draft without losing changes.
    status: pending
  - id: guided-scenes
    content: Give the learning app its own scene set, each with a working lesson attached.
    status: pending
  - id: guided-options
    content: Cover the config options the lessons teach, with preset schemas, SplitText and contextual validation.
    status: pending
  - id: guided-runtime
    content: Align live preview, replay, reduced motion and clean config export.
    status: pending
  - id: guided-verify
    content: Test lesson navigation, accessibility, config round-trips and deployment; write the spec.
    status: pending
isProject: false
---

# Plan 3 — Guided interaction builder

A dedicated introduction to Interact for people meeting it for the first time: open on a working example and explain how each choice changes the preview and the JSON. It ships as its own app, `apps/learn`, next to [apps/playground](apps/playground/) and [apps/demo](apps/demo/). The playground is not modified, rebuilt or replaced — it remains the full-coverage editor, and the learning app links out to it with the config in hand.

The tradeoff of a guided flow is more steps for experienced authors, so **Edit JSON** and **Open in the playground** are reachable from the first screen.

## 1. Stand up the new app

- Add `apps/learn/` as a Yarn workspace named `@wix/interact-learn`, private, `type: module`, with `dev`, `build` (`tsc && vite build`), `preview`, `lint` (`tsc --noEmit`) and `test` (`vitest run`) scripts, mirroring [apps/playground/package.json](apps/playground/package.json). Depend on `@wix/interact`, `@wix/interact-validate`, `@wix/motion-presets` and `@wix/splittext`.
- Copy the source-alias block from [apps/playground/vite.config.ts](apps/playground/vite.config.ts) so the app runs against workspace sources, keep `base: process.env.VITE_BASE || '/'`, and use a free dev port (4176).
- Add `dev:learn` to the root [package.json](package.json) scripts. The root `build` already covers `apps/*`; confirm the new workspace builds in that sweep and that `yarn lint` and `yarn format:check` accept it without new ignores.
- Extend [.github/workflows/interactdocs.yml](.github/workflows/interactdocs.yml): build `@wix/interact-learn` with `VITE_BASE: /interact/learn/`, create `_site/learn`, copy `apps/learn/dist/*` into it, and update the site-structure comment. Leave the existing `/playground/` steps untouched.
- Link the app from the places that send people to the playground today — the [website](apps/website/) landing and examples pages and the docs navigation — as the "start here" entry point, with the playground presented as the next step.
- Name custom elements with a `learn-` prefix (`learn-app`, `learn-stage`, `learn-lesson`) so nothing collides with the playground's `pg-` elements if both are ever loaded on one page.

## 2. Build the first lesson end to end

- Start with a polished product card scene and a visible instruction: **Hover over the card to zoom its image.** Keep the sentence "When I hover over **Card**, scale **Image** to **105%**" above the preview. Selecting a phrase opens the corresponding control.
- Guide users through four revisitable steps: **Trigger** — choose the source and event; **Target** — highlight the element that changes; **Effect** — adjust motion and timing; **Test & export** — try the gesture, compare reduced motion and copy the config. Show how changing the target from `card-image` to `card-title` changes both the result and the highlighted JSON field.
- Offer **Add another interaction**, **Choose another example** and **Start blank**. Never require a particular gesture to advance. Preserve edits when going back, switching modes or returning to a lesson. Reset only on explicit request.

## 3. Give the preview and instructions a shared layout

- Build the shell around a large live example, one focused question beside it and a compact step indicator. Borrow the reading order of [first-interaction.md](apps/docs/content/getting-started/first-interaction.md) and the [docs palette](apps/docs/design-system/docs/docs-tokens.css): warm charcoal surfaces, light text, gold active steps and monospace config names. The playground's [theme.css](apps/playground/src/styles/theme.css) is a useful reference for tokens, but this app gets its own stylesheet rather than a shared one.
- Keep Replay, Full screen and Code outside the example. On narrow screens, stack the preview over the current question. Use labeled controls, visible keyboard focus, accessible step announcements and a keyboard alternative to picking elements on the stage. Keep inactive steps out of the tab order.
- Show the field changed by the last action in a JSON panel, with a switch to the full editable JSON. [pg-json-panel.ts](apps/playground/src/components/json-panel/pg-json-panel.ts) and its highlighter are a reference implementation to adapt, not a dependency.

## 4. Give each preview component a teaching purpose

The app owns its scenes: copy only the templates, CSS and assets the lessons need out of [apps/playground/src/library/](apps/playground/src/library/) into `apps/learn/src/scenes/`, and extend the [ComponentDefinition](apps/playground/src/library/types.ts) shape with a starter config, gesture hint, suggested edit and expected result. Keep element keys, IDs and list selectors identical to the playground's so a config authored here opens there unchanged. Each lesson changes an actual config value, with no hidden animation producing the result.

- **Card and navigation:** distinguish source from target, then compare hover with keyboard-accessible interest.
- **Header and carousel:** toggle a disclosure with activation, then animate a slide caption after another effect ends. Provide working slide controls and a resolvable `carousel-title` target.
- **List and grid:** compare a staggered sequence with per-item targeting, then add a container condition and resize the scene.
- **Hero and figure:** switch a SplitText reveal from words to characters, then adjust a scroll-linked image's range. Offer pointer tracking as an alternate exercise.
- Show match counts and explain missing targets without silently changing imported configs.
- If the copied scenes start drifting from the playground's, extract them into a shared internal workspace package in a follow-up rather than cross-importing between two apps.

## 5. Make the taught options editable without JSON

- Keep one Web Components editor over a small store of the app's own ([PlaygroundStore.ts](apps/playground/src/store/PlaygroundStore.ts) and [reducer.ts](apps/playground/src/store/reducer.ts) are the pattern to follow). Separate lesson progress, preview settings and incomplete drafts from exportable config. Address inline items and references by location. Navigation must not consume undo history or restart playback.
- Map the [trigger types](packages/interact/src/types/triggers.ts) to plain-language controls for `hover`, `click`, `interest`, `activate`, `viewEnter`, `viewProgress`, `pointerMove` and `animationEnd`, including the parameters the lessons reach. Offer key, selector and list targeting. Explain incompatible choices before replacing settings.
- Cover the [effect](packages/interact/src/types/effects.ts) and [config](packages/interact/src/types/config.ts) options the lessons teach — timing, scrub ranges, pointer smoothing, keyframe properties, state actions, both transition formats, conditions, sequences and reduced-motion policy — in expandable sections. Options beyond the lessons stay editable through the JSON panel; the app does not duplicate the playground's exhaustive inspector.
- Generate preset controls from [preset schemas](packages/motion-presets/src/library/) for the categories the lessons use. Add the serializable [SplitText options](packages/splittext/src/types.ts) the text lesson needs. Preserve custom plugin JSON on import and identify features requiring external code; do not execute user JavaScript.
- **Open in the playground** hands the current config over for full editing. Carry it in the URL hash and fall back to copy-to-clipboard with instructions. This is the one place the playground may gain a small additive change — accepting a config from the URL hash on load — and it must not alter existing playground behavior.

## 6. Verify what users see and export

- Apply [config validation](packages/interact-validate/src/index.ts) and [SplitText validation](packages/interact-validate/src/splittext.ts) consistently to guided edits, JSON edits and imports. Route errors to the relevant step and field, keep the last valid preview, accept omitted `effects` and export only plain `InteractConfig`.
- Align generated CSS, runtime settings and [SplitText registration](packages/splittext/src/plugin/index.ts) in the app's Interact manager; [InteractManager.ts](apps/playground/src/interact/InteractManager.ts) shows the lifecycle, including cleanup between examples.
- Add tests for all starters and targets, control coverage, Back/Next, undo, mode switching, invalid drafts and lossless JSON round-trips. In a browser, complete the card lesson by keyboard, edit the JSON midway, export, re-import, then hand off to the playground and confirm the config opens unchanged. Verify touch layouts, reduced motion, scroll and SplitText replay.
- Write `apps/learn/SPEC.md` in the style of [apps/playground/SPEC.md](apps/playground/SPEC.md), and add the app to the project map and CLI commands in [AGENTS.md](AGENTS.md). Run `nvm use`, then the learn workspace tests, lint and build, plus the playground's tests to prove it is untouched. Smoke-test the deployed `/learn/` base path.
