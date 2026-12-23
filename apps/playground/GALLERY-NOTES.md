# Gallery playground — open choices and gaps

Steps 1–3 of the gallery playground plan (gallery and focused editor, the eight working
examples, and the full visual editor behind Customize) are built. This file records the decisions to revisit and the known gaps. Remove entries as they
are settled; the behaviour itself is described in [SPEC.md](SPEC.md).

## Choices to revisit

- **Try opens the editor instead of playing inside the tile.** Interact finds elements by
  key across the whole page (`Interact.getInstance(key)`), so two live copies of one scene
  would interfere. Try opens the editor in a scene-only mode and replays the example; the
  gallery shows inert stills. This also keeps "one live example at a time" true.
- **Live stills stand in for thumbnails.** The plan's thumbnail field became
  `ComponentDefinition.thumbnail` (layout width, alignment and a `prepare` hook for the still),
  not a separate image, so tiles never drift from the scenes they open.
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

## Known gaps and untested parts

- **Timeline shows nothing for the hero.** Opening Timeline pauses Interact, and teardown
  re-mounts the scene without the split, so `.split-w` and `.split-c` match no elements.
  Belongs to step 4 (timeline resolution of plugin-generated targets).
- **Timeline and Pick show the header menu closed.** Both pause Interact, which remounts the
  scene, and `setup()` starts the menu closed. Timeline then animates a hidden panel, and Pick
  stops the Menu button's click, so menu links can't be picked on the stage (the Element select
  still reaches them). Belongs with the step 4 timeline work.
- **Leaving full screen with Escape is untested.** Headless Chromium does not exit native
  full screen on Escape. Leaving with the button was tested and returns focus to it.
- **The carousel's previous slide keeps its caption** while it still peeks into the track:
  `repeat` resets only after an element leaves view completely.
- **Copy JSON was never clicked.** The JSON panel's text was checked; the clipboard write
  was not.
