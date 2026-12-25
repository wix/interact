# Gallery playground — open choices and gaps

Steps 1–5 of the gallery playground plan (gallery and focused editor, the eight working
examples, the full visual editor behind Customize, consistent preview, code and export, and
acceptance) are built. This file records the decisions to revisit and the known gaps. Remove
entries as they are settled; the behaviour itself is described in [SPEC.md](SPEC.md).

## Choices to revisit

- **Try opens the editor instead of playing inside the tile.** Interact finds elements by
  key across the whole page (`Interact.getInstance(key)`), so two live copies of one scene
  would interfere. Try opens the editor in a scene-only mode and replays the example; the
  gallery shows inert stills. This also keeps "one live example at a time" true.
- **Live stills stand in for thumbnails.** The plan's thumbnail field became
  `ComponentDefinition.thumbnail` (layout width and alignment), not a separate image, so tiles
  never drift from the scenes they open. The hook that opens the header's menu in the still
  became `ComponentDefinition.still` in step 4, because Timeline and Pick need it too.
- **The carousel uses `viewEnter` on its slides.** IntersectionObserver clips by the track,
  so slides "enter" as the track scrolls sideways. `innerScroller` keeps the stage from adding
  vertical scroll space. Interest on slides was the fallback; it would hide captions until
  hovered.
- **Try on the header opens the menu.** Replay clicks the selected interaction's source, so
  Try and Customize both start with the panel open.
- **The header panel's 0.55 s close delay is fixed CSS.** A longer closing motion is cut off
  when the panel hides. Tying the delay to the config would mean reading the config in scene
  CSS.
- **Try plays the edited draft, not the original starter.** Settled in step 3: an edited
  tile is marked **Edited** and its Try reads **Try your edit**. **Reset example** in the
  editor brings the starter back, as an undoable step. Revisit if Try should always show
  the starter.
- **Start blank clears whichever example is active.** On first load that is the portfolio
  grid. The clear is undoable, but it may surprise people. Consider asking which example
  to start from.
- **Some editor controls were removed.** The Outline/Inspector toggle buttons and the phone
  drawers are gone, replaced by the stacked phone layout and Full screen.

## Step 3 choices

- **Most of step 3 was already in place** from the playground revival (#462): path-based
  edits, per-example drafts and undo, shared vs. override scope, rename/delete/duplicate,
  every trigger's parameters, all effect fields, preset schemas and SplitText options. Step 3
  regrouped the inspector, made reset explicit and added tests that pin field coverage.
- **No master fixes to port.** The branch starts at master's head, which already has the
  SlideIn picker fix (#456).
- **SplitText lives under Target**, because it creates the `.split-*` parts that effects
  target. Other `$` plugin fields sit with it. Unknown plugins keep their JSON and say which
  `Interact.use()` call they need.
- **Plays moved from timing to Trigger.** It describes how an effect answers its trigger, not
  how long it runs.
- **Hover and click get a note, not a switch.** `Interact.allowA11yTriggers` defaults to
  `true`, which runs hover as interest and click as activate, so they already reach keyboard
  users. The note names the option, because a page can turn it off and the config alone
  doesn't show it.
- **Left out of the trigger list on purpose:** `scrollState` (a placeholder handler in
  Interact) and `params.eventConfig` (internal; not in `TriggerParams`).
- **New conditions start as `(min-width: 768px)`** named `desktop`, the same default as the
  outline's **+ New**. Their predicate is edited from the outline.

## Step 4 choices

- **Most of step 4 was already in place** from the revival: one `validateConfig()` for import,
  JSON edits and the inspector; separate `config` and `previewConfig`; Copy and Export through
  `toPlainConfig()`; matching `generate()` and `Interact.create()` options; SplitText
  registered; live-only timeline tracks. Step 4 filled the gaps around them.
- **The timeline splits text itself** with `splitTextPlugin`, rather than keeping Interact's
  split alive while paused: teardown must restore the scene, and the timeline must follow
  split edits made while it is open.
- **Pick and Timeline show the scene's still state**, the same hook as the gallery tile, rather
  than replaying the trigger. Resuming remounts the scene, so the live menu starts closed.
- **Container conditions get a warning, not an emulation.** Interact's runtime reads only
  `media` and `selector` conditions and `generate()` emits no `@container` rule, so a container
  condition never limits motion. Checked against `packages/interact/src` (`getMediaQuery`,
  `getFullPredicateByType`): `getContainerPredicates` exists but nothing calls it. Revisit
  when Interact supports them.
- **Selecting a node no longer enters Pick.** Since the revival, every outline click switched
  the stage to Pick, which paused the preview: edits made after selecting didn't show until
  Play, and the header's menu opened on every click once Pick showed the still state. Pick
  now starts only from the **Pick** button or an inspector **Highlight**; in Pick, selecting
  moves the highlight as before. Revisit if selection should outline its element without
  pausing.
- **Timeline labels inline effects "Effect N"**, while the outline shows their keyframe names
  (the header's `panel-unfold`, `link-rise`). Left as it was.

## Step 5 choices

- **One fixture holds every field** (`src/test/everyField.ts`). It is checked with
  `satisfies InteractConfig`, so it follows the Interact types. Its falsy values (`0`, `false`)
  are deliberate.
- **Unrelated edits go through the DOM**, not `setField`: a store edit writes one path, so data
  is lost only where an editor rewrites a whole object. Each such editor gets a case.
- **The browser checks were run with Playwright from a scratch script**, against
  `VITE_BASE=/playground/` and `/interact/playground/` builds. They are not committed: the
  playground has no end-to-end setup, and adding one is a separate decision.
- **Fixed in step 5: keyboard focus was lost in the hero flow.** Checking **chars** made a
  two-level split, which changed SplitText's help text and rebuilt the form, so Tab couldn't
  reach **words**. `mountForm()` now gives focus back to the same control after a rebuild.

## Known gaps and untested parts

- **Leaving native full screen with Escape is untested.** Headless Chromium does not exit
  native full screen on Escape. The button was tested on the native path, and Escape on the
  overlay used without the Fullscreen API; both return focus to the button.
- **The docs style guide was not compared.** It is generated by `yarn dev:docs`, which fails
  in this checkout because the docs workspace's dependencies (`yaml`, `ejs`) are not installed,
  and `yarn install --immutable` could not reach the registry. The website style guide was
  compared.
- **The carousel's previous slide keeps its caption** while it still peeks into the track:
  `repeat` resets only after an element leaves view completely.
- **Timeline against live scroll (SPEC browser check 6) and removing SplitText (check 7)** were
  not repeated in step 5; the timeline's split handling is covered by unit tests.
