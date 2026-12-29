---
name: ScrollState Trigger Implementation Plan
overview: Implement the discrete scrollState trigger across fizban (ScrollTimeline JS fallback), @wix/interact (static CSS rendering in generate() and three-tier JS runtime), @wix/interact-validate (schema, semantic checks, and drift guard), and the monorepo documentation and agent rules/skills.
todos:
  - id: fizban-scroll-timeline
    content: ScrollTimeline fallback merged in wix-incubator/fizban#22 (incl. overflow hidden for 'nearest'), CI + release workflow in
    status: in_progress
  - id: interact-types-resolvers
    content: Add scrollState types, CSSRuleData extensions, and default triggerType ('alternate') in packages/interact/src/types/ and resolvers.ts (container condition cascading was dropped after the
    status: completed
  - id: interact-generate-css
    content: Implement scrollState and container condition CSS rendering in packages/interact/src/core/cssUtils.ts and css.ts through the list and slot mechanism (thresholds and timeline-triggers as scroller list entries, animation-trigger list property, global play-state @supports, configIndex support)
    status: completed
  - id: interact-runtime-handler
    content: 'Ported the handler and runtime tests from #442 (ed578aa9) onto master instead of rebasing, and rebuilt the native CSS guard on Phase 3 (shared predicates in cssUtils, hasGeneratedCSS, target gate probe, strict-descendant query container). Real-browser verification done in the scroll-state e2e suite (Dec 28).'
    status: completed
  - id: interact-validate-schema
    content: "Done: scrollState schema (scroller objects, non-negative offset), SCROLL_STATE_NAME_ONLY_OFFSET info, RECOMMENDED_FILL_BOTH default 'alternate', drift guard now type-checked by vitest and covering TriggerType / TriggerParams / scrollState params, validate docs updated"
    status: completed
  - id: interact-tests-verify
    content: 'Done (Dec 28): remaining Phase 4 parity cases (reconnect, shared effect definitions, nested selector and list winners, time-effect override of a gated state), sequences across vanilla, custom element and React controllers, and e2e checks for CSS ownership and a breakpoint switch past the offset. Interact tests, typecheck and e2e (3 browsers) pass.'
    status: completed
  - id: docs-rules-skills
    content: First pass done in 44dd6bee - rules/scrollstate.md (new), full-lean.md, integration.md, root + interact READMEs, docs/api/types.md + functions.md, docs/guides/understanding-triggers.md, skills/interactor SKILL.md + triggers.md + config-schema.md, generate-llms.mjs ordering. They document the final generate() split and the runtime contract up front
    status: completed
  - id: docs-alignment-pass
    content: 'Done (Dec 28): runtime claims checked against the shipped handler and fixed where they overreached (runtime scope, scroller resolution, sentinels, RTL, hasGeneratedCSS marker), scrollOptionsGetter scope, container conditions in generate() and their runtime limitation, stale validate note in types.md, llms regenerated'
    status: completed
isProject: false
---

# ScrollState Trigger Implementation Plan

## Current Status (Dec 7, 2026)

Branch `scrollstate-trigger-phase-3`, PR [#441](https://github.com/wix/interact/pull/441). Phase 2 and the plan were squash-merged to `master` in [#437](https://github.com/wix/interact/pull/437); this branch also changes some of that code after the #441 review (see Phases 2 and 3).

| Phase                           | State                                                                                                                                                                                                                               |
| :------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. fizban `ScrollTimeline`      | Merged ([#22](https://github.com/wix-incubator/fizban/pull/22), [#23](https://github.com/wix-incubator/fizban/pull/23), [#24](https://github.com/wix-incubator/fizban/pull/24)), not yet published. Interact uses a `portal:` link. |
| 2. Types, conditions, resolvers | Done.                                                                                                                                                                                                                               |
| 3. `generate()` static CSS      | Done, with tests, and restructured onto the list and slot mechanism after the #441 review.                                                                                                                                          |
| 4. Runtime                      | Done on `scrollstate-trigger-phase-4-second-try`: #442's handler and tests ported onto master, native CSS guard rebuilt on Phase 3, real-browser check in the e2e suite.                                                            |
| 5. `@wix/interact-validate`     | Done (Dec 28): schema, semantic checks, an effective drift guard, and the validator docs.                                                                                                                                           |
| 6. Tests                        | Done (Dec 28): `generate()` tests, the Phase 4 parity cases, sequences across controllers, and the real-browser checks (see Phase 6).                                                                                               |
| 6. Docs, rules, skills          | Done (Dec 28): first pass, validator docs (Phase 5), and the alignment pass against the shipped runtime and validator (see "Docs alignment pass" below).                                                                            |

Decisions made since the original plan, all reflected in the code and docs:

- Scroller objects `{ scrollerSelector?, containerName? }` (at least one) were added to `ScrollStateScroller`. `scrollerSelector` lets `generate()` write the scroll-state container and thresholds itself. `containerName` names a container the page already sets up.
- `'self'` / `'nearest'` stay runtime-only, because CSS can't select an element's own or nearest scroll container. The docs point pages that scroll inside an element to `{ scrollerSelector }`.
- Time effects with `direction` are runtime-only, because CSS trigger switching flickers in Chrome 150.
- `'nearest'` counts `overflow: hidden` ancestors as scroll containers (fixed in fizban #22). The docs promise this.
- `generate()` now renders effect-level container conditions as `@container` for every trigger, not just `scrollState`. Interaction-level container conditions don't cascade to effects; they only gate interaction-level rules.

## Architecture Overview

`scrollState` introduces a discrete enter/leave trigger (structurally parallel to `hover` and `interest`) covering two forms:

- **Form 1 (`direction` omitted):** active when `scrollOffset > offset`; inactive when `scrollOffset <= offset`.
- **Form 2 (`direction: 'end' | 'start'`):** active when `scrollOffset > offset` **and** last scroll direction matches `direction`; inactive when `scrollOffset <= offset` **or** scroll direction reverses.

```mermaid
flowchart TD
  subgraph buildTime [Build Time CSS Generation]
    Config[InteractConfig] --> ParseInt[parseInteraction]
    ParseInt -->|"scroller is root or a scrollerSelector, and StateEffect toggle"| ThresholdDedup["threshold animation entries in the scroller lists"]
    ParseInt -->|"scroller is root, a scrollerSelector or a containerName, and TimeEffect without direction"| TriggerDedup["timeline-trigger entries in the scroller (or source) lists, animation-trigger entries on targets"]
    ParseInt -->|"Sequence, customEffect, TimeEffect with direction, self / nearest, or containerName-only StateEffect with an offset"| BaseCSSOnly["Paused --anm-N or :state CSS only"]
    ThresholdDedup --> EmitCSS[Generated Stylesheet]
    TriggerDedup --> EmitCSS
    BaseCSSOnly --> EmitCSS
  end

  subgraph runTime [Runtime Three-Tier Dispatch]
    AddCall["addInteraction"] --> Tier1Check{"CSS drives this effect on this target?"}
    Sequences["_attachSequenceTriggers"] --> Tier2Check
    Tier1Check -->|Yes| Tier1["Tier 1: Pure CSS (skip JS and runtime sheet)"]
    Tier1Check -->|No| Tier2Check{"No direction, scroll timeline and adopted sheets supported, no other host animations?"}
    Tier2Check -->|Yes| Tier2["Tier 2: CSS Sentinel Phase Events (animationstart / end / cancel)"]
    Tier2Check -->|No| Tier3["Tier 3: fizban Scroll + ScrollTimeline Fallback"]
    Tier2 --> Handlers["createTransitionHandler / createTimeEffectHandler"]
    Tier3 --> Handlers
  end
```

---

## Phase 1: `ScrollTimeline` Fallback in `fizban`

**Status:** merged on Dec 2, 2026, but not released.

- [wix-incubator/fizban#22](https://github.com/wix-incubator/fizban/pull/22) (approved) has the implementation below, plus a commit that counts `overflow: hidden` as scrollable.
- [#23](https://github.com/wix-incubator/fizban/pull/23) adds CI (AVA and Playwright) and a `workflow_dispatch` release workflow, `release-fizban.yml`, which takes a version strategy.
- [#24](https://github.com/wix-incubator/fizban/pull/24) moves the repo to yarn and prepares it for publishing.

`master` is still `0.7.2`, with no new tag. What #22 implements:

- **`[src/scrollTimeline.js](/Users/Yehonatand/dev/fizban/src/scrollTimeline.js)` (new):**
  - `resolveScrollSource(scroller = 'root', sourceElement)`: `'root'`, missing, or unknown keywords map to `window`; `'self'` maps to `sourceElement` (falls back to `window`); `'nearest'` walks up from `sourceElement.parentElement` and returns the first ancestor whose computed `overflow-y`, `overflow-x`, or `overflow` shorthand is `auto | scroll | hidden | overlay`, the same as native `scroll(nearest)`. The walk stops at `body` / `documentElement` / `scrollingElement` and returns `window`. The interact docs promise this behavior for `scroller: 'nearest'`.
  - `getScrollMetrics(root, isHorizontal)` returns `{ viewportSize, scrollSize, maxScroll }`, using `scrollingElement || documentElement` for `window`.
  - `transformScrollRangeToOffset(range, scrollMetrics, absoluteOffsetContext)` resolves a `ScrollRangeOffset` to pixels:
    - `number` is pixels.
    - A CSS string such as `'80px'`, `'15%'`, `'10vh'`, `'2rem'`, or `'calc(...)'` (supports `+ - * /`, parentheses, and unary minus).
    - An object: `{ value, unit }` (unit defaults to `px`), or `{ offset }` where a bare number means percent, either one with an optional `add`.
    - `%` / `'percentage'` resolve against `maxScroll`. `vh`/`vw` and their `l`/`s`/`d` variants all resolve against `documentElement.clientHeight` / `clientWidth`. `vmin`/`vmax` use the same two sizes. `rem` uses the root font size; `em` uses the scroller's font size (the root font size when the scroller is `window`).
  - `getTransformedScrollScene(scene, scrollMetrics, absoluteOffsetContext)` resolves `start`, then `end`, then `duration`, and falls back to `end = maxScroll`. It keeps the original specs on the scene as `startRange` / `endRange` / `durationRange` (not `startSpec` / `endSpec`) so it can recompute them later.
  - `getIsDynamicScrollScene(scene)` marks a scene for recomputation when it uses `%`, viewport, or font units, or has neither `end` nor `duration`.
- **`[src/controller.js](/Users/Yehonatand/dev/fizban/src/controller.js)`:**
  - Every non-`viewSource` scene now goes through `getTransformedScrollScene`. Dynamic scenes go into `scrollRangesToObserve`, but only when `observeContentResize || observeViewportResize` is set.
  - `getAbsoluteOffsetContext(root)` now includes `rootFontSize` and `fontSize`. Both it and `scrollMetrics` are cached and re-measured on resize.
  - One debounced `refreshDynamicRanges` (100ms, cancellable, cancelled on `destroy()`) handles both content resize and viewport resize. It re-measures the context, `viewportSize`, and `scrollMetrics`, recomputes view-timeline and scroll-timeline ranges, and then re-applies the cached position with `lastP = undefined; tick({ p: lastP, vp: 0 })`. That call sends velocity 0, so no scroll direction is synthesized.
  - The content observer watches `documentElement` and `contentRoot` when the scroller is `window`, and only `contentRoot` otherwise.
  - The resize observers are also attached when `clampToScrollRange` is combined with either resize option, even if no range is dynamic, so `maxScroll` stays fresh.
  - **Behavior change:** `observeViewportResize` now also refreshes view-timeline ranges. Before this PR it had no effect unless `observeSourcesResize` or `observeContentResize` was also set. Interact's `viewProgress` handler passes `observeViewportResize: false`, so it is unaffected unless `scrollOptionsGetter` turns it on.
  - The controller now exposes `clampToScrollRange(p)`, which returns `Math.max(0, Math.min(p, scrollMetrics.maxScroll))` using the cached metrics.
- **`[src/Scroll.js](/Users/Yehonatand/dev/fizban/src/Scroll.js)`:**
  - A root of `body`, `documentElement`, or `scrollingElement` is normalized to `window`.
  - The scroll listener is `{ passive: true }`.
  - `resetProgress` only calls `scrollTo` when `'x' in scrollPosition || 'y' in scrollPosition`.
  - `clampToScrollRange` (default `false`) clamps the position in `resetProgress` and at the top of `tick()`, before lerp and before `dp`/velocity are computed. `maxScroll` is measured on `start()` and re-measured only when `observeContentResize` or `observeViewportResize` is on.
- **`[src/view.js](/Users/Yehonatand/dev/fizban/src/view.js)` (unrelated fixes from E2E):**
  - Sticky stuck-interval math now uses `parentElement` as the containing block and `<=` for the before-start check.
  - `durationRange` is preserved so recomputing an already-transformed view scene does not reuse the resolved duration.
- **Exports & types:**
  - `[index.js](/Users/Yehonatand/dev/fizban/index.js)` exports `Scroll` and `resolveScrollSource`. The other helpers are internal.
  - `[types.d.ts](/Users/Yehonatand/dev/fizban/types.d.ts)` adds `ScrollRangeOffset` (whose object `unit` covers every `@wix/motion` `LengthPercentage` unit, so interact's `ScrollStateParams.offset` passes through without conversion), `observeContentResize`, `clampToScrollRange`, and `contentRoot` on `scrollConfig`, plus the third `velocity` argument and `destroy` on `ScrollScene`.
  - **Gap:** `resolveScrollSource` has no declaration, and `declare module "fizban";` is a shorthand ambient module, so every named import from `fizban` is typed `any`.
- **Controller semantics the Tier 3 handler relies on:**
  - `tick` rounds `p` to 0.1px (`+p.toFixed(1)`) and bails out when `p === lastP`.
  - `calcProgress` returns `0` both before `start` and exactly at `start`, so a handler cannot tell those apart from `progress` alone.
  - Velocity is `dp` normalized by `velocityMax` and passed as `+vp.toFixed(4)`. It is `0` on `start()` and on resize re-ticks.
- **Follow-ups for #22:**
  1. ~~Treat `overflow: hidden` as a scroll container in `resolveScrollSource('nearest')`.~~ Done in #22.
  2. Add a real `declare module 'fizban' { ... }` with `Scroll` and `resolveScrollSource`. Still open: `types.d.ts` keeps the shorthand `declare module "fizban";`, so interact's named imports are `any`. This is useful before Phase 4 imports `resolveScrollSource`, but it doesn't block it.
  3. Clamp the re-applied `lastP` in `refreshDynamicRanges` when `clampToScrollRange` is on. Still open: it calls `tick({ p, vp: 0 })` without clamping. This only matters briefly, because the browser clamps `scrollTop` and fires its own scroll event.
  4. ~~CI for the AVA and Playwright suites.~~ Done in #23. There's still no changelog entry.
- **Release & linking:** run `release-fizban.yml` with `minor` to publish `0.8.0` (a minor release because of the behavior changes above), then set `"fizban": "^0.8.0"` in [`packages/interact/package.json`](packages/interact/package.json) and refresh `yarn.lock`. Until then, it stays linked as `"fizban": "portal:/Users/Yehonatand/dev/fizban"`, which must be replaced before any interact release or PR merge. Phase 4 can be developed against the portal link.

---

## Phase 2: `@wix/interact` Types, Conditions & Resolvers

**Status:** completed. `ScrollStateParams.offset` stays `number | LengthPercentage` (from `@wix/motion`). A number means pixels and percentages resolve against the scroller's scroll range, which is how both CSS `scroll()` `animation-range` and fizban's `transformScrollRangeToOffset` treat them, so the value reaches all three tiers without conversion. fizban also accepts CSS strings and `l`/`s`/`d` viewport units, but those are deliberately not exposed, to stay consistent with `@wix/motion` and `@wix/interact-validate`. `src/handlers/index.ts` has a no-op `scrollState` entry until Phase 4 replaces it.

- **Trigger & handler types:**
  - `[packages/interact/src/types/triggers.ts](packages/interact/src/types/triggers.ts)`: add `Axis = 'x' | 'y'` (with `PointerMoveAxis` and `ScrollStateAxis` as aliases), `ScrollDirection = 'end' | 'start'`, `ScrollStateScroller = 'root' | 'self' | 'nearest' | ScrollStateScrollerContainer` (`{ scrollerSelector: string; containerName?: string } | { scrollerSelector?: string; containerName: string }`), and `ScrollStateParams` (`offset?: number | LengthPercentage`, `direction?`, `axis?`, `scroller?`); add `'scrollState'` to `TriggerType` and `ScrollStateParams` to `TriggerParams`.
  - `[packages/interact/src/types/handlers.ts](packages/interact/src/types/handlers.ts)`: add `scrollState: ScrollStateParams` to `InteractionParamsTypes`.
  - `[packages/interact/src/types/external.ts](packages/interact/src/types/external.ts)`: re-export `Axis`, `ScrollDirection`, `ScrollStateAxis`, `ScrollStateScroller`, `ScrollStateScrollerContainer`, and `ScrollStateParams`.
- **CSS generation types (`[packages/interact/src/types/css.ts](packages/interact/src/types/css.ts)`):**
  - Add `'animation-trigger'` and `'timeline-trigger'` to `ListPropertyName`.
  - Extend `CSSRuleData` with an optional `key` (without it, `childSelector` selects the element from the document), `containers?: string[]`, and `supports?: string`.
- **Resolvers (`[packages/interact/src/core/resolvers.ts](packages/interact/src/core/resolvers.ts)`):**
  - Add `['scrollState', 'alternate']` to `TIME_TRIGGER_TO_DEFAULT_TYPE`.
  - #437 also cascaded interaction-level `'container'` conditions to effects and sequences, and added `getContainerPredicates` to `utils.ts`. Both were removed after the #441 review: only `'media'` conditions cascade, and container queries are built with `getFullPredicateByType`.

---

## Phase 3: Static CSS Rendering in `generate()`

**Status:** completed, and restructured after the review of [#441](https://github.com/wix/interact/pull/441). The scroll-state CSS is no longer computed separately and appended at the end. Global, per-scroller, per-trigger and per-effect declarations all go through the existing list and slot mechanism of `css.ts`, so the cascade and compositions with other effects stay correct. The only new CSS constructs are `@supports` and `@container`. Tests: `test/css.scrollState.spec.ts` (`generate()` output), `test/cssUtils.spec.ts` (builders) and `test/resolvers.spec.ts`. Configs without `scrollState` only gain an `animation-trigger` list that falls back to `none` (as the second review asked, instead of listing it only for configs with triggers).

- **Names.** `abbreviate()` yields `--anm-trggr-N` for `animation-trigger` (the doubled `g` is kept) and `--tmln-trggr-N` for `timeline-trigger`. Timeline trigger names are `--intrct-trggr-<k>` / `--intrct-trggr-c<ci>-<k>`, thresholds `--intrct-scrll-<k>` / `--intrct-scrll-c<ci>-<k>` with `@keyframes intrct-scrll-<k>`. Trigger names are global by default (animation-triggers-1 §2.3), so a target finds a trigger no matter where it is in the tree.
- **Lists.**
  - A new list kind, `trigger`, holds `timeline-trigger` (`--tmln-trggr-N`). `timeline-trigger` only accepts `none` as its whole value, not as one entry, so its fallback (and `@property` initial value) is `--_ none`: a trigger without a timeline that no animation uses, the same idea as `timeline-scope`'s `--_`. A bare `_` (like `transition`'s fallback) is invalid, since the spec requires each entry's name and source, and would invalidate the whole list.
  - `animation-trigger` is an `animation`-kind list property (`--anm-trggr-N`, fallback `none`). It's in `LIST_ANIMATION_PROPERTY_NAMES` after the `animation` shorthand, which resets it, so every config with animations lists it, and an effect only writes it when it isn't `none` or was assigned before. Sequences get `--anm-trggr-slot-N` slots like the other animation properties, so the trigger list lines up with the animation list. Any effect that writes an animation entry without a trigger resets its `--anm-trggr-N` to `none` (a `customEffect` fallback, a sequence effect, or a runtime-only effect).
- **Scrollers are list targets.** `:root` or a `scrollerSelector` becomes a key-less `TargetContext` whose `childSelector` is the scroller selector (`CSSRuleData.key` is optional; without it, `childSelector` selects the element from the document). Each scroller gets its own lists rule with only the lists it holds, concatenated across configs given their `configIndex`.
  - A **threshold** (state effect with `stateAction: 'toggle'`) is an `animation` entry on the scroller: `intrct-scrll-<k> auto linear` with `animation-timeline: scroll(root|self <axis>)` and the offset's range, gated by `@supports SCROLL_TIMELINE_SUPPORTS`. Its `@property` uses syntax `<integer>` (`buildAtPropertyRules`), and its keyframes go through `ctx.keyframesMap`.
  - A **trigger** (time effect without `direction`) is a `timeline-trigger` entry on the scroller: `--intrct-trggr-<k> scroll(root|self <axis>) <range>`.
  - For a `{ containerName }`-only scroller, the trigger is an entry on the interaction's **source** target, with `scroll(nearest <axis>)`, so the named container must be the source's nearest scroll container.
  - Thresholds and triggers are deduplicated by scroller (and source, for `containerName`-only scrollers), axis and range.
  - `container-name` and (for `direction`) `container-type: scroll-state` are plain declarations on the scroller, written once and only when the scroller owns its container (no `containerName`) and a state effect queries it.
- **Global rule** (`buildTriggerPlayStateRule`): when the config has triggers, `@supports SCROLL_TRIGGER_SUPPORTS { :root { --intrct-trggr-ply-stt: running } }`. There's no generated-CSS marker; the runtime uses the instance's `hasGeneratedCSS`. Triggered animations end with `var(--intrct-trggr-ply-stt, paused)` instead of `paused`, so a single global `@supports` un-pauses them where triggers are supported.
- **Effects.**
  - Range helper: `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))` (unreachable `after` phase).
  - State effects apply the state in `@container <container> style(--intrct-scrll-<k>: 1)` (Form 1), plus `and scroll-state(scrolled: <dir>)` (Form 2), or `scroll-state(scrollable: <axis>-start)` alone at `offset: 0`, keeping the reduced-motion variants.
  - Time effects set `--anm-trggr-N: <trigger> <actions>`: `'alternate'` is `play-forwards play-backwards`, `'once'` is `play` (an animation keeps its state, so it plays once), `'repeat'` is `replay reset`, `'state'` is `play pause`.
  - Left to the runtime, with their base `paused` animation or `:state()` CSS only: `scroller: 'self'` / `'nearest'`, a state effect with an offset on a `containerName`-only scroller, sequences, `customEffect`, `stateAction` `'add' | 'remove' | 'clear'`, and time effects with `direction`.
- **Container conditions.** Effect-level container conditions are rendered with `getFullPredicateByType(..., 'container')` as a single `@container` query (`CSSRuleData.containers`). A state effect's scroll-state query nests inside it. Interaction-level container conditions are **not** cascaded to effects and sequences; they only gate interaction-level rules (the `viewProgress` source's `view-timeline`). Interaction media conditions still cascade, as before.
- **Thresholds and triggers aren't gated by conditions**, since they're shared between interactions. Only the consuming target rules carry the effect's media, container and selector conditions.
- **`_generate()`** returns `{ cssRules, listsRule, keyframes, atProperty, timelineScopeRule, scrollStateRule }`. `generate()` emits `atProperty`, keyframes, `cssRules`, `listsRule` (element targets, then one rule per scroller), `timelineScopeRule`, `scrollStateRule`.
- **Decision: Form 2 (`direction`) time effects are left to the runtime.** `generate()` keeps their base `paused` `--anm-N` rule only, with no trigger. Two CSS approaches were tried in Chrome 150 and both failed. The repros (`check-root-range-swap.html`, `check-flicker.html`) were scratch files and are no longer in the repo; recreate them if the decision is revisited.
  - Swapping each trigger's range per direction: changing a trigger's range so that it no longer contains the scroll position doesn't deactivate it, and the spec doesn't define that case, so the exit action never plays.
  - Switching the target's `animation-trigger` between the offset's trigger and an always-active one per direction: every switch re-applies the new trigger's current action, and in Chrome 150 a play action rewinds an animation that's already finished in its direction, so animations flicker near the top and the offset.
    Form 2 **state effects** stay in CSS: transitions reverse from where they are, without rewinding.
- **Known limitations of the list approach:**
  - A scroller element that's also an interact target shares the list custom properties with its own effects, so the two collide (like the documented "the threshold replaces the scroller's animations").
  - When a `containerName`-only source trigger exists, every element target of the config gets a placeholder `--_ none` `timeline-trigger`.
  - An earlier config with no triggers leaves its trigger list as a single `none`. If that config writes several animations on the element, the trigger list no longer lines up with the animation list.
- **Scroller objects (`scroller: { scrollerSelector?, containerName? }`, at least one).** `generate()` resolves every scroller to a `ScrollStateHost` (`id`, `selector?`, `containerName`, `ownsContainer`, `setsContainerName`, `setsContainerType`), deduplicated by `id` with the first description winning:
  - `'root'`: `id` `root`, selector `:root`, container `--intrct-rt`.
  - `{ scrollerSelector }`: `id` `s<djb2 hash of the selector>` (the same in every config, so its lists concatenate across configs), container `--intrct-scrllr-<id>` unless `containerName` is given, `scroll(self <axis>)` timelines.
  - `{ containerName }` only: nothing is written on the scroller; it relies on the container the page sets up.
- **Limitations of the CSS path (accepted, documented in `rules/scrollstate.md` and `docs/api/functions.md`).** These are why `'self'` / `'nearest'` aren't static, why a scroller element must be described by `scrollerSelector` / `containerName`, and why Form 2 time effects are runtime-only.

  | Limitation                                                                                                                                                                                                                                 | Affects                                                                               |
  | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
  | Container queries only reach a target's ancestors, so a target outside the scroller can't react to it. The root is every element's ancestor.                                                                                               | State effects on targets outside a scroller object's element                          |
  | An element can't query its own scroll-state.                                                                                                                                                                                               | `scroller: 'self'` with `direction`                                                   |
  | The threshold animation runs in the scroller's own `animation` list and replaces its animations.                                                                                                                                           | State effects with an offset on a `{ scrollerSelector }` scroller                     |
  | CSS can't select an element by its container name, so it can't hold a threshold.                                                                                                                                                           | State effects with an offset on `{ containerName }` alone                             |
  | A `{ containerName }`-only time effect's trigger is on its source and resolves `scroll(nearest)`, not the name; a scroll container in between (including `overflow: hidden`) captures it. A setup requirement, not covered by the runtime. | Time effects on `{ containerName }` alone                                             |
  | Without `containerName`, the generated `container-name` / `container-type` replace the page's. They're only written when a state effect queries the scroller.                                                                              | State effects on a `{ scrollerSelector }` scroller the page already makes a container |
  | Trigger names are global, so a selector matching several scrollers is ambiguous (Chrome: last in tree order wins).                                                                                                                         | Time effects on a `scrollerSelector` matching several elements                        |
  | CSS can't select the nearest scroll container.                                                                                                                                                                                             | `scroller: 'nearest'`                                                                 |
  | Direction-based trigger switching re-applies actions, which in Chrome 150 rewinds finished animations (flicker); changing a trigger's range doesn't deactivate it.                                                                         | Time effects with `direction`                                                         |

---

## Phase 4: Three-Tier JS Runtime & Double-Play Guard in `@wix/interact`

**Status (Dec 23, 2026):** #442's branch still carried the superseded Phase 2/3 commits, and a cherry-pick of `ed578aa9` conflicted only in the generator-side predicates, so the handler and runtime tests were copied onto `master` (branch `scrollstate-trigger-phase-4-second-try`) and the guard was rewritten. What changed from #442:

- `getScrollStateOffsetCss`, `isZeroScrollStateOffset`, `getScrollStateRangeCss`, `usesScrollStateThreshold` and `getScrollStateCSSSupport` live in `cssUtils.ts`, and `generate()` uses them, so both sides share one predicate. `isScrollStateEffectInCSS` (in `css.ts`) mirrors `effectToCSS`, including instant entrances.
- `addInteraction` decides per resolved effect, before `createTransitionCSS`: `hasGeneratedCSS` (the instance's), `isScrollStateEffectInCSS`, then `canUseNativeScrollStateCSS(target, params, isState, gate)`. The `:root` marker and `InteractCache.configIndex` are gone.
- A gated state reads `<gate>-css` on its target and never infers wrapper support from the runtime's options; the probe implies scroll timelines and style queries, so only the scroll-state and `scrolled` probes are checked on top. A time effect ignores the gate.
- A state target must be strictly inside the container its query reaches: the root, the nearest ancestor named `containerName`, or else the nearest ancestor matching `scrollerSelector`. A selector with no match isn't treated as root coverage.
- Tier 3 starts a scroller/axis's first controller synchronously (active on load is known once `add()` returns) and batches later rebuilds in a microtask.
- A toggled state is removed when its handler is cleaned up, so a media or reduced-motion winner switch, or `remove()`, doesn't leave the previous winner's state behind.
- A watcher is released a microtask after its last listener, so a controller `update()` (media or reduced-motion change) re-attaches to the same watcher, sentinel and scene, and the new winner enters in the same task as the old one leaves.
- `test/scrollState.cascade.spec.ts`'s fallback suite is unskipped and passes against real fizban, with a live winner switch. `test/scrollState.spec.ts` adds the sequence-with-generated-CSS, same-property (no gate), strict-descendant, gate probe and retained-watcher cases.
- **Real-browser check: done (Dec 28)** in `e2e/tests/scroll-state.spec.ts`, see Phase 6.

_Superseded by the Dec 23 status above; kept for the rationale._ **Status (Dec 15, 2026):** [#442](https://github.com/wix/interact/pull/442) implements the handler and runtime tests in [ed578aa9](https://github.com/wix/interact/commit/ed578aa9fc85005e3a80f1448f0bfc15ca74772d) against an older Phase 3. [#441](https://github.com/wix/interact/pull/441) owns CSS generation, the cascade metadata and CSS tests. Keep handler registration, runtime wiring and runtime tests in #442. On rebase, replay the runtime changes onto #441, not the superseded Phase 2/3 commits or their plan. Do not add a second scroll controller for cascading states.

**Runtime contract already documented.** `rules/scrollstate.md`, `full-lean.md`, `integration.md`, `docs/api/types.md` / `functions.md`, `docs/guides/understanding-triggers.md`, and `skills/interactor` already promise all of the following, so the runtime has to deliver them (or the alignment pass has to change the docs):

- The runtime handles every limitation of the CSS path except the setup requirement for a `{ containerName }`-only time effect. That covers `'self'` / `'nearest'`, Form 2 time effects, state effects with an offset on `{ containerName }` alone, sequences, `customEffect`, `stateAction: 'add' | 'remove' | 'clear'`, and state effects on a `{ scrollerSelector }` scroller whose target is **outside** the scroller.
- It also takes over in browsers without the CSS features. `Interact.create()` must still run when the CSS was generated.
- Form 1 is active on load when the page is already past the offset. Form 2 stays inactive on load until the user scrolls.
- `'nearest'` counts `overflow: hidden` ancestors as scroll containers. This comes from fizban's `resolveScrollSource`, merged in #22.
- `stateAction` `'add'` / `'remove'` / `'clear'` apply on enter only. `triggerType` defaults to `'alternate'` and behaves as it does for `viewEnter`.
- A scroller object should be described the same way in every interaction, and its `scrollerSelector` should match a single element.

### Keep from #442

- `InteractCache.configIndex`, forwarding `Interact.setup({ scrollOptionsGetter })`, handler registration, and `TriggerEvent` dispatch to `createTransitionHandler` / `createTimeEffectHandler`. Share watchers by resolved scroller, axis, offset and direction. Notify late subscribers immediately if active and release the watcher with its last subscriber.
- **Tier 2:** for undirected runtime effects with scroll timeline support and adopted stylesheets, share sentinel rules on the scroller. Enter on `animationstart`, leave on `animationend` / `animationcancel`, filtering by host and animation name. Keep `hasForeignAnimations`: any non-sentinel animation, including a Phase 3 threshold, forces Tier 3. Never overwrite the generated animation lists.
- **Tier 3:** one fizban `Scroll` per scroller and axis. Batch controller rebuilds in a microtask, recreate scenes and retain watcher state. Force root, axis, scenes, velocity tracking, clamping, no viewport entry observer and no smoothing after applying user options. Pass the unshifted offset and `duration: 0.01`; enter only at `progress > 0`. Latch direction only on nonzero velocity so resize and controller rebuilds do not change it.

### Rebase checklist for #442 (superseded: applied by porting, see the Dec 23 status)

1. **Port the shared predicates, not the old generator.** Keep #441's list/slot traversal, `getContainerQueries` (including nested named queries), selector-derived scroller IDs and cascade gates. Adapt #442's offset/range helpers, `usesScrollStateThreshold`, `getScrollStateCSSSupport` and `isScrollStateEffectInCSS` to those paths. Replace `scroller.selector` with `scroller.scrollerSelector` in predicates, resolution and fixtures; leave interaction/effect `selector` alone. Preserve keyword resolution via `resolveScrollSource`, closest/document selector lookup and named-ancestor lookup.
2. **Use the instance's `hasGeneratedCSS`.** In `isScrollStateCSSGenerated`, read the source instance's `hasGeneratedCSS` (the `Interact.create()` option, defaulting to whether the page has `<style data-interact-style="<configIndex>">`), not a computed marker on `:root`. Cache feature support, never computed styles.
3. **Carry the gate identity from the CSS slot pass.** `getRuntimeSlots` returns keyframe suffixes and `stateGates`. Look up `getSlotKey(interactionIndex, originalEffectIndex)` before reversing the effects or translate the index back. Keep the gate name on the resolved use site, not the shared definition or `effectId`. Preserve it through references, both attachment paths and reduced-motion replacements (`Object.entries` drops symbols). Do not reconstruct gate names or infer wrapper support from runtime defaults.
4. **Separate CSS playback from stylesheet ownership in `addInteraction`.** Decide per resolved effect before `createTransitionCSS` or handler attachment. Sequences always attach via `_attachSequenceTriggers`. Time effects still require actual CSS animations, no direction, a supported host and `SCROLL_TRIGGER_SUPPORTS`. A non-state override can win the wrapper flag but does not use the state probe to decide playback.
5. **Apply the normal Tier 1 checks first.** Only toggles with style declarations qualify. A state target must be a strict descendant of the actual query container, not the container itself (`contains` includes self). A missing selector match is not proof of native root coverage. Thresholds need `SCROLL_TIMELINE_SUPPORTS` and style queries. At zero offset with direction or a name-only scroller, check scrollability support instead. Direction also needs the `scrolled` probe. `self`, `nearest`, name-only states with nonzero offsets, one-way actions and custom callbacks stay runtime-driven.

### Cascading state effects: two independent decisions

Phase 3 groups effects by interaction and `getElementHash`. When all later effects cover earlier toggle properties, no gate is needed: use the ordinary Tier 1 decision. Otherwise the CSS cascade picks a winner with `--intrct-stt[-c<ci>]-<n>` on the keyed wrapper, queried by the first child. Only media-only groups with a usable wrapper and scroller can do this. Explicit target selectors, lists, `useFirstChild: false` and target selector/container conditions require runtime selection. Do not negate media queries or move target conditions to the wrapper.

A **gated state** takes two separate checks. Whether the generated CSS is on the page is the instance's `hasGeneratedCSS`. Whether CSS drives the state is the target's `getComputedStyle(target).getPropertyValue(gate.name + '-css').trim()` on attachment and reconciliation, a capability probe that's `1` only where the child can query its wrapper (not the winner value or the current scroll position):

- **Generated CSS, probe `1` and all Tier 1 checks pass:** skip both runtime styles and the handler.
- **Generated CSS, otherwise:** attach the existing Tier 2/3 watcher to the selected effect, but do not inject `createTransitionCSS`. Generated state selectors already own the transition slots and target conditions.
- **No generated CSS:** render the selected transition CSS and attach the watcher.

On media changes, reduced-motion changes or disconnect, remove any active toggle owned by the previous winner before attaching its replacement. Unsubscribe without clearing other effects or tearing down shared watchers prematurely.

### Verification in #442

Extend `test/scrollState.spec.ts` and its existing fizban mocks after the rebase. Check the actual `generate()` output, not just a mocked root marker:

- Cover the target probe with and without `hasGeneratedCSS` (and its `data-interact-style` fallback), indexed configs, a CSS-driven sibling beside a runtime-only target, and a target equal to or outside its scroller. Assert both listener counts and stylesheet injection.
- Switch between default `opacity` and desktop `color` while past the offset. Verify only the winner applies, including a non-state override, cancellation/replacement under reduced motion, shared effect references and reconnects. Include a same-property control without a gate.
- Exercise a first-child wrapper, direct targets, lists, nested selectors and named container conditions. Verify a generated threshold forces a runtime sibling onto Tier 3 without replacing the scroller's animations. Retain sequence and direction tests.
- Run the Interact suite and type check. In a real browser verify computed winner, target probe and rendered styles across a breakpoint and scroll boundary; DOM mocks alone cannot establish style-query support.

---

## Phase 5: Static Validation in `@wix/interact-validate`

**Status (Dec 28, 2026):** done. Differences from the sketch below:

- **The drift guard never ran.** `tsconfig.json` only includes `src/` and vitest had no typecheck mode, so `expectTypeOf` was a no-op; type-checked, two existing `reducedMotionPolicy` assertions failed. `vitest.config.ts` now type-checks `test/type-parity.spec.ts` with `tsconfig.test.json`, so `yarn test` (and CI) runs it. `withPluginFields` took `<T extends z.ZodObject<any>>`, which erased every interaction and effect shape to `ZodObject<any>`; it's now generic over the shape.
- **Offset** is `number | Length | Percentage` (a discriminated union on `unit`, so it's type-identical to `@wix/motion`), with a custom `NEGATIVE_OFFSET` at `params.offset`.
- **Scroller objects** are a union of two strict objects (type-identical to `ScrollStateScrollerContainer`); an empty object is `SCHEMA_INVALID_UNION` with a custom message.
- **The containerName-only check is `SCROLL_STATE_NAME_ONLY_OFFSET`, severity `info`** (category `SCROLL_STATE`), not a warning: the runtime handles the case, it's only missing from `generate()`. It mirrors `getScrollStateCSSSupport` (toggled state effects outside sequences, nonzero offset).
- **`RECOMMENDED_FILL_BOTH`** defaults a `scrollState` time effect outside a sequence to `'alternate'`. `hover` / `click` / `activate` / `interest` default to `'alternate'` too but are still only checked on an explicit `triggerType`.
- The guard also compares the whole `TriggerParams` union.

_Original plan:_ Today a `scrollState` interaction fails validation with `SCHEMA_INVALID_UNION`. The drift guard (`test/type-parity.spec.ts`) still passes, because it only covers conditions, top-level config fields, `reducedMotionPolicy`, and plugin keys, not `TriggerType` or trigger params. So it didn't catch Phase 2 adding `'scrollState'` to interact.

- **Schema (`[packages/interact-validate/src/schema/interactions.ts](packages/interact-validate/src/schema/interactions.ts)` & `[packages/interact-validate/src/types.ts](packages/interact-validate/src/types.ts)`):**
  - Add `'scrollState'` to `TriggerType`.
  - Define `ScrollStateParams`: `z.object({ offset: z.union([z.number().min(0), LengthPercentage.refine(v => v.value >= 0)]).optional(), direction: z.enum(['end', 'start']).optional(), axis: z.enum(['y', 'x']).optional(), scroller: z.union([z.enum(['root', 'self', 'nearest']), z.object({ scrollerSelector: z.string().min(1).optional(), containerName: z.string().min(1).optional() }).strict().refine(s => s.scrollerSelector || s.containerName)]).optional() }).strict()`. Add a semantic warning for a `{ containerName }` scroller without `scrollerSelector` that has an `offset` and state effects (never rendered in CSS).
  - Add `ScrollStateInteraction` (accepting `TimeEffect | TimeEffectRef | StateEffect | StateEffectRef`, `sequences`, and `hasEffectsOrSequences` refinement) to `TriggerParams` and the `Interaction` discriminated union.
- **Semantic nudges & drift guard:**
  - `[packages/interact-validate/src/semantic/recommendedPatterns.ts](packages/interact-validate/src/semantic/recommendedPatterns.ts)`: include `scrollState` `TimeEffect`s whose effective `triggerType` (`effect.triggerType ?? 'alternate'`) is in `RETRIGGER_TYPES` when checking `RECOMMENDED_FILL_BOTH`.
  - Extend the drift guard in [`packages/interact-validate/test/type-parity.spec.ts`](packages/interact-validate/test/type-parity.spec.ts) with `toEqualTypeOf` assertions for the inferred `trigger` union against `TriggerType`, and for `ScrollStateParams`, `ScrollStateScroller`, and `ScrollDirection` against `@wix/interact`'s exports. This makes the guard catch the next trigger that's added. Then add schema and semantic unit tests in `packages/interact-validate/test/`.
- **Docs written in this phase** (not done in the docs pass, because they depend on the final codes):
  - [`packages/interact/rules/validate.md`](packages/interact/rules/validate.md): the `scrollState` schema, the new semantic code(s) in the semantic-checks table, and the `RECOMMENDED_FILL_BOTH` row now covering `scrollState`.
  - [`skills/interactor/references/validate.md`](skills/interactor/references/validate.md).
  - [`packages/interact-validate/README.md`](packages/interact-validate/README.md).

---

## Phase 6: Tests, Documentation & Agent Rules/Skills

- **Unit & integration tests (`packages/interact/test/`):**
  - ~~Extend `cssUtils.spec.ts` and the `generate()` tests~~ Done in Phase 3, along with `resolvers.spec.ts` (the `scrollState` default `triggerType`, and container conditions not cascading). `css.scrollState.spec.ts` covers Form 1 / Form 2, deduplication, the `offset: 0` fast path, scroller objects, `configIndex`, reduced motion, deferral, sequence slot alignment, and container conditions.
  - ~~Keep the `resolveScrollSource` mocks and `test/scrollState.spec.ts` from [#442](https://github.com/wix/interact/pull/442). Complete the Phase 4 parity checks above and verify sequence reverse stagger and cleanup across custom element, React and vanilla controllers.~~ Done (Dec 28). Most parity cases were already in `scrollState.spec.ts` / `scrollState.cascade.spec.ts`. Added:
    - `scrollState.cascade.spec.ts`: the winner alone is reapplied when its element reconnects past the offset; a gate stays on the use site of a shared `effects` definition (an ungated use of the same definition still renders its CSS) and survives the reference resolution, so a referenced gated state with its probe set is left to CSS; a nested `selector` and a `listContainer` group (no wrapper, no probe) select the winner at runtime beside the generated CSS. The probe tests now wait a microtask, since a fizban controller starts a microtask after attaching; before that they passed even with the gate dropped.
    - `scrollState.spec.ts`: a time effect winning over a gated state (played by the runtime, or by the generated trigger where supported), and the state on the other breakpoint.
    - `scrollState.controllers.spec.tsx` (new): a `listContainer` sequence under vanilla `add()`, `<interact-element>` and React `<Interaction>` plays on enter, reverses on leave (motion reverses the stagger), is cancelled and stops watching on unmount, and gets a new sequence when mounted again.
  - **Real-browser checks** (`e2e/tests/scroll-state.spec.ts`, all three browsers):
    - In generated-CSS modes, where the browser supports every feature the CSS uses (Chromium), no target of a case the CSS plays gets a runtime state or stylesheet, and `#p2` (only CSS cases) gets no scroll or sentinel listener (it does in runtime modes). Checked to fail with `hasGeneratedCSS: false`.
    - Resizing 1280 → 900 → 1400 → 1280 while the page is past the offset switches `r-gate`'s winner and toggles `r-media`'s interaction, in runtime and generated-CSS modes, with and without custom elements.
    - Sentinel enter/leave and the computed winner were already covered by the existing run of every case.
- **Documentation, rules & skills: first pass done (`44dd6bee`).** It added [`rules/scrollstate.md`](packages/interact/rules/scrollstate.md) and updated:
  - [`rules/full-lean.md`](packages/interact/rules/full-lean.md) and [`rules/integration.md`](packages/interact/rules/integration.md)
  - the root [`README.md`](README.md) and [`packages/interact/README.md`](packages/interact/README.md)
  - [`docs/api/types.md`](packages/interact/docs/api/types.md), [`docs/api/functions.md`](packages/interact/docs/api/functions.md) (the "Scroll-state CSS" section and "Limitations of the CSS path"), and [`docs/guides/understanding-triggers.md`](packages/interact/docs/guides/understanding-triggers.md)
  - [`skills/interactor/SKILL.md`](skills/interactor/SKILL.md), [`references/triggers.md`](skills/interactor/references/triggers.md), and [`references/config-schema.md`](skills/interactor/references/config-schema.md)
  - `scripts/generate-llms.mjs`, to place `scrollstate.md` in the ordering

  These docs describe the final `generate()` split, the scroller objects, and the runtime contract listed in Phase 4. The validator docs moved to Phase 5.

- **Docs alignment pass: done (Dec 28).** What changed against the list below:
  - "The runtime handles every case below" overreached: the threshold replacing the scroller's animations, the generated container replacing the page's, and global trigger names come with the generated CSS, and the runtime can't undo them. `scrollstate.md`, `functions.md` and `skills/interactor/references/triggers.md` now separate the two.
  - Added the runtime scroller resolution (closest / first `scrollerSelector` match, nearest named ancestor, no fallback to root), the Tier 2 sentinel conditions (no other animation on the scroller when the first attaches, no `direction`, not in a shadow root; overrides later animations), and the RTL `axis: 'x'` row.
  - `hasGeneratedCSS` / `data-interact-style` was only in `scrollstate.md`, `functions.md` and `interact-class.md`; it's now next to every "embed the CSS" instruction (`integration.md`, `full-lean.md`, `integration-recipes.md`), the README `create()` options and `config-schema.md`. A linked stylesheet needs `hasGeneratedCSS: true`.
  - `scrollOptionsGetter`: Tier 3 takes only `observeViewportResize` / `observeContentResize` (default `true`); `velocityMax` and the rest are ignored. The forced options listed below are outdated. `interact-class.md` wrongly listed `velocityMax`.
  - Container conditions: four docs said they aren't applied. Now: `generate()` wraps effect/sequence CSS in `@container` (named containers nested), interaction-level ones only wrap the interaction's own rules, and the runtime doesn't evaluate them, so a runtime-played or runtime-styled effect ignores them.
  - `types.md` still said the validator rejects `scrollState`; `config-schema.md` said `selector` for `scrollerSelector`.
  - Not rebuilt: `skills/interactor.skill` (the archive isn't rebuilt per change).

  _Original list:_ This is validation, not a rewrite:
  - Re-check every runtime claim in the files above against the shipped handler: the scope of "the runtime handles every case below", Form 2 being inactive on load, `'nearest'` and `overflow: hidden`, how a scroller object's `scrollerSelector` / `containerName` is resolved at runtime, and taking over in browsers without the CSS features. Fix whichever side diverges.
  - Distinguish generated thresholds, which own the scroller's animation list, from Tier 2 sentinels, which defer to Tier 3 if that list is already in use.
  - [`docs/api/interact-class.md`](packages/interact/docs/api/interact-class.md) and the `scrollOptionsGetter` rows in `full-lean.md` / `config-schema.md`: say that the getter also applies to `scrollState`'s fizban fallback, and which options are forced (`velocityActive`, `clampToScrollRange`, `observeViewportEntry`, `transitionActive`). Today they say it's for `viewProgress` only, or say nothing.
  - [`docs/guides/conditions-and-media-queries.md`](packages/interact/docs/guides/conditions-and-media-queries.md): `generate()` now wraps effect rules in `@container` for interaction- and effect-level `type: 'container'` conditions. That changed for every trigger in Phase 2/3 and isn't documented yet.
  - Check that the validator docs from Phase 5 agree with `scrollstate.md`. For example, the `{ containerName }`-only offset warning should match the "Runtime only" row of the `generate()` table.
  - Regenerate the llms output (`scripts/generate-llms.mjs`) and check that `scrollstate.md` is included.
