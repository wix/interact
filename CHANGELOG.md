# Changelog

All notable changes to this project will be documented in this file.

Undocumented APIs may change

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## @wix/shader-graph

### [Unreleased]

#### Added

- New package: shader effects as serializable JSON graphs, compiled to GLSL ES 1.00, GLSL ES 3.00, WGSL and three.js TSL nodes, and evaluated in JavaScript
- About 60 core nodes, each implemented for every target, and about 40 library nodes defined as subgraphs of them
- Named outputs for color, vertex deformation and lit three.js materials
- Validation with node- and port-level diagnostics, budgets, constant folding and shared-node elimination
- WebGL, WebGPU and three.js renderers, and `locateSamples` to find the source pixel under a point

---

## @wix/splittext

### [0.2.1] - 2026-10-25

#### Added

- `partIndexing` also sets `--char-count`, `--word-count`, `--line-count` and `--sentence-count` (total parts per split type) on the inner `[data-splittext-wrapper]`, inherited by every span for reverse staggers (#355)

### [0.2.0] - 2026-08-26

#### Added

- `@wix/splittext/plugin` entry points: `splitTextPlugin` for `Interact.use()`, and `splitTextStyle` for `generate()` (#275)
- `hideUntilReady`: `splitTextStyle` hides the container until the runtime split sets `data-splittext-ready` (#275)
- `SplitTextPluginConfig` exported from the main package types; documents `$splitText` fields including `container` and `hideUntilReady` (#329)
- README section on validating options and plugin config with `@wix/interact-validate/splittext` (#329)

#### Changed

- `wrapperStyle` uses serializable `CssStyleRecord` values instead of `Partial<CSSStyleDeclaration>` so configs validate and round-trip as JSON (#329)
- Wrapper config types (`WrapperClassConfig`, `WrapperStyleConfig`, `WrapperAttrsConfig`) exported as type aliases with expanded JSDoc on `SplitTextOptions` (#329)

### [0.1.2] - 2026-07-14

#### Added

- Initial release: lightweight, accessible text splitting for staggered entrance animations (#241)
- Split by chars, words, lines, or sentences with locale-aware `Intl.Segmenter` segmentation (#241)
- Range API line detection, lazy evaluation, and `revert()` to restore the original DOM (#241)
- Nested multi-type splits (`lines → sentences → words → chars`) with `nested: 'flatten'` (#241)
- CSS stagger hooks (`--char-index`, `--word-index`, etc.) and customizable span wrappers (#241)
- React entry point: `useSplitText` hook with automatic cleanup on unmount (#241)
- Optional `autoSplit` to re-split on resize and font load (#241)

---

## @wix/interact-validate

### [0.4.0] - 2026-12-29

#### Added

- `scrollState` interactions are accepted. `ScrollStateParams`, `ScrollStateScroller` and `ScrollDirection` are exported schemas, and a negative `params.offset` (a number or a `{ value, unit }`) is `NEGATIVE_OFFSET` (#478)
- `SCROLL_STATE_NAME_ONLY_OFFSET` (rule category `SCROLL_STATE`, info): a toggled state effect on a scroller given only by `containerName`, with a nonzero `offset`, is not rendered by `generate()` and applies once `Interact.create()` runs. Add `scrollerSelector` to pre-render it (#478)
- A `scrollState` time effect outside a sequence counts as `triggerType: 'alternate'` for `RECOMMENDED_FILL_BOTH` (#478)

#### Removed

- `container` from `Condition.type`. A condition of that type is a schema error; `type` is `'media'` or `'selector'` (#478)

### [0.3.0] - 2026-11-04

#### Added

- `reducedMotionPolicy` accepted on interactions, sequences and effects, with checks that a named effect exists and is of the same kind (`REDUCED_MOTION_EFFECT_NOT_FOUND`, `REDUCED_MOTION_INCOMPATIBLE_EFFECT`) and the `REDUCED_MOTION` rule category (`REDUCED_MOTION_SELF_REFERENCE`, `REDUCED_MOTION_SHADOWED_EFFECT_ID`, `REDUCED_MOTION_ANIMATION_END_SOURCE_MISMATCH`, `REDUCED_MOTION_COLLAPSE_CANCELS`)
- An effect named only by a `reducedMotionPolicy` is no longer reported as `UNUSED_EFFECT`

### [0.2.1] - 2026-10-25

#### Added

- `NAMED_EFFECT_PARAMS` semantic check: `namedEffect` params are validated against the `schema` of the effect registered on `Interact` under their `type` — `NAMED_EFFECT_INVALID_PARAM` (error) for a value that doesn't match its type, enum values, min/max or length/angle format, and `NAMED_EFFECT_UNKNOWN_PARAM` (warning) for a param the schema doesn't declare (#351)

#### Removed

- `SCROLL_PRESET_MISSING_RANGE` / `SCROLL_PRESET_BAD_RANGE` (rule category `SCROLL_RANGE`), now covered by `namedEffect` params validation. `severityOverrides` keyed on `SCROLL_RANGE` are silently ignored (#351)
- `transitionDelay` on `pointerMove` effects; it is reported as an unrecognized key (#354)

### [0.2.0] - 2026-08-26

#### Added

- Plugin fields: `$`-prefixed keys on interactions and effects are accepted; every other unknown key is still reported as `SCHEMA_UNRECOGNIZED_KEYS` (#275)
- `@wix/interact-validate/splittext` subpath: zod schemas and `validateSplitTextOptions()` / `validateSplitTextPluginConfig()` (plus `assertValid*` helpers) for `SplitTextOptions` and `SplitTextPluginConfig` (#329)
- Optional peer dependency on `@wix/splittext` for split-text config types (#329)
- `FUNCTION_OFFSET_EASING` semantic warning when a sequence's `offsetEasing` is a function — `generate()` cannot compile it to CSS (#289)

#### Fixed

- `HIT_AREA_SHIFT`: only warn for `pointerMove` with explicit `hitArea: 'self'`; omitted or `'root'` no longer triggers (default is `'root'`) (#293)

#### Changed

- `KEYFRAME_PROP_NOT_CAMEL_CASE` (rule category `KEYFRAME_STYLE`) is replaced by `INVALID_CSS_PROPERTY_NAME` (rule category `CSS_PROPERTY_NAME`): both camelCase and kebab-case CSS property names are valid input, so only names that are neither are reported, and the check now covers `transition.styleProperties` / `transitionProperties` names in addition to `keyframeEffect` keyframes
- `severityOverrides` keyed on `KEYFRAME_STYLE` are now silently ignored. Rename the key to `CSS_PROPERTY_NAME` to keep an override in effect

### [0.1.2] - 2026-07-29

#### Added

- `RECOMMENDED_FILL_BACKWARDS` semantic check nudging `viewEnter` + `once` keyframe/named effects without FOUC hiding rules to set `fill: 'backwards'` or `'both'` (#277)

#### Changed

- README rule catalog updated for `RECOMMENDED_FILL_BACKWARDS` (#277)

### [0.1.1] - 2026-07-14

#### Added

- Extended semantic validation derived from `packages/interact/rules/*.md`: `animationEnd` graph warnings, FOUC/same-element retrigger checks, CSS syntax, ignored properties, partial-data guards, and recommended patterns (#252)
- `walkConfig()` traversal helper for semantic rule visitors (#252)

#### Changed

- Expanded README with severity model, rule catalog, and integration examples (#252)

### [0.1.0] - 2026-07-07

#### Added

- Initial release: static schema, referential, and semantic validation for `InteractConfig`, powered by zod (#238)
- `validateInteractConfig()`, `assertValidInteractConfig()`, and `InteractValidationError` (#238)
- Exported zod schemas for host-project composition (`InteractConfigSchema`, `Interaction`, `Effect`, etc.) (#238)
- Structural checks: strict object shapes, enums, numeric bounds, and trigger/effect compatibility (#238)
- Referential and semantic checks: dangling `effectId`/`sequenceId`/`conditions` references, unused definitions, duplicate keyframe names, and media-query syntax (#238)
- Configurable severity via `strict`, `max`, and per-category `severityOverrides` (#238)
- Compile-time type parity guard against `@wix/interact` config types (#238)

---

## @wix/interact

### [2.9.1] - 2026-12-30

#### Fixed

- `fizban`, `kuliso` and `fastdom` are no longer runtime dependencies. They are bundled into every build, so consumers no longer install them, and installing from a registry that doesn't have the latest `fizban` yet (such as one with a minimum package age) no longer fails with `No matching version found for fizban@^0.9.0` (#499)

### [2.9.0] - 2026-12-29

#### Added

- Added support for new trigger `scrollState`, including runtime (#478)
- `Interact.setup({ scrollOptionsGetter })` passes `observeViewportResize` and `observeContentResize` through to `scrollState` (#478)

#### Removed

- `container` conditions. `Condition.type` is `'media' | 'selector'`, and `generate()` no longer wraps rules in the `@container` queries those conditions named (#478)

#### Fixed

- A leading `:scope >` in a selector (such as `:scope > .background`) is written as `>` in generated CSS. In a stylesheet `:scope` is the document root, so `[data-interact-key=k] :scope > .background` never matched and transition effects and `generate()` rules did not apply (#488)
- A list effect's state rule is written on the list item that holds the state (`[data-interact-key=k] .list > [data-interact-effect~=id] .image`). The previous selector put the state above the list container, where no element has it, so click and hover state effects in a list never showed (#383)

### [2.8.10] - 2026-12-23

#### Added

- `generate()` renders `scrollState` interactions in static CSS where CSS can express them: state and time effects on the root scroller, or on a scroller given by `scrollerSelector` / `containerName`, through threshold animations, `timeline-trigger`s and container queries. Configurations CSS can't express are left to the runtime, whose `scrollState` handler is not implemented yet (#441)
- `ScrollStateScroller` accepts a scroller element given by `scrollerSelector`, `containerName` or both (`ScrollStateScrollerContainer`). `Axis` is exported, and `PointerMoveAxis` and `ScrollStateAxis` are aliases of it (#441)
- `Interact.create()` option `hasGeneratedCSS`, and the `data-interact-style="<configIndex>"` marker on the generated stylesheet, tell the runtime that the generated CSS is on the page (#441)

#### Fixed

- Updated `@wix/motion` to 2.2.6: view-progress ranges with viewport units play again in Safari 27.3, and preset ranges, keyframes and styles are written only after the preset measured (#464, #465)

### [2.8.9] - 2026-12-21

#### Added

- `scrollState` trigger types are exported (`ScrollStateParams`, `ScrollStateAxis`, `ScrollStateScroller`, `ScrollDirection`). The trigger has no runtime handler yet, and `@wix/interact-validate` does not accept it (#437)

#### Changed

- `generate()` merges an interaction's `container` conditions onto its effects and sequences, as it already did for `media` conditions; `selector` conditions are still not merged (#437)

#### Fixed

- `interest`, and `hover` with `allowA11yTriggers`, ignore a second enter or leave while hover and focus overlap (#449)
- Transition states on list items: setting or removing a state keeps the other states the item holds (#454)
- A source element that is itself a list item holds its own transition state instead of dropping it (#454)
- `generate()` escapes effect ids used as `@keyframes` names, so an id with characters such as `@`, `.`, `:` or a space no longer makes the browser drop the rule (#455)
- Updated `@wix/motion` to 2.2.5: sequence and effect ids are escaped in generated CSS animation names and stagger `var()`s (#455)

### [2.8.7] - 2026-11-26

#### Fixed

- List-item targets again attach effects from a single source outside the list when the effect uses `key: 'item[]'`, after the source's interaction-level plugins are ready, instead of the source pass dropping them because it cannot resolve `item[]` (#434)

### [2.8.5] - 2026-11-25

#### Fixed

- Async plugins: `InteractPlugin` may return a promise, optionally resolving to a cleanup. Until it settles, the interaction, effect, or sequence carrying its `$`-prefixed field is held back (#428)
- While a `viewEnter` or `animationEnd` unit is held back (deferred or async), its source's viewport entry or matching `animationend` is recorded and replayed once the unit attaches (#428)
- An interaction's effects and sequences wait for each other while any of them is held back by a plugin, so they attach and play together (#428)
- An explicit `selector` / `listContainer` query that matches no elements no longer falls back to the root (or its first child) (#428)
- An effect cancelled by its reduced-motion policy or media conditions no longer holds back the rest of its sequence while its plugin is deferred (#428)
- Cross-element targets apply the source interaction's plugins on the source controller before resolving, so triggers are not attached before interaction-level plugins run (#428)
- List-item and cross-element target passes attach a held unit to every item on the first pass that needs it, instead of marking it added for new items only (#428)

### [2.8.4] - 2026-11-22

#### Changed

- `Interact.getInstance()`, `Interact.getController()`, and `add()` no longer log console warnings when a key has no instance or controller (#419)

### [2.8.2] - 2026-11-16

#### Fixed

- Updated `@wix/motion` to 2.2.1: a scroll effect whose part element isn't rendered no longer throws `InvalidStateError` on `rangeStart` (#414)

### [2.8.1] - 2026-11-10

#### Fixed

- Event-trigger animations are now cancelled when an interaction's source or target is removed, preventing paused composited styles from continuing to affect layout (#410)

### [2.8.0] - 2026-11-04

#### Added

- `reducedMotionPolicy` on interactions, sequences and effects — `'collapse'` (default), `'ignore'`, `'cancel'` or an effectId — sets what an effect does under `prefers-reduced-motion: reduce`; the most specific level wins. `generate()` emits both outcomes under exclusive `prefers-reduced-motion` media, and the runtime picks the matching one, without adding effects to the config
- `reducedMotionPolicy` and `forceReducedMotion` options for `Interact.setup()` (every instance), `Interact.create()` (one instance) and `generate()` (defaulting to `Interact.setup()`'s)

#### Changed

- **Breaking:** under `prefers-reduced-motion: reduce`, effects collapse by default: they play with duration 0, keeping their delay and iterations, so they jump to their end state. Looping, `viewProgress` and `pointerMove` effects are dropped, and sequence staggers collapse. Pass `reducedMotionPolicy: 'ignore'` to `Interact.setup()` to keep the old behavior
- **Breaking:** `Interact.forceReducedMotion` applies the reduced-motion outcome of `reducedMotionPolicy` instead of passing `reducedMotion` to `@wix/motion`. With the default `'collapse'` that matches the old behavior, except that finite multi-iteration animations collapse to their end state instead of being dropped
- Runtime transitions collapse under `prefers-reduced-motion: reduce` through `reducedMotionPolicy`, matching `generate()`, instead of always being wrapped in `prefers-reduced-motion: no-preference`
- `reducedMotion` removed from `InteractOptions`, and the `context` argument from `Interact.getSequence()` / `Interact.addToSequence()`
- 0ms transitions that have a delay are kept, so the delay is honored

### [2.7.0] - 2026-11-04

#### Added

- Plugin deferring: `defer` on `Interact.use(name, plugin, { defer })` and `Interact.ready(name, key?)` to release deferred work (#403)
  - While a plugin name is unreleased, the plugin does not run, and neither does the interaction, effect, or sequence that carries its `$`-prefixed field — so triggers and selectors do not run against pre-plugin DOM (e.g. split text wiped by React hydration)
  - `defer` accepts one name or several; a plugin stays deferred until every name is released. `ready(name, key)` releases a name for one element only; `ready(name)` releases it for every key
  - Non-deferred interactions apply immediately; SSR styles from plugin style generators (e.g. `hideUntilReady`) still apply while deferred. Released names reset on `Interact.destroy()`

### [2.6.0] - 2026-11-02

#### Changed

- `generate()` and runtime resolution merge an interaction's media `conditions` onto each effect and sequence, so effects inherit viewport breakpoints declared on the interaction (#388)

#### Fixed

- `pointerMove` with `keyframeEffect` or `customEffect` now passes `transitionDuration` and `transitionEasing` into `getScrubScene()` for progress smoothing (`namedEffect` presets still apply their own CSS transition) (#395)

### [2.5.25] - 2026-10-30

#### Added

- `configIndex` option for `generate()` and `Interact.create()`, for several configs on the same page. Give each config its own index (`0`, `1`, …), pass the same one to its `generate()` and `Interact.create()`, and insert the configs' CSS in index order (#384)
  - List custom properties, slots and trigger timeline names are suffixed with the index (`--anm-c1-0`, `--anm-c1-slot-0`, `--vw-tmln-c1-0`, `--trigger-c1-0`), so a config's CSS no longer overrides another's
  - Each config's lists and `:root { timeline-scope }` include those of the configs before it, so configs that target the same element play their animations together and their scoped timelines all stay visible
  - Derived ids of effects and sequences without an `effectId` / `sequenceId` are suffixed too (`eff-c1-0-0`, `seq-c1-0-0`), so their generated `@keyframes` and state names don't collide between configs

#### Fixed

- `click` triggers on iOS Safari: accept taps whose `click` is a `MouseEvent` without `pointerType` (keyboard-synthesized clicks with `detail === 0` still use the keydown path) (#378)
- `viewEnter` with `once`: after a WAAPI entrance finishes, set `data-interact-enter="done"` so coexisting `generate()` CSS does not keep a paused `backwards` animation at progress 0 and hide the element (#382)
- Safari before 17.4: skip `ElementInternals` when `CustomStateSet` is missing so toggle state falls back to `data-interact-effect` instead of throwing on `states.add` (#378)

### [2.5.22] - 2026-10-26

#### Added

- `generate()` writes the animation list properties of a part animation on the effect's `[data-motion-part~="<part>"]` element instead of the target, so presets that animate parts (background scroll) work in CSS mode. Overriding a part animation in the cascade only works if the overriding effect sets the same parts again, or if the conditions never match together (#364)

#### Changed

- Bump `@wix/motion` dependency to `^2.1.18`

### [2.5.21] - 2026-10-25

#### Added

- `Interact.getRegisteredEffect()` exposes `@wix/motion`'s registered-effect lookup (#351)

#### Fixed

- List-item keys whose templated path contains characters other than word characters and `-` (e.g. `#`, as repeaters now use) are matched to their key template and interpolated correctly (#352)

#### Removed

- Unused `transitionDelay` from `ScrubEffect` types and docs (#354)

### [2.5.20] - 2026-10-22

#### Fixed

- `generate()` emits a `:root { timeline-scope: ... }` rule for `viewProgress` triggers whose effects target an element other than the source, so a target outside the source's subtree (e.g. a sibling) binds to the source's view timeline instead of staying frozen with a `null` timeline (#345)
- `viewProgress` and `pointerMove` honor an effect's `selector` condition: no scroll or pointer animation is created for a target that doesn't match it, matching `click`, `hover`, `viewEnter`, `animationEnd` and the `generate()` CSS (#344)

### [2.5.19] - 2026-10-21

#### Changed

- Bump `@wix/motion` dependency to `^2.1.16`

### [2.5.18] - 2026-10-19

#### Changed

- `generate()` assigns keyframe slots to colliding effects: effects on the same target that would write conflicting animation list entries get their own slot, while effects of the same entry share one and cascade over each other. The runtime resolves an effect's slot from its position in the config, matching the generated CSS (#338)
- `view-timeline` is emitted as a list property: each `viewProgress` interaction declares its timeline on its source under its own conditions, so several `viewProgress` interactions can share a source (#338)
- Sequence resolution for CSS no longer copies the sequence's conditions onto the config's effects, and skips unresolved sequence references (#338)

#### Fixed

- `viewEnter` entrance initial-state rule now resets `clip-path` (`clip-path: none !important`), so entrances whose first keyframe clips the element away (e.g. TiltIn, ShuttersIn, Reveal) no longer hide their own trigger from the IntersectionObserver and never play (#335)

### [2.5.17] - 2026-10-12

#### Fixed

- Runtime interaction IDs and media-query listener keys now incorporate a stable hash of the resolved effect target (selector, list item, etc.) instead of `effectId`, so distinct effects on the same element no longer share one controller and cascade each other's updates (#336)

### [2.5.15] - 2026-09-14

#### Fixed

- `viewEnter` with `once`: keep the handler registered until the entrance animation finishes so `destroy()` / `remove` can still cancel in-flight animations; unobserve the source when no handlers remain (#324)

### [2.5.14] - 2026-09-06

#### Changed

- Optimized styles mitted by `generate()` (#320)
- Shorter list custom property names (`--anm-0`, `--anm-cmps-0`, `--anm-tmln-0`, `--anm-rng-0`, `--trns-0`; slot variants use `-slot-`) replace the previous encoded names (#320)
- `animation-timeline` and `animation-range` are no longer written on effect rules when the `@property` initial values (`auto` / `normal`) apply — only set explicitly for `viewProgress` and similar cases (#320)
- Coordinated-list rules are merged into a single rule covering all targets instead of one rule per target (#320)
- Sequence interactions with a single slot write list custom properties directly rather than via an intermediate slot (#320)

### [2.5.13] - 2026-09-02

#### Added

- `instance.destroy({ clearCache?: boolean })` — when `true`, removes this instance's controllers from `Interact.controllerCache` on teardown (forwards to `disconnect({ removeFromCache })`) (#314)

### [2.5.7] - 2026-08-16

#### Added

- `generate()` compiles sequence stagger delays into `calc()` over `--motion-<sequenceId>-index` and `--motion-<sequenceId>-last` custom properties, enabling FOUC-prevented list entrances at build time (#289)
- Stable derived IDs when `effectId` or `sequenceId` is omitted: effects use `eff-<interactionIndex>-<effectIndex>` (or `eff-<sequenceId>-<effectIndex>` inside sequences), sequences use `seq-<interactionIndex>-<sequenceIndex>` — CSS generation and runtime now agree (#289)

#### Changed

- Sequence stagger timing for CSS animations is driven by custom properties and `calc()` delay rather than pre-computed per-effect delays in resolvers (#289)
- Sequences whose `offsetEasing` is a function are omitted from `generate()` output (runtime still animates); use a string easing for CSS-pre-rendered stagger (#289)
- Interaction rules aligned with runtime: `pointerMove` default `hitArea` is `'root'`; `allowA11yTriggers` defaults to `true`; `useSafeViewEnter`, view-progress range definitions, `centeredToTarget` / `transitionDuration` / `transitionEasing` applicability, and `transition` vs `transitionProperties` mutual exclusion (#293)

### [2.5.6] - 2026-08-13

#### Added

- Generic plugin bridge: `Interact.use(name, plugin)` registers a plugin, and a `$<name>` field on an interaction or effect (#275)
- `generate()` accepts a `plugins` option — a map of plugin name → build-time style generator (#275)

#### Changed

- `generate(config, options?)`: the second argument now accepts an options bag — `{ useFirstChild?, plugins? }` — exported as the `GenerateOptions` (#275)
- CSS property names may be authored in either camelCase or kebab-case in `transition.styleProperties`, `transitionProperties` and `keyframeEffect.keyframes`; state-effect properties are normalized to kebab-case for the generated CSS (state rules and the `transition:` shorthand) and keyframes to camelCase for WAAPI (#281)

#### Fixed

- camelCase property names in `transition.styleProperties` / `transitionProperties` are now normalized to kebab-case (#281)
- CSS custom properties in keyframes (e.g. `--fooBar`) are no longer lower-cased when emitted into `@keyframes` (#281)
- Vendor-prefixed keyframe properties (e.g. `webkitTextStroke`) now emit a valid CSS property name (`-webkit-text-stroke`) (#281)

### [2.5.5] - 2026-07-29

#### Fixed

- Entrance FOUC prevention: `generate()` initial rules now emit `!important` on transform neutralization declarations so they override inline styles until the animation starts (#277)

#### Changed

- `viewEnter` rules and docs recommend `fill: 'backwards'` (or `'both'`) for entrance animations; CSS rule declarations support an optional `important` flag (#277)

### [2.5.4] - 2026-07-16

#### Fixed

- Sequence triggers now resolve the interaction's `source` selector (including list items) and mark interactions as added only after elements resolve, so unresolved sources can be retried on later passes (#272)

### [2.5.3] - 2026-07-13

#### Changed

- Interaction rules updated to recommend build-time CSS generation via `generate()` for `viewEnter`, `viewProgress`, `hover`, and `click` integrations (#262)

### [2.5.2] - 2026-07-10

#### Added

- Coding agents instructions in package `README.md` (#257)

#### Changed

- Improved interactor usage documentation in `README.md` (#258)
- Updated `rules/validate.md` for extended `@wix/interact-validate` semantic checks (#252)
- React and custom-elements integration docs refreshed for interactor skill workflows (#242)

### [2.5.1] - 2026-07-01

#### Changed

- Removed React `initial` prop and `data-interact-initial` FOUC marker; entrance FOUC prevention now relies solely on injecting `generate()` CSS (#247)

#### Fixed

- Single-keyframe effects with an explicit `offset` (e.g. `0`) no longer have their offset overwritten to `1` in `interpolateKeyframesOffsets` (#247)

### [2.5.0] - 2026-07-01

#### Added

- Agent rules (`rules/validate.md`) and docs for validating configs with `@wix/interact-validate` (#238)
- Export `SequenceOptionsConfig` from public types (#238)

#### Changed

- `Condition.predicate` is now required (#238)
- Removed `pageVisible` trigger; use `viewEnter` instead (#238)
- Corrected add/remove interaction rules in `full-lean.md` and `integration.md` (#244)

#### Fixed

- Entrance SSR: split FOUC-prevention CSS into separate rules for `:not([data-interact-enter])` (initial state) and `:not([data-interact-enter="done"])` (animation), so hydration can mark entrance complete without flash (#243)

### [2.4.0] - 2026-05-29

#### Changed

- Revamp package `README.md` with expanded overview, `generate()` documentation, framework integration guides, and examples (#214)
- README follow-up: add `llms` and `llmsFull` fields to `package.json`, AI discovery section, and corrected documentation and dependency links (#216)

#### Fixed

- FOUC-prevention CSS: apply `:not([data-interact-enter])` on the animated child selector instead of the source element, so initial-state hiding targets the correct element when effects use `selector` (#229)
- `animationEnd` trigger: resolve and match only the source animation identified by `effectId` (via `animationName` and `detail.effectId`), so unrelated `animationend` events on the source no longer fire chained effects (#227)

### [2.3.0] - 2026-05-25

#### Added

- Rewrite `generate()` to produce complete CSS from an `InteractConfig`: `@keyframes`, animation and transition custom properties, `view-timeline` declarations, state-selector rules, coordinated-list aggregation, and FOUC-prevention initial rules (#7)
- Ship `llms.txt` in the published package; add `scripts/generate-llms.mjs` plus CI workflows to generate and deploy it (#212, #215)
- Monorepo root `README.md` with project overview and integration guidance (#213)
- Interactive examples website (`apps/website`) with landing page and example gallery (#199)
- Extensive tests for CSS generation, resolvers, and utilities (#7)

#### Changed

- `InteractConfig.effects` is now optional (#7)
- Docs and interaction rules updated for the new `generate()` implementation, FOUC prevention, and scroll-driven pre-rendering (#211)
- `viewProgress` handler uses `getAnimation()` and skips WAAPI playback when the animation group is CSS-based (`isCSS`) (#7)
- Refactored transition CSS helpers and shared selector/property utilities (#7)

#### Removed

- Unused public type exports: `EventTriggerKind`, `EventTriggerConfigToggle`, `EventTriggerConfigEnterLeave`, `EventTriggerConfig`, `AnimationOptions`, `SequenceOptionsConfig` (#205)

### [2.2.2] - 2026-05-04

#### Fixed

- Attach adopted constructed stylesheets to the element's root (`document` or `ShadowRoot`) so dynamically injected CSS applies when Interact runs inside shadow DOM (#173)
- Register sequence effect selectors on the source interaction so sequence steps resolve selectors when the animated target differs from the source element (#173)

#### Changed

- Allow React 19 in `peerDependencies` for `react` and `react-dom` (#194)
- Revise package description and expand npm keywords

#### Added

- Added a Playground app and publish it under `/playground`.

### [2.2.1] - 2026-04-21

#### Added

- Console warnings when `Interact.getInstance()` or `Interact.getController()` cannot resolve a key (#190)

#### Changed

- React integration rules: document wrapping `Interact.create()` in `useEffect` with cleanup calling `destroy()` (#190)

### [2.2.0] - 2026-04-15

#### Changed

- Replace `type` and `method` in `Interaction.params` with `triggerType` and `stateAction` on `TimeEffect` and `StateEffect` (#180)
- Split public types into focused modules for clearer API docs and maintenance (#181)
- Completely revamped and refreshed interaction rules (#159)

#### Fixed

- Fix typo: `useCutsomElement` → `useCustomElement` in types/options (#172)

### [2.1.4] - 2026-03-23

#### Changed

- Bump `@wix/motion` dependency to `^2.1.3` (#169)

### [2.1.3] - 2026-03-23

#### Added

- Add support to `onAbort` to fire correctly when an animation is aborted mid-play (#163)

#### Fixed

- Fix `viewEnter` inset value to be negated when applied as `rootMargin` (#166)
- Add default `threshold: 0.2` for `viewEnter` intersection observer (#166)

### [2.1.2] - 2026-03-15

#### Changed

- Add `build:landing` script and improve `viewEnter` example (#158)
- Bump `@wix/motion` dependency to `^2.1.0`

### [2.1.1] - 2026-03-12

#### Fixed

- Fix leave event listeners are not added when using transition effects with `hover` or `interest` triggers without explicit `params: { method: 'toggle' }`

### [2.1.0] - 2026-03-12

#### Added

- Sequences: coordinated multi-element animation sequences with staggered delays (#133)
- New `SequenceConfig` and `SequenceConfigRef` types for declarative sequence configuration (#133)
- New `sequences` property on interactions and top-level config for reusable sequence definitions (#133)
- Dynamic add/remove of sequence groups for list item support (#133)
- Sequence documentation, guides, and demos (#133)

#### Changed

- Rules rewrite for all interaction types (#135)
- Bump `@wix/motion` dependency to `^2.1.0`

### [2.0.3] - 2026-03-03

#### Fixed

- Fix interpolated keys multi-trigger bug (#139)

#### Changed

- Refactor event triggers: more generic eventTriggers, allow adding triggers more easily (#129)

### [2.0.2] - 2026-02-26

#### Fixed

- Move to wix org on GH (#126)

### [2.0.1] - 2026-02-16

#### Fixed

- Fix applying effects when interaction conditions do not match (#123)

#### Changed

- Fix homepage, docs, and rules (#122)
- Move to wix org on GitHub (#126)

### [2.0.0] - 2026-02-13

- Initial release.

---

## @wix/motion

### [2.2.8] - 2026-12-29

#### Fixed

- `CustomAnimation` calls `persist()` on its inner animation, so Firefox and WebKit no longer drop it when it finishes. A time-based custom effect delivers its final progress on finish and then stops polling; setting `currentTime` pushes progress, and `reverse()` resumes polling (#468)
- Scrubbed custom effects honor `rangeStart` and `rangeEnd`. The wrapper dropped them, so those effects always ran over the default cover range (#468)

### [2.2.6] - 2026-12-23

#### Fixed

- `getWebAnimation()` writes a preset's keyframes, view-progress ranges and styles only after its measures ran, so an effect created inside a fastdom write (e.g. ImageParallax on a page background) gets its measured range instead of throwing `Animation range must be a name <length-percent> pair` in Chrome or using a wrong range (#464)
- View-progress ranges with a viewport, font or container unit (e.g. `vh`, `svh`, `em`), which newer WebKit (Safari 27.3) rejects in `Animation.rangeStart`/`rangeEnd`, play again: the animation moves to a CSS animation on a hidden host element with the ranges in `animation-range`, and is cancelled with its group. Ranges the browser accepts, such as percentages and pixels, stay on the WAAPI animation (#465)

#### Changed

- `AnimationGroup.longestAnimation` is computed when read, so it follows an animation replaced after the group was created (#465)

### [2.2.5] - 2026-12-21

#### Added

- `escapeCSSIdentifier()`: escapes a string for use in a CSS identifier, like `CSS.escape()` but also available during SSR (#455)

#### Fixed

- `getCSSAnimation()` escapes effect names used as the animation name and sequence ids in the stagger `var(--motion-<sequenceId>-index)` / `-last` delays, so ids with characters such as `@`, `.`, `:` or a space no longer make the browser drop the declaration. Ids that start with a letter and use only letters, digits, `-` and `_` produce identical CSS (#455)

### [2.2.1] - 2026-11-16

#### Fixed

- `getWebAnimation()` skips `rangeStart`/`rangeEnd` on a view-progress animation whose `data-motion-part` element is missing, no longer throws `InvalidStateError` (#414)

### [2.2.0] - 2026-11-02

#### Fixed

- Multi-animation named effects call `persist()` on every layer so a finished filling animation is not dropped when later layers cover its properties — fixing reversed TiltIn losing its 3D tilt (#389)
- `getScrubScene()` sets `target` on `keyframeEffect` pointer scenes to the resolved element (or id), matching `namedEffect` / `customEffect` and enabling `centeredToTarget` (#395)

#### Changed

- Scrub scene docs: `keyframeEffect` pointer scenes expose `target`, not `undefined` (#395)

### [2.1.21] - 2026-10-28

#### Fixed

- CSS e2e fixture resolves the target from element id and optional `part` after `getCSSAnimation()` stopped returning `target` (#370)

### [2.1.20] - 2026-10-27

#### Changed

- Republish aligning monorepo dependents on `@wix/motion@2.1.20`; no API changes since 2.1.18 (#376)

### [2.1.19] - 2026-10-26

#### Changed

- Republish aligning monorepo dependents on `@wix/motion@2.1.19`; no API changes since 2.1.18 (#372)

### [2.1.18] - 2026-10-26

#### Added

- Named effects can declare the `parts` they animate. `getElementCSSAnimation()` and `getElementAnimation()` then read the animations from those `[data-motion-part~="<part>"]` elements instead of the target (#364)

#### Changed

- `getCSSAnimation()` returns the animation's `part` instead of a `target` selector (#364)

#### Fixed

- `getEffectsData()` no longer normalizes preset keyframes before `dom.measure()` runs, so lazy keyframes/ranges that depend on measured layout are read at apply time — fixing zero Cross loop offsets and background-scroll ranges that ignored component height (#347)

### [2.1.17] - 2026-10-25

#### Removed

- Unused `transitionDelay` from scrub animation data types and docs (#354)

### [2.1.16] - 2026-10-21

#### Added

- Export `getRegisteredEffect()`; it accepts an optional `warn` argument (default `true`) to skip the missing-preset warning (#338)
- Optional `suffix` on `TimeAnimationOptions` and scrub animation data (#338)

### [2.1.15] - 2026-09-21

#### Changed

- Republish aligning monorepo dependents on `@wix/motion@2.1.15`; no API changes since 2.1.9 (#327)

### [2.1.9] - 2026-08-13

#### Added

- `toCSSPropertyName()`, `toWAAPIPropertyName()` and `normalizeKeyframes()` utilities for converting CSS property names between their CSS and WAAPI forms (#281)
- `getJsEasingInCSS()`, `jsEasingsInCSS`, and `cubicBezierCalc()` for expressing offset easings as CSS `calc()` math (#289)
- `Sequence.sequenceId` option; CSS-based sequences set `--motion-<sequenceId>-index` and `--motion-<sequenceId>-last` on targets instead of per-animation delay offsets (#289)
- `getCSSAnimation()` accepts optional `sequenceOptions` to emit stagger delays as `calc()` (#289)
- Exported `cubicBezierEasing()` from utils (#289)

#### Changed

- Keyframe property names may be authored in either camelCase or kebab-case and are normalized to WAAPI's camelCase on every animation path — `keyframeEffect`, presets, and effects registered via `registerEffects()` (#281)
- `Sequence.applyOffsets()`: CSS animation groups with a `sequenceId` use custom-property-driven delays via generated CSS rather than `updateTiming({ delay })` (#289)

### [2.1.8] - 2026-07-29

#### Added

- `getWebAnimation()` accepts SVG elements (and any `Element`) as keyframe targets, not only `HTMLElement` (#280)

#### Changed

- `getCSSAnimation()` delay serialization: use `0ms` when `delay` is `0` instead of previously defaulting to `1ms` (#277)

### [2.1.7] - 2026-05-29

#### Added

- `AnimationGroup.hasAnimationName()` and `AnimationGroup.hasAnimationId()` for checking which animation finished (#227)

#### Changed

- Revamp package `README.md` with expanded API reference, usage examples, scroll/pointer/sequence sections, AI/`llms.txt` pointers, and corrected links (#216)
- Dispatched `animationend` is now a `CustomEvent` with `detail.effectId` for effect-specific matching (#227)
- `AnimationGroup.playState` returns `running` when any child animation is running (#227)

### [2.1.6] - 2026-05-25

#### Changed

- `getEffectsData()` accepts an optional `forCSS` flag so CSS generation always emits `duration: auto` for view-progress triggers without requiring `window.ViewTimeline` at build time (#7)

### [2.1.5] - 2026-05-04

#### Changed

- Revise package description and expand npm keywords

### [2.1.4] - 2026-04-15

#### Fixed

- Implement `AnimationGroup.getProgress()` correctly (#179)

### [2.1.3] - 2026-03-23

#### Changed

- Bump package version for publish (#168)

### [2.1.2] - 2026-03-23

#### Added

- Add `onAbort` method to `AnimationGroup` for invoking callback when animation is aborted (#163)
- Add Playwright e2e test suite covering animation groups, effects, pointer, and scroll animations (#131)

### [2.1.1] - 2026-03-15

#### Fixed

- Fix `Sequence.applyOffsets()` crash when called with empty animation groups (#152)

### [2.1.0] - 2026-03-12

#### Added

- `Sequence` class: coordinated animation timeline with stagger offsets, add/remove groups (#133)
- `getSequence()` function to create `Sequence` instances from `AnimationGroupArgs` (#133)
- `createAnimationGroups()` function for building `AnimationGroup` arrays (#133)
- `AnimationGroup.getTimingOptions()` method for extracting timing data (#133)
- New types: `SequenceOptions`, `AnimationGroupArgs`, `IndexedGroup` (#133)
- `getJsEasing()` now supports parsing CSS `cubic-bezier()` and `linear()` easing strings (#133)

#### Fixed

- Rename `getCssUnits` parameter from `type` to `unit` (#122)
- RangeOffset API: use `unit` instead of `type` for offset specification (#122)

#### Changed

- Documentation cleanup and consolidation (#122)
- Move to wix org on GitHub (#126)

### [2.0.0] - 2026-02-13

- Initial release.

---

## @wix/motion-presets

### [1.1.1] - 2026-12-23

#### Fixed

- `Cross` clamps its keyframe offsets when the target sits outside its parent in the direction it moves, so `setKeyframes()` no longer throws `Offsets must be monotonically non-decreasing`. A `position: fixed` target crosses the viewport (#463)
- `ImageParallax` with `isPage` ends its range at `0px` instead of a unitless `0` until the site height is measured, so the range is a valid length (#464)
- Updated `@wix/motion` to 2.2.6 (#464, #465)

### [1.1.0] - 2026-11-02

#### Changed

- Preset parameter schemas aligned with #330 conventions across entrance, scroll, ongoing, mouse, and background-scroll categories (#389, #390, #391, #392, #393)
- `parseAngle` and `parseCssLength` replace the lazy parsers; accept `min()` / `max()` / `clamp()` via CSS Typed OM when available; preserve input case so `calc(var(--CustomProp))` resolves correctly (#389)
- Entrance `BounceIn` per-keyframe bounce uses WAAPI `easing`, not `animationTimingFunction` (#389)
- Scroll presets: unique `@keyframes` names per range; `ShuttersScroll` continuous hold uses `step-end` instead of duplicate offsets; `MoveScroll` `travel` and `PanScroll` `distance` accept length objects; shared parallax helpers (#392)
- Ongoing presets: easing baked into keyframe names where presets embed it; Flip/Fold direction conventions match #330; Rubber keeps master's asymmetric squash via a `stretch`-scaled deviation (#390)
- Ongoing keyframe offsets rounded to six decimals to avoid floating-point noise in default keyframes (#394)
- Mouse preset schemas and factory conventions (#391)
- Background-scroll preset schemas and #330 naming (#393)

#### Fixed

- Ongoing `Fold` and `Swing` with a short `iterationDelay` no longer throw in WAAPI when damped keyframe offsets would exceed `1` — the damped shape is fitted into the active cycle when the delay is too short (#394)

### [1.0.9] - 2026-10-26

#### Added

- Background scroll presets export the `parts` they animate (#364)

#### Changed

- Background scroll part names: `BG_LAYER` is now `MEDIA_CLIP`, `BG_MEDIA` is now `MEDIA_WRAPPER`, and `BG_IMG` is now `MEDIA`. Elements must use the new `data-motion-part` values (#364)
- Bump `@wix/motion` dependency to `^2.1.18`

#### Fixed

- Background scroll presets declare the custom properties their keyframes use, so they work in CSS mode (#364)

### [1.0.8] - 2026-10-25

#### Added

- Every preset honors the `suffix` option: it is appended to the preset's animation names and to the CSS custom properties it declares (and their `var()` references), so the same preset in different keyframe slots of one element doesn't override the other's parameters (#353)

### [1.0.7] - 2026-09-21

#### Changed

- Bump `@wix/motion` dependency to `^2.1.15` (#327)

### [1.0.6] - 2026-09-02

#### Added

- `@wix/motion-presets/browser` entry point: self-contained browser bundle (`dist/browser/motion-presets.js`) with `@wix/motion` inlined for dynamic import without an import map (#316)

### [1.0.4] - 2026-07-29

#### Changed

- Entrance presets default to `fill: 'backwards'` via `getEntranceFill()` unless overridden (#277)

### [1.0.3] - 2026-05-29

#### Changed

- Bump `@wix/motion` dependency to `^2.1.6` (#223)

### [1.0.2] - 2026-05-04

#### Changed

- Revise package description and expand npm keywords

### [1.0.1] - 2026-04-15

#### Added

- Add `iterationDelay` to ongoing presets (replaces former `delay` usage) (#178)

#### Fixed

- Fix `fadeIn` for ShuttersIn and GlideIn presets (#177)

### [1.0.0] - 2026-02-13

- Initial release.
