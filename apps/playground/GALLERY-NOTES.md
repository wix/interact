# Gallery playground — open choices and gaps

Step 1 of the gallery playground plan (gallery, focused editor and the hero word-reveal flow)
is built. This file records the decisions to revisit and the known gaps. Remove entries as they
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
- **Try plays the edited draft, not the original starter.** After switching the hero to
  characters, "Try word reveal" plays a character reveal. Either reset to the starter on
  Try, or use a generic label once a draft differs from its starter.
- **Start blank clears whichever example is active.** On first load that is the portfolio
  grid. The clear is undoable, but it may surprise people. Consider asking which example
  to start from.
- **Some editor controls were removed.** The Outline/Inspector toggle buttons and the phone
  drawers are gone, replaced by the stacked phone layout and Full screen.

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
