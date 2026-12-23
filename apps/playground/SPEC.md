# Interact Playground — preview-first motion studio

The playground edits one `InteractConfig` at a time against a real component. It runs
locally in the browser. The portable result is JSON, not a project file: the receiving
page supplies the markup, presets, plugin registrations and runtime options.

## Gallery and editor

The playground opens on a gallery of the library's scenes and edits one of them at a time.
`src/router.ts` maps the address to a view: `#/try/<id>` and `#/edit/<id>` open an
example; anything else shows the gallery. Opening an example adds a history entry, so
Back returns to the gallery. Try → Customize replaces the entry.

- **Gallery** (`pg-gallery`): the Interact header, then **Resume** (after the editor was
  opened this session), **Start blank** (the current example with an empty config, an
  undoable edit) and **Import JSON**. Trigger filters come from each example's starter.
  Tiles show an inert still of the scene, laid out at `previewWidth` and scaled. Stills
  drop the `interact-element` wrappers, because keyed elements bind to the running
  instance. Examples with a starter offer **Try** and lead the grid; every tile offers
  **Customize**. Returning to the gallery restores the filter, scroll position and focus
  on the control that left it.
- **Only the editor runs Interact.** While the gallery shows, `setPreviewSuspended()`
  tears the preview down; the stage stays mounted but hidden, so scene setup survives.
- **Try** shows the scene alone with the code dock. **Customize** reveals the interaction
  list, settings and Timeline, and moves focus to the settings. The interaction editor's
  sections expand and collapse; their open state survives re-renders and is shared across
  interactions. Opening an example
  replays it. Editing shortcuts work only in Customize.
- A starter (`ComponentDefinition.starter`) is the config an example opens with. Drafts
  start from a copy. The portfolio grid's hover remains built in `reducer.ts`.

### The hero flow

1. In the gallery, choose **Try word reveal** on the campaign hero. The headline rises in
   word by word as the hero scrolls into view.
2. **Customize** opens the settings with focus on SplitText's **Split into** choice. Check
   **chars** and uncheck **words**. Changing the split also moves this interaction's part
   targets (`.split-w` → `.split-c`) in effects and inline sequences, in the same undo
   step. Shared sequences and effect definitions are left alone.
3. **Replay** reveals the headline character by character. **Code** opens the JSON;
   **Copy JSON** copies the plain config.

## Workspace and input

In the editor, `pg-app` places the stage beside a resizable column with the interaction
list above the inspector, and a resizable dock under the stage. JSON and Timeline share
the dock; only one can be active. The stage carries the docs' **Full screen · Code ·
Replay** controls outside the scene. Full screen uses the element Fullscreen API, or a
fixed overlay where it is missing (Escape closes it), and returns focus to its button.
Code leaves full screen and toggles the JSON dock. The controls sit in a row below the
scene viewport, never over the scene.

At viewport widths up to 900px, the editor is one scrolling column: toolbar, stage pinned
to the top, dock, interaction list and inspector. `scroll-padding-top` keeps a focused
field below the pinned stage, and opening the dock scrolls it into view. The stage tools
become one horizontally scrolling row.

- In Pick mode, choose an element on the stage or with the **Pick element** select, then
  **Set source** or **Set target** for the current selection. Play removes picking
  overlays; **Reset** resets the preview without clearing the config.
- The interaction list selects config nodes. Keyboard activation must work without a
  canvas click, and keyboard focus must remain visible.
- Outside text fields, selects and editable content, Cmd/Ctrl+Z undoes,
  Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y redoes, and Delete or Backspace removes the
  selected node. Inside a field, native editing shortcuts take precedence.
- Form updates should preserve the active input and stage scroll position when
  tuning values. Changing a selection alone must not restart live animations.

## Theme

`src/styles/theme.css` copies values from the website and docs tokens; it does not import
either site. The page is `#111` with warm charcoal panels and fine warm borders. Primary
actions are near-white; gold (`--pg-color-accent`) marks active, pressed, focused and
selected controls. Inter sets the interface, JetBrains Mono code and Geist the controls
drawn over the preview. `index.html` loads the three families.

## Scenes and addresses

`src/library/` contains product card (`card`), editorial list (`card-list`),
portfolio grid (`card-grid`), campaign hero (`hero-section`), captioned figure
(`figure`), site header (`header`), navigation (`nav-menu`) and horizontal
carousel (`carousel`). Scenes use local assets and container-responsive CSS.
Optional scene setup returns cleanup for controls such as carousel navigation.

Each `interact-element` has a unique `data-interact-key` within the scene and
wraps one content element. Library choices can describe a descendant of another
key. Use `address()` to translate a choice into config fields; don't assume its
display ID is a runtime key. `resolveElements()` resolves the key, selector,
list container and item selector. `targetsForSource()` pairs a list source with
the corresponding item instead of animating all matching descendants at once.
Every declared choice must resolve against its template, including `carousel-title`.

`@wix/splittext` adds its base rules to the document, which does not reach the stage's
shadow root. `scene.css` repeats them, so split parts are inline blocks that take
transforms and the hidden copy of the original text stays hidden.

## Editing model

`PlaygroundStore` dispatches actions through `src/store/reducer.ts` and emits
`state-change`. The store owns the editable config, last working preview, issues,
JSON draft, selection, component drafts, history availability and preview settings.
The native custom elements share constructable stylesheets and use shadow roots.
Inspector sub-editors receive a binding to the selected node.

- A selection uses an exact path, e.g. `["interactions", 0, "effects", 1]`.
  `via` records the originating usage when navigating into a definition. Reordering
  and renaming must keep selection on the same logical node.
- Inline effects and sequences need no ID. **Make shared** creates a definition and
  a reference. Effect targeting stays on the usage. **Edit shared definition**
  changes the base; **Override here** takes precedence at only this location.
  Multiple uses default to local editing. Resetting an override reveals the base.
- Duplicating a reference creates another usage. Detaching copies the resolved
  body inline. Renaming updates references, including animation-end dependencies
  and replacement policies. Deleting a shared effect or sequence inlines its
  usages. Deleting a condition removes its ID from condition lists.
- Each scene keeps its own config, selection and undo/redo history in memory.
  History holds up to 100 undo entries. Consecutive changes to the same field
  within 800 ms coalesce. A new edit clears redo. Switching scenes is not an edit.
  Reloading the page starts a new session.

## Inspector contract

Source and target controls accept library choices or free-form `key`, `selector`,
`listContainer` and `listItemSelector`. Conditions reference named definitions;
edit their type and predicate separately from usage. Trigger choice constrains
which effects the inspector offers:

- `hover`, `click`, `interest` and `activate`: timed effects, state changes and
  sequences. Interest includes focus; activation includes keyboard input.
- `viewEnter`: timed effects and sequences with threshold, inset and safe entry
  for tall elements.
- `animationEnd`: timed effects and sequences waiting on `params.effectId`.
- `viewProgress`: scrub effects with start/end range names and offsets.
- `pointerMove`: scrub effects with hit area, axis, centering and keyframe
  smoothing. Mouse presets handle their own smoothing.

Timed motion has duration, delay and trigger playback. Timed and scrub effects
share easing, iterations, fill, alternate direction, reversal and composition.
Keyframes support arbitrary CSS properties, offset, easing and per-frame
composition. State effects use `stateAction` with either one `transition` timing
or separate `transitionProperties` timings. Sequences group timed effects with
delay, offset, offset easing and playback at sequence level.

The searchable preset picker reads `@wix/motion-presets` exports and their
schemas. Entrance and ongoing presets are timed; scroll and experimental
background scroll use view progress; mouse presets use pointer movement.
**Show all** explains unavailable choices. Controls reflect schema defaults,
ranges, integer steps, enums, booleans, lengths and angles. Background presets
need suitable media markup. `CustomMouse` requires application code.

`$splitText` is available on interactions and effects. Select a text container
and chars, words, lines or sentences. Configure nesting, initial visibility,
accessibility, original text, content attribute, punctuation, indexing, automatic
re-splitting, ignored descendants and wrapper classes, styles and attributes.
Part targets use `.split-c`, `.split-w`, `.split-l` and `.split-s` respectively.
Other `$` fields retain their JSON values and report the required registration.
The playground does not execute user-supplied JavaScript.

## Validation, JSON and files

`src/model/validation.ts` uses `@wix/interact-validate` with registered presets
and its `/splittext` entry. Issue paths locate fields or owning nodes. Errors
block preview updates; warnings and informational messages do not.

- File import and JSON edits on blur use the same parser. A config needs an
  `interactions` array; `effects` may be omitted. Invalid text stays in the JSON
  panel for correction or discard. It must not replace the inspector's config,
  enter undo history or reach the runtime. Invalid imports open JSON.
- Invalid inspector edits remain editable. The stage and timeline use
  `previewConfig` until errors are fixed. Check errors before copying: Copy JSON
  serializes the editable config, not rejected text or the last preview.
- Export downloads `interact-config.json` and asks before exporting inspector
  errors. `toPlainConfig()` strips runtime interaction IDs and empty registries.
  No scene, draft, selection, history, stage dimensions or instance options are
  serialized.

## Live preview and timeline

`InteractManager` generates CSS and creates the live instance from the same
preview input and reduced-motion settings. It registers SplitText and presets,
installs generated CSS in the stage shadow root and reconnects keyed elements.
Changes to the working config, runtime options or scene trigger a debounced
rebuild. Teardown destroys the instance, cancels stale animations, removes
generated styles and restores scene markup.

**Reduced motion** forces the preview setting. The instance default starts at
`collapse`; `ignore` and `cancel` are also available. Interactions, sequences
and effects can inherit, set a policy or reference a replacement effect. The most
specific setting wins. These policies do not belong on the config root.

**Stage width** changes the scene's container, not the browser viewport. Media
conditions still use the browser window. Scroll triggers provide real scroll
space within the stage, with configurable height multiplier, sticky edge and
offset. Scroll the stage itself to test entry, exit and progress.

Opening Timeline pauses live Interact. `TimelineEngine` resolves the selected
interaction, list items, sequences and local overrides against the stage. Timed
tracks use a time ruler; scrub tracks use 0–100% progress. This is a simulation,
not a recording of live input. Unmatched targets, two-dimensional mouse presets
and effects requiring live measurements can be labeled live-only with a reason.
Closing Timeline or switching to JSON cancels simulated animations and restores
live input.

## Acceptance checks

From the repository root:

```sh
nvm use
yarn workspace @wix/interact-playground test
yarn workspace @wix/interact-playground lint
VITE_BASE=/playground/ yarn workspace @wix/interact-playground build
VITE_BASE=/playground/ yarn workspace @wix/interact-playground preview
```

Open `/playground/` on the printed preview origin. Verify the module, stylesheet
and scene images load under that prefix. GitHub Pages adds the repository prefix:
use `VITE_BASE=/interact/playground/` for both commands to match the
[deployed site](https://wix.github.io/interact/playground/) exactly.
For development, `yarn workspace @wix/interact-playground dev` defaults to
`http://localhost:4175/`.

Vitest covers inspector fields and preset schemas, config round trips, invalid
drafts, scene addresses, timeline resolution, starters, split retargeting and routes.
In a browser, also check:

1. Complete the hero flow with the keyboard alone. Check focus indicators, that Back
   returns focus to the tile, and that leaving full screen focuses its button.
2. At phone width with touch enabled, edit a field below the pinned stage and check it
   stays visible. Swipe the carousel.
3. Compare the grid hover with reduced motion off and forced `cancel`, then
   restore normal playback.
4. Add a view-progress effect. Scroll through its range and compare with Timeline
   at 0%, 50% and 100%. Check view entry on replay.
5. Split a heading into words, inspect the generated spans and remove the plugin.
   Verify the original text returns without duplicate wrappers.
6. Scrub a timed track, switch to JSON and hover the card again. Confirm live
   input works and no paused animation holds the previous style.
