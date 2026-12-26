# Interact Learn — the guided first interaction

The learn app introduces Interact by changing a working example one decision at a time. It
opens on a live scene with its config, asks one question per step and shows how each answer
changes the preview and the JSON. It teaches a subset of the config, then hands the result to
the [playground](../playground/SPEC.md), which edits everything.

- **Playground**: browse the gallery and tinker. The editor shows every field at once.
- **Learn**: one example, one question at a time, with the reasoning written out.

The portable result is plain `InteractConfig` JSON, as in the playground. The page that
receives it supplies the markup, the presets, the plugin registrations and the runtime options.

## Workspace

`apps/learn` is the private Yarn workspace `@wix/interact-learn`. Vite aliases point it at the
workspace sources of `@wix/interact`, `@wix/motion`, `@wix/motion-presets`,
`@wix/interact-validate` and `@wix/splittext`, and at the scene library
(`@wix/interact-scenes`, `apps/scene-library`). Custom elements use the `learn-` prefix.

- `yarn dev:learn` serves it on `http://localhost:4176/`.
- `VITE_BASE=/interact/learn/` builds it for GitHub Pages. `interactdocs.yml` copies
  `dist/` to `_site/learn`, next to `/playground/`.
- The website's landing and examples pages link to it as the place to start, with the
  playground gallery as the next step.

## Scenes and lessons

Each scene in `@wix/interact-scenes` has one lesson, keyed by the scene id. The library holds
the scenes, starters, element addresses and match helpers. Lessons (`src/lessons/`) add only
the teaching layer:

- the step texts
- shorter element labels
- the sources and targets each step lists
- labels for parts that exist only at runtime (SplitText's `.split-w`)
- the exercises
- where a new interaction goes

The playground does not import anything from the lessons.

| Lesson                             | Group               | Exercise                                                   |
| ---------------------------------- | ------------------- | ---------------------------------------------------------- |
| `card`: zoom a photo on hover      | Card and navigation | Target the title instead of the photo (source vs target)   |
| `nav-menu`: underline links        | Card and navigation | `interest` vs `hover`, and the page's `allowA11yTriggers`  |
| `header`: open a menu              | Header and carousel | `activate` vs `click` on the disclosure button             |
| `carousel`: caption after image    | Header and carousel | Chain the caption on `animationEnd` of the photo           |
| `card-list`: stagger rows          | List and grid       | A staggered sequence vs each row as its own source         |
| `card-grid`: limit with conditions | List and grid       | A `selector` condition, then a `media` condition           |
| `hero-section`: headline reveal    | Hero and figure     | SplitText words → characters, with the effects following   |
| `figure`: scroll-linked drift      | Hero and figure     | The `contain` range, or pointer tracking as an alternative |

Every exercise writes real config values, can be undone, and refuses to stack. When the draft
no longer has what an exercise changes, the exercise says so and changes nothing. The
grid lesson explains why it has no `container` condition: Interact does not evaluate them
yet, so one would never limit the motion.

The lesson index (`learn-lessons`) is a short list in the header, grouped in pairs. It is not a
second gallery: **Choose another example** links to the playground gallery. `#/<lesson id>`
opens a lesson. Lessons open only from the address: every lesson link, including the offer
of the next lesson at the end of each one, adds a history entry, and `hashchange` follows
Back, Forward and typed addresses.

## The four steps

**Trigger**, **Target**, **Effect** and **Test & export** can all be revisited. None of them
waits for a gesture. Only the current step is rendered, so inactive steps stay out of the tab
order. Moving to a step focuses its question and announces "Step n of 4" in a polite live
region.

- **The sentence** above the preview reads the focused interaction, for example "When I hover
  over Card, scale Image to 105%". Each choice in it is a button that opens its step and
  focuses the control behind it. It always reads the draft, so it says what runs.
- **Trigger**:
  - the event: the four pointer and press triggers swap freely; scroll, pointer and chain
    triggers explain what they replace before switching
  - the source, from the lesson's list or by Pick on the preview
  - trigger `params`
  - an expandable section for a hand-written key, selector or list address
- **Target**:
  - the effect, when the interaction has several
  - the target element, from the list or by Pick
  - the address section
  - the SplitText split type and its serializable options
- **Effect**:
  - scale, duration, easing, scroll ranges and sequence stagger as plain controls
  - expandable sections:
    - keyframes, preset or transition, including both transition formats and state actions
    - timing
    - pointer smoothing
    - the sequence
    - conditions
    - reduced-motion policy, at every level that takes one, naming the policy that applies
- **Test & export**:
  - Replay
  - Simulate reduced motion
  - Copy config
  - the setup the config needs (`Interact.registerEffects(presets)`, `Interact.use()` per
    plugin field)
  - where relevant, a simulation of a page that sets `allowA11yTriggers: false`
- **Ways on**, under the JSON: Undo, Redo, Add another interaction, Choose another example,
  Start blank, Reset lesson, Edit JSON, Import JSON, Open in the playground. Start blank and
  Reset ask first, and both can be undone.

Pick pauses the preview, shows the scene's still state, outlines the lesson's candidates
and picks the innermost one under the pointer or a tap. It ends on Escape, on Stop, on another
step or interaction, or on Replay. The lists offer the same choice from the keyboard.

## Editing model

`src/store/LearnStore.ts` keeps one draft per lesson:

- the config
- the step
- the focused interaction and effect
- the fields the last edit wrote
- JSON text that does not validate yet, with its problems

Lesson progress and drafts are saved in `localStorage` (`interact-learn:v1`).

- **Preview settings are not part of the draft**: Code open, the JSON view, reduced motion,
  `allowA11yTriggers` and Pick are never saved or exported. `allowA11yTriggers` resets per
  lesson.
- **Undo** belongs to the lesson and the visit. It covers config changes only: moving between
  steps, focus and views never use up history or restart playback. Edits to the same fields
  within 800 ms count as one step.
- **Locations**: effects are addressed by location, either `interactions[i].effects[j]` or the
  effects of an inline sequence. An edit to an effect that references the `effects` map writes
  the registry entry it reads from, and the step says that other references change too.
- **Saved drafts**: a saved draft runs straight away, so it gets the same check as typed JSON.
  One that no longer validates starts over from the starter.

## Validation, JSON and import

`src/model/validate.ts` runs `@wix/interact-validate` on the presets that the preview also
registers. It also checks every `$splitText` with the `/splittext` entry. Every refusal keeps
the validator's path with its message (`ConfigIssue`). Guided edits, typed JSON, imported
files and saved drafts all go through `checkConfig()`. `effects` may be left out.

- **Guided edits** that would not validate are not made. The control keeps the refused value,
  marked `aria-invalid` and described by the validator's message.
- **Typed JSON** applies as soon as it validates. Text that does not validate stays in the
  editor and never reaches the preview or the undo history. The preview keeps the last valid
  config, and **Discard JSON changes** drops the text.
- **Routing**: `src/model/routing.ts` sends each problem to the step that teaches its field:
  - source, trigger and `params` go to Trigger
  - effect addresses and `$splitText` go to Target
  - everything else on an effect, sequences, conditions and policies go to Effect
  - a shared effect's problem goes to the first effect that uses it

  In the JSON panel, each routed problem has a **Go to <step>** button. It focuses the
  problem's effect, opens the step and its section, and focuses the control. The step
  indicator marks those steps, and the step itself repeats the problem above its controls,
  which still show the running config. Text that is not JSON has no route.

- **Effect fields**: effects are a union, so a wrong value in an effect is often reported on
  the effect as a whole. Such a problem routes to that effect's Effect step without a control.
- **Import JSON** reads a file into the same draft. A valid config is one undo step of its own.
  An invalid one opens in Edit JSON with its problems.
- **Export**: Copy, the JSON panel and the playground handoff all serialize `plainConfig()`,
  which strips runtime interaction ids and empty registries. Unknown `$plugin` fields and
  container conditions survive every path unchanged.

## Live preview

`src/preview/Preview.ts` runs one config on the stage's shadow root:

- **Generated CSS and the runtime agree**: `generate()` and `Interact.create()` get the same
  plugin table (SplitText) and the same reduced-motion options. Each gets its own copy of the
  config, because both write into it.
- **Rebuilds**: a run with an unchanged config and options does nothing, so moving between
  steps never restarts playback. `config`, `runtime` and `lesson` changes rebuild after
  100 ms.
- **Teardown**: stopping destroys the instance, cancels animations, removes the generated CSS
  and renders the scene again from its template. This happens between lessons, while picking
  and on disconnect.
- **Scrolling**: `scrollOptionsGetter` points scroll triggers at the stage viewport when
  ViewTimeline is unavailable.
- **No suspension**: unlike the playground, learn never hides the stage while a lesson is open
  (the lesson index is a list in the header), so it needs no separate suspended state.
- **`allowA11yTriggers`** is set before each instance binds, from the lesson's simulation
  toggle.

Replay plays the focused interaction without the gesture:

- enter, then leave, for `hover` and `interest`
- a click there and back for `click` and `activate`, with `detail: 1`, since Interact ignores
  clicks without a click count
- a fresh run scrolled back into view, or right through for `viewProgress`, for scroll
  triggers

## Playground handoff

**Open in the playground** links to `../playground/#/edit/<id>?config=<payload>`. The payload
is the exported JSON in UTF-8 base64url. The playground loads it once, as an import, and
drops it from the address.

- A link longer than 8,000 characters copies the config instead, and opens the scene alone
  with instructions to paste it.
- JSON that does not validate is not sent: the first press explains that the running config
  goes, and the second goes.

## Layout and accessibility

The page is a large live example with the sentence, plus one focused question, the config
and the ways on. Replay, Full screen and Code sit under the example, never over it. Narrow
screens stack the example over the question, and phones keep only the current step's name on
screen.

Accessibility:

- a skip link to the current question
- labelled controls everywhere, checked by `verify.test.ts`
- visible focus
- the keyboard can scroll the stage region
- Ctrl/⌘+Z and Ctrl/⌘+Shift+Z work outside text fields

The palette and type follow the playground and website tokens.

## Acceptance checks

From the repository root:

```sh
nvm use
yarn workspace @wix/interact-learn test
yarn workspace @wix/interact-learn lint
yarn workspace @wix/interact-scenes test
yarn workspace @wix/interact-playground test
VITE_BASE=/interact/learn/ yarn workspace @wix/interact-learn build
VITE_BASE=/interact/playground/ yarn workspace @wix/interact-playground build
```

To smoke-test the deployed layout, copy both `dist/` folders to `<root>/interact/learn` and
`<root>/interact/playground` and serve `<root>`, so the `../playground/` handoff resolves as it
does on GitHub Pages.

Vitest covers:

- **Lessons** (`lessons.test.ts`):
  - every lesson names only elements its scene has
  - every starter validates and opens on its first effect
  - every target and source a lesson offers validates, matches its scene and reads in the
    sentence
  - every exercise writes real values, refuses to stack and puts the starter back
- **Store** (`LearnStore.test.ts`): Back, Next, undo coalescing, per-lesson history,
  save/reload and preview settings kept apart.
- **Round-trips** (`roundtrip.test.ts`): the playground's `everyField` fixture comes back
  unchanged through each path:
  - Edit JSON and the JSON panel
  - Import JSON
  - a guided edit and its undo
  - a reload
  - the playground handoff, parsed with the playground's own router
- **Routing** (`routing.test.ts`): real validator output, mapped to steps and controls.
- **The app** (`app.test.ts`, `verify.test.ts`, with `Preview` stubbed):
  - the card lesson end to end
  - Pick
  - the JSON panel, with problems routed to their step and section
  - Import JSON
  - exercises
  - control coverage: over `everyField`, every taught option has a labelled control, and each
    `data-path` control writes its field

In a browser, with Playwright against the served build:

- complete the card lesson by keyboard, edit the JSON midway, copy, reset, import the copy
- import a broken file and follow **Go to Effect**
- open the playground and compare its JSON with the export
- the phone layout, and a tap to pick
- OS reduced motion collapsing the hover zoom
- the figure's scroll range
- the hero's words → characters with Replay
- the playground gallery, Try and Back
