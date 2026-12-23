# Gallery playground — open choices and gaps

Steps 1–4 of the gallery playground plan (gallery and focused editor, the eight working
examples, the full visual editor behind Customize, and consistent preview, code and export)
are built. This file records the decisions to revisit and the known gaps. Remove entries as they
are settled; the behaviour itself is described in [SPEC.md](SPEC.md).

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

## Known gaps and untested parts

- **Leaving full screen with Escape is untested.** Headless Chromium does not exit native
  full screen on Escape. Leaving with the button was tested and returns focus to it.
- **The carousel's previous slide keeps its caption** while it still peeks into the track:
  `repeat` resets only after an element leaves view completely.
- **Copy JSON was never clicked.** The JSON panel's text was checked; the clipboard write
  was not.
