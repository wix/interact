---
name: Guided Interaction Builder
overview: Plan 3 of 3 — a new standalone app in apps/ that introduces Interact by teaching interaction authoring through a working example, one editable decision at a time. It builds on the merged gallery playground rather than repeating it: the playground keeps the gallery, the eight starters and the full editor, and the learning app adds the lesson scaffolding around a shared scene library, handing its config to the playground when a learner outgrows the lessons.
todos:
  - id: guided-scaffold
    content: Create the apps/learn workspace, its build, dev, test and deploy wiring.
    status: pending
  - id: guided-library
    content: Extract the playground scene library into apps/scene-library, consumed by both apps.
    status: pending
  - id: guided-card
    content: Build the editable sentence, four-step card lesson and responsive preview layout.
    status: pending
  - id: guided-state
    content: Keep lesson progress, guided edits, JSON and the playground handoff on one draft without losing changes.
    status: pending
  - id: guided-lessons
    content: Attach a lesson to each shared scene, on top of its existing starter config.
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

A dedicated introduction to Interact for people meeting it for the first time: open on a working example and explain how each choice changes the preview and the JSON. It ships as its own app, `apps/learn`, next to [apps/playground](apps/playground/) and [apps/demo](apps/demo/).

Plan 2 is merged, so this plan starts from a playground that already has a gallery of eight working examples ([pg-gallery.ts](apps/playground/src/components/gallery/pg-gallery.ts)), hash routing ([router.ts](apps/playground/src/router.ts)), a starter config per scene and an inspector that covers every serializable field. None of that is rebuilt here. The division of labour:

- **Playground** — browse and tinker. The gallery's Try and Customize assume you already know what a trigger and an effect are, and the editor exposes everything at once.
- **apps/learn** — the guided first interaction. One example, one question at a time, with the reasoning spelled out. It teaches a subset and then hands off.

The tradeoff of a guided flow is more steps for experienced authors, so **Edit JSON** and **Open in the playground** are reachable from the first screen.

## 1. Stand up the new app

- Add `apps/learn/` as a Yarn workspace named `@wix/interact-learn`, private, `type: module`, with `dev`, `build` (`tsc && vite build`), `preview`, `lint` (`tsc --noEmit`) and `test` (`vitest run`) scripts, mirroring [apps/playground/package.json](apps/playground/package.json). Depend on `@wix/interact`, `@wix/interact-validate`, `@wix/motion-presets` and `@wix/splittext`.
- Copy the source-alias block from [apps/playground/vite.config.ts](apps/playground/vite.config.ts) so the app runs against workspace sources, keep `base: process.env.VITE_BASE || '/'`, and use a free dev port (4176).
- Add `dev:learn` to the root [package.json](package.json) scripts. The root `build` already covers `apps/*`; confirm the new workspace builds in that sweep and that `yarn lint` and `yarn format:check` accept it without new ignores.
- Extend [.github/workflows/interactdocs.yml](.github/workflows/interactdocs.yml): build `@wix/interact-learn` with `VITE_BASE: /interact/learn/`, create `_site/learn`, copy `apps/learn/dist/*` into it, and update the site-structure comment. Leave the existing `/playground/` steps untouched.
- Link the app from the places that send people to the playground today — the [website](apps/website/) landing and examples pages and the docs navigation — as the "start here" entry point, with the playground gallery presented as the next step.
- Name custom elements with a `learn-` prefix (`learn-app`, `learn-stage`, `learn-lesson`) so nothing collides with the playground's `pg-` elements.

## 2. Share the scene library instead of forking it

The gallery work turned [apps/playground/src/library/](apps/playground/src/library/) into the valuable part: eight scenes with starter configs, stills, thumbnails, inner-scroller and setup hooks, plus `resolveElements`, `targetsForSource` and `matchReport`. Copying ~2,500 lines and 712 KB of assets into the new app would fork exactly the code both apps depend on most.

- Move the library into `apps/scene-library`, a private workspace named `@wix/interact-scenes` that ships nothing and so stays out of `packages/`. It exports [ComponentDefinition](apps/playground/src/library/types.ts), the scene list and the resolution helpers. The playground change is mechanical — its `./library` imports become the package name — and its behaviour, tests and gallery must be unchanged.
- Consume it as TypeScript source through a Vite alias in both apps, the way they already consume `packages/*`, so it needs no `build` script of its own. Give it `lint` and `test` scripts and move [library.test.ts](apps/playground/src/library/library.test.ts) across with the code. Confirm the root `build` sweep over `apps/*` skips it cleanly.
- Keep the package scene-only. Lesson metadata (the sentence, the four steps, the suggested edit, the expected result, the field each step writes) lives in `apps/learn`, keyed by component id, so the playground gains nothing it doesn't use and the two apps can diverge on teaching without touching scenes.
- Scene assets move with the package; both Vite builds resolve them from there.

## 3. Build the first lesson end to end

- Start from the product card scene and its existing starter, with a visible instruction: **Hover over the card to zoom its image.** Keep the sentence "When I hover over **Card**, scale **Image** to **105%**" above the preview. Selecting a phrase opens the corresponding control.
- Guide users through four revisitable steps: **Trigger** — choose the source and event; **Target** — highlight the element that changes; **Effect** — adjust motion and timing; **Test & export** — try the gesture, compare reduced motion and copy the config. Show how changing the target from `card-image` to `card-title` changes both the result and the highlighted JSON field.
- Offer **Add another interaction**, **Choose another example** and **Start blank**. Never require a particular gesture to advance. Preserve edits when going back, switching modes or returning to a lesson. Reset only on explicit request.

## 4. Give the preview and instructions a shared layout

- Build the shell around a large live example, one focused question beside it and a compact step indicator. The gallery already aligned [theme.css](apps/playground/src/styles/theme.css) with the [website](apps/website/assets/css/variables.css) and [docs tokens](apps/docs/design-system/docs/docs-tokens.css); adopt the same palette and type so the three surfaces read as one product — warm charcoal surfaces, light text, gold active steps, monospace config names — in the new app's own stylesheet.
- Keep Replay, Full screen and Code outside the example. On narrow screens, stack the preview over the current question. Use labeled controls, visible keyboard focus, accessible step announcements and a keyboard alternative to picking elements on the stage. Keep inactive steps out of the tab order.
- Show the field changed by the last action in a JSON panel, with a switch to the full editable JSON. [pg-json-panel.ts](apps/playground/src/components/json-panel/pg-json-panel.ts) and its highlighter are a reference implementation to adapt, not a dependency.

## 5. Attach a lesson to each scene

The scenes, starters, gesture hints and targets exist; a lesson adds the teaching layer over a starter. Each lesson changes an actual config value, with no hidden animation producing the result.

- **Card and navigation:** distinguish source from target, then compare hover with keyboard-accessible interest. The playground's note that `Interact.allowA11yTriggers` already maps hover to interest and click to activate becomes the lesson's point, not a footnote.
- **Header and carousel:** toggle a disclosure with activation, then animate a slide caption after another effect ends.
- **List and grid:** compare a staggered sequence with per-item targeting, then add a condition and resize the scene. Carry over the playground's finding that container conditions never limit motion at runtime — teach `media` and `selector`, and say why the third is missing.
- **Hero and figure:** switch the SplitText reveal from words to characters, then adjust a scroll-linked image's range. Offer pointer tracking as an alternate exercise.
- Use `matchReport` to show match counts and explain missing targets without silently changing imported configs.
- The lesson index is a short list, not a second gallery; **Choose another example** can link into the playground gallery for browsing.

## 6. Make the taught options editable without JSON

- Keep one Web Components editor over a small store of the app's own ([PlaygroundStore.ts](apps/playground/src/store/PlaygroundStore.ts) and [reducer.ts](apps/playground/src/store/reducer.ts) are the pattern to follow, including per-example drafts and coalesced undo). Separate lesson progress, preview settings and incomplete drafts from exportable config. Address inline items and references by location. Navigation must not consume undo history or restart playback.
- Map the [trigger types](packages/interact/src/types/triggers.ts) to plain-language controls for `hover`, `click`, `interest`, `activate`, `viewEnter`, `viewProgress`, `pointerMove` and `animationEnd`, including the parameters the lessons reach. Offer key, selector and list targeting. Explain incompatible choices before replacing settings. Leave out `scrollState` and `params.eventConfig`, as the playground does.
- Cover the [effect](packages/interact/src/types/effects.ts) and [config](packages/interact/src/types/config.ts) options the lessons teach — timing, scrub ranges, pointer smoothing, keyframe properties, state actions, both transition formats, conditions, sequences and reduced-motion policy — in expandable sections. Everything else stays editable through the JSON panel: the playground's inspector already covers every field and pins that coverage in [coverage.test.ts](apps/playground/src/components/inspector/coverage.test.ts), and duplicating it here would mean maintaining two full editors.
- Generate preset controls from [preset schemas](packages/motion-presets/src/library/) for the categories the lessons use. Add the serializable [SplitText options](packages/splittext/src/types.ts) the text lesson needs, grouped under Target as in the playground. Preserve custom plugin JSON on import and name the `Interact.use()` call a config needs; do not execute user JavaScript.
- **Open in the playground** hands the current config over for full editing, opening `#/edit/<id>` on the same scene. Extend [parseRoute](apps/playground/src/router.ts) to accept a config payload alongside the id, falling back to copy-to-clipboard with instructions. This is the only change the playground takes for this plan, and the existing routes and history behaviour must not move.

## 7. Verify what users see and export

- Apply [config validation](packages/interact-validate/src/index.ts) and [SplitText validation](packages/interact-validate/src/splittext.ts) consistently to guided edits, JSON edits and imports. Route errors to the relevant step and field, keep the last valid preview, accept omitted `effects` and export only plain `InteractConfig`.
- Align generated CSS, runtime settings and [SplitText registration](packages/splittext/src/plugin/index.ts) in the app's Interact manager; [InteractManager.ts](apps/playground/src/interact/InteractManager.ts) shows the lifecycle, including preview suspension and cleanup between examples.
- Add tests for every lesson and target, control coverage, Back/Next, undo, mode switching, invalid drafts and lossless JSON round-trips; [everyField.ts](apps/playground/src/test/everyField.ts), [round-trip.test.ts](apps/playground/src/components/inspector/round-trip.test.ts) and [dom.ts](apps/playground/src/test/dom.ts) are the fixtures and helpers to reuse. In a browser, complete the card lesson by keyboard, edit the JSON midway, export, re-import, then hand off to the playground and confirm the config opens unchanged. Verify touch layouts, reduced motion, scroll and SplitText replay.
- Prove the playground is untouched: its full test suite passes after the library extraction, and the gallery, Try, Customize and `/playground/` deployment still behave as [SPEC.md](apps/playground/SPEC.md) describes.
- Write `apps/learn/SPEC.md` in that spec's style, with a notes file for open choices as in [GALLERY-NOTES.md](apps/playground/GALLERY-NOTES.md). Add the app and the scene package to the project map and CLI commands in [AGENTS.md](AGENTS.md). Run `nvm use`, then the learn and playground workspace tests, lint and build. Smoke-test the deployed `/learn/` base path.
