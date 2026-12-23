# Gallery playground — open choices and gaps

Step 1 of the gallery playground plan (gallery, focused editor and the hero word-reveal flow)
is built. This file records the decisions to revisit and the known gaps. Remove entries as they
are settled; the behaviour itself is described in [SPEC.md](SPEC.md).

## Choices to revisit

- **Try opens the editor instead of playing inside the tile.** Interact finds elements by
  key across the whole page (`Interact.getInstance(key)`), so two live copies of one scene
  would interfere. Try opens the editor in a scene-only mode and replays the example; the
  gallery shows inert stills. This also keeps "one live example at a time" true.
- **Only the hero and the portfolio grid offer Try.** The other six tiles offer Customize
  only and open blank until their starters land in step 2.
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
- **Leaving full screen with Escape is untested.** Headless Chromium does not exit native
  full screen on Escape. Leaving with the button was tested and returns focus to it.
- **Copy JSON was never clicked.** The JSON panel's text was checked; the clipboard write
  was not.
