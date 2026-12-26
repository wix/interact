# Interact Playground — preview-first motion studio

The playground edits one `InteractConfig` at a time against a real component. It runs
locally in the browser. The portable result is JSON, not a project file: the receiving
page supplies the markup, presets, plugin registrations and runtime options.

## Gallery and editor

The playground opens on a gallery of the library's scenes and edits one of them at a time.
`src/router.ts` maps the address to a view: `#/try/<id>` and `#/edit/<id>` open an
example; anything else shows the gallery. Opening an example adds a history entry, so
Back returns to the gallery. Try → Customize replaces the entry.

`#/edit/<id>?config=<payload>` is how the learn app's **Open in the playground** hands a
config over: the payload is the config JSON as UTF-8 in base64url. It loads once into that
example's draft, as an imported file does: a valid config is one undoable edit, and invalid
text opens in the JSON panel. The address then drops the payload (`#/edit/<id>`), so a reload
or Back does not load it again. A payload that does not decode opens the example as it is.

- **Gallery** (`pg-gallery`): the Interact header, then **Resume** (after the editor was
  opened this session), **Start blank** (the current example with an empty config, an
  undoable edit) and **Import JSON**. Trigger filters come from each example's starter.
  Tiles show an inert still of the scene, laid out at `thumbnail.width` and scaled;
  `thumbnail.align` shows the top of a tall scene and `ComponentDefinition.still` puts the
  still in its best state (the header's menu open). Stills drop the `interact-element` wrappers,
  because keyed elements bind to the running instance. Every example has a starter, so every
  tile offers **Try** and **Customize**; an example without one would open blank, offer
  Customize only and sort last. Returning to the gallery restores the filter, scroll position and focus
  on the control that left it. A tile whose draft no longer matches its starter shows
  **Edited**, and its Try button reads **Try your edit**, because Try plays the draft.
- **Only the editor runs Interact.** While the gallery shows, `setPreviewSuspended()`
  tears the preview down; the stage stays mounted but hidden, so scene setup survives.
- **Try** shows the scene alone with the code dock. **Customize** reveals the interaction
  list, settings and Timeline, and moves focus to the settings. Opening an example
  replays it. Editing shortcuts work only in Customize.
- A starter (`ComponentDefinition.starter`) is the config an example opens with. Drafts
  start from a copy. Starters are plain JSON (no functions, no `Infinity`), so Copy JSON
  exports exactly what runs. The stage's **Add hover zoom** shortcut on the portfolio grid
  reuses the grid starter's `imageZoom` effect.

### The eight starters

| Example          | Gesture              | Config                                                                             |
| ---------------- | -------------------- | ---------------------------------------------------------------------------------- |
| Product card     | hover the card       | shared `photo-zoom` on the photo inside its frame, inline lift on the button       |
| Editorial list   | rows enter view      | `viewEnter` sequence over the `.card-list` items, 120 ms apart                     |
| Portfolio grid   | hover a piece        | per-item `zoom` on that item's image                                               |
| Campaign hero    | headline enters view | `$splitText` words with a sequence on `.split-w`                                   |
| Captioned figure | scroll the stage     | `viewProgress`: photo drift over `cover`, caption on its own `entry`–`cover` range |
| Site header      | open the menu        | `click` sequence (`alternate`) unfolding the panel, then its links                 |
| Navigation       | hover or Tab         | `interest` on items, drawing each item's own underline                             |
| Carousel         | swipe or arrows      | `viewEnter` (`repeat`) on slides inside the track: caption rises, photo settles    |

Scene behaviour never depends on the config. The header's `setup()` owns the disclosure
(`aria-expanded`, `data-open`, `inert`, Escape); Interact only adds motion, so Start blank
still has a working menu. Interact's keyboard handling prevents Space's default on the
button, which suppresses its click, so `setup()` toggles on a prevented Space itself.
Interact ignores clicks without a click count, so Replay and Escape dispatch clicks with
`detail: 1`. The panel stays visible for 0.55 s after closing so the reverse motion shows.
The navigation's current page keeps a separate static rule, because the underline effect's
fill draws every underline from `scaleX(0)`.

### The hero flow

1. In the gallery, choose **Try word reveal** on the campaign hero. The headline rises in
   word by word as the hero scrolls into view.
2. **Customize** opens the interaction's **Target** group with focus on SplitText's
   **Split into** choice. Check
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

- **Pick** (or an inspector **Highlight**) enters Pick mode, which pauses the preview. Choose an
  element on the stage or with the **Pick element** select, then **Set source** or **Set
  target** for the current selection; selecting another node moves the highlight. Play
  removes picking overlays; **Reset** resets the preview without clearing the config.
- Selecting a node in the interaction list, the timeline or an issue link does not enter
  Pick: the preview keeps running and field edits rebuild it.
- The interaction list selects config nodes. Keyboard activation must work without a
  canvas click, and keyboard focus must remain visible.
- Outside text fields, selects and editable content, Cmd/Ctrl+Z undoes,
  Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y redoes, and Delete or Backspace removes the
  selected node. Inside a field, native editing shortcuts take precedence.
- Form updates should preserve the active input and stage scroll position when
  tuning values. When a change rebuilds a form (checking a second SplitText level changes its
  help text), focus returns to the same control, so Tab carries on from there. Changing a
  selection alone must not restart live animations.

## Theme

`src/styles/theme.css` copies values from the website and docs tokens; it does not import
either site. The page is `#111` with warm charcoal panels and fine warm borders. Primary
actions are near-white; gold (`--pg-color-accent`) marks active, pressed, focused and
selected controls. Inter sets the interface, JetBrains Mono code and Geist the controls
drawn over the preview. `index.html` loads the three families.

## Scenes and addresses

The scenes live in the shared `@wix/interact-scenes` workspace
([`apps/scene-library/`](../scene-library/)), which this app and `apps/learn` consume as
TypeScript source through a Vite alias. It contains product card (`card`), editorial list
(`card-list`), portfolio grid (`card-grid`), campaign hero (`hero-section`), captioned figure
(`figure`), site header (`header`), navigation (`nav-menu`) and horizontal
carousel (`carousel`). Scenes use local assets and container-responsive CSS.
Optional scene setup returns cleanup for controls such as carousel navigation.

Each `interact-element` has a unique `data-interact-key` within the scene and
wraps one content element. Library choices can describe a descendant of another
key. Use `address()` to translate a choice into config fields; don't assume its
display ID is a runtime key. `resolveElements()` resolves the key, selector,
list container and item selector. `targetsForSource()` pairs a list source with
the corresponding item instead of animating all matching descendants at once.
Every declared choice must resolve against its template, including `carousel-title`, and
every starter source and target must resolve too (list sources and list targets pair item
for item). `ComponentDefinition.innerScroller` names a list container that scrolls inside
the scene: view triggers on its items fire as the scene scrolls itself, so the stage adds no
scroll space for them.

The inspector reports what a source or target address matches in the example
(`matchReport()`, against the template as written). It counts matches and offers
**Highlight**, which outlines them in Pick mode. An address that matches nothing gets a
warning and stays exactly as written; SplitText part selectors are left to the running
preview. Shared effect definitions have no target to resolve until used.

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
- Resetting is explicit and undoable, and only touches the active example. **Reset
  example** (`RESET_TO_STARTER`) restores its starter and selects the first interaction;
  it is disabled while the draft matches the starter, compared as exported JSON
  (`differsFromStarter()`). **Clear** and the gallery's **Start blank** (`RESET_CONFIG`)
  empty the config. Both move focus to Undo. The stage's **Reset** only resets the preview.
- **+ New condition** in a node's Conditions group defines a media condition and applies it
  to that node in one undo step (`ADD_CONDITION`).

## Inspector contract

Interaction, effect and sequence settings share five collapsible groups, in this order.
A node shows the groups that apply to it; a sequence has no Target.

- **Trigger**: on an interaction, the trigger (**When**), the trigger element and the
  trigger's parameters, plus scroll-preview settings for scroll triggers. On an effect or
  sequence, which interaction fires it (with **Edit trigger**) and **Plays**
  (`triggerType`). Shared definitions say they run on each usage's trigger. Effects inside a
  sequence and state effects have no Plays.
- **Target**: an effect's element. On an interaction, a reminder that effects default to the
  trigger element. Both hold SplitText and other `$` plugin fields, since SplitText makes the
  part targets.
- **Motion**: an interaction's effects and sequences; an effect's kind, preset, keyframes
  or transition, then timing or progress settings; a sequence's stagger and effects.
- **Conditions**: the conditions that must all match, and **+ New condition**.
- **Accessibility**: the reduced-motion policy and where it is inherited from. Hover and
  click interactions note that Interact also runs them on focus and on Enter/Space unless
  the page sets `allowA11yTriggers: false` (Interest and Activate always do). Pointer-move
  interactions note that they have no keyboard equivalent.

Trigger, Target and Motion start open; Conditions and Accessibility start closed. Each
group's heading summarizes its state (trigger name, preset, applied conditions, effective
reduced-motion policy), so closed groups stay discoverable. Open state survives re-renders
and is shared by every node.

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
  `previewConfig` until errors are fixed. Each example keeps its own last working
  preview while another one is open. Check errors before copying: Copy JSON
  serializes the editable config, not rejected text or the last preview.
- Errors and warnings in the config link to their fields from the JSON panel, the
  inspector's issue summary and each node's issue list. A link switches Try to
  Customize, selects the node, opens the group that holds the field and focuses it
  (`goToIssue()`). Issues in rejected JSON text name JSON paths instead, because
  that text is not the config.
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

Pick and Timeline pause the preview. While it is paused, the stage mounts the scene and then
runs `ComponentDefinition.still`, which puts it in the state that shows it best: the
header's menu opens, so Timeline animates a visible panel and its links can be picked.
Resuming remounts the scene without it.

**Reduced motion** forces the preview setting. The instance default starts at
`collapse`; `ignore` and `cancel` are also available. Interactions, sequences
and effects can inherit, set a policy or reference a replacement effect. The most
specific setting wins. These policies do not belong on the config root.

**Stage width** changes the scene's container, not the browser viewport. Media
conditions still use the browser window; the condition editor and the Conditions group
say so. Interact evaluates `container` conditions neither at runtime nor in `generate()`,
so motion that uses one runs at every size; validation warns (`CONTAINER_CONDITION`)
wherever one is applied. Scroll triggers provide real scroll
space within the stage, with configurable height multiplier, sticky edge and
offset. Scroll the stage itself to test entry, exit and progress.

Opening Timeline pauses live Interact. `TimelineEngine` resolves the selected
interaction, list items, sequences and local overrides against the stage. Timed
tracks use a time ruler; scrub tracks use 0–100% progress. This is a simulation,
not a recording of live input.

- **SplitText.** The paused scene has its original text, so before resolving targets the
  engine runs `splitTextPlugin` as Interact would: an interaction's `$splitText` on its
  source element, an effect's on its target element, each value once per element. Every
  rebuild reverts the last split first, so changing words to characters with Timeline open
  re-splits without nesting; closing Timeline reverts it (`dispose()`).
- **Sequences** stagger every element an effect targets, as Motion does. Interact builds a
  sequence only when every effect finds its elements, so one unmatched effect marks the
  whole sequence live-only.
- **Live-only** tracks give a reason: unmatched targets, two-dimensional mouse presets,
  effects requiring live measurements, custom code.
- **Notes** say what one forward pass leaves out (`playbackNote()`): `alternate` (the
  default for hover, click, interest and activate) reverses on leaving or the next click,
  `state` pauses and resumes, `repeat` replays, and `animationEnd` starts when another
  effect ends.

Closing Timeline or switching to JSON cancels simulated animations, restores the split text
and live input.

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

Vitest covers:

- **Every built-in field.** `src/test/everyField.ts` is one valid config that sets every
  serializable field: all eight triggers and their parameters, timed, scrub and state effects in
  both transition formats, per-frame keyframe metadata, shared effects and sequences used with
  overrides, all three condition types, policies at every level including a replacement
  effect, SplitText with every serializable option, and an unknown plugin. Falsy values are
  deliberate. `round-trip.test.ts` checks that it exports unchanged, that each of its nodes
  shows a control for every field it sets, and that changing one control through the DOM, in
  each editor that rewrites a whole object (keyframes, transitions, SplitText, preset and
  trigger parameters, overrides), changes that field alone and undoes cleanly.
- **Blank and imported configs.** Starting blank and pressing the inspector's buttons builds an
  interaction, shared effect, sequence, condition and split that show the same groups, fields
  and sub-editors as the same structure imported.
- **Field coverage per type** (`coverage.test.ts`) and preset schemas in all five categories
  (`inspector.test.ts`).
- **Examples.** Every starter validates, stays plain JSON and resolves each source and target on
  its scene; every declared target resolves; all eight examples keep their edits and undo
  history while the others are opened and edited.
- **Config round trips**: reference overrides across reorder, rename and detach, nested
  sequences, unknown plugins, and an import without `effects`.
- **Invalid input**: rejected JSON text, invalid drafts and per-example last working previews,
  and **Import JSON** (`files.test.ts`): a valid file is one undoable edit; broken JSON, a config
  without interactions, an invalid effect or an interaction without motion opens in the JSON
  panel and leaves the config alone.
- Timeline resolution (split targets, sequences, notes), the header's still state, issue links,
  split retargeting, focus kept through a form rebuild, and routes, including handed-over
  configs (`gallery.test.ts`).

In a browser, also check:

1. Open `/playground/` and `/playground/#/edit/hero-section` on fresh pages: no failed request
   or console error, the gallery's eight stills load their images under the prefix, and Inter,
   JetBrains Mono and Geist load.
2. Complete the hero flow with the keyboard alone, through **Copy JSON**: the clipboard holds a
   plain config split into `chars` with only `.split-c` targets. Check focus indicators, that
   Back returns focus to the tile and marks it **Edited**, and that leaving full screen focuses
   its button. Without the Fullscreen API, Escape closes the overlay and does the same.
3. Edit two examples, go back to the gallery and reopen them: the edits remain. **Import JSON**
   from the gallery with a valid file (it opens the editor and copies back unchanged) and from
   the editor with an invalid one (the JSON panel shows its text; the config is unchanged).
4. At phone width with touch enabled, edit a field below the pinned stage and check it
   stays visible. Swipe the carousel and tap its arrows.
5. Compare the grid hover with reduced motion off, forced `collapse` (and the OS setting) and
   forced `cancel`, then restore normal playback.
6. Add a view-progress effect. Scroll through its range and compare with Timeline
   at 0%, 50% and 100%. Check view entry on replay.
7. Split a heading into words, inspect the generated spans and remove the plugin.
   Verify the original text returns without duplicate wrappers.
8. Scrub a timed track, switch to JSON and hover the card again. Confirm live
   input works and no paused animation holds the previous style.
9. Compare the gallery and editor with the website and docs style guides
   (`apps/docs/design-system/styleguide.html`, and `/design-system/docs/docs-styleguide.html`
   from `yarn dev:docs`).
