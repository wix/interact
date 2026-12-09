---
name: ScrollState Trigger Implementation Plan
overview: Implement the discrete scrollState trigger across fizban (ScrollTimeline JS fallback), @wix/interact (static CSS rendering in generate() and three-tier JS runtime), @wix/interact-validate (schema, semantic checks, and drift guard), and the monorepo documentation and agent rules/skills.
todos:
  - id: fizban-scroll-timeline
    content: ScrollTimeline fallback merged in wix-incubator/fizban#22 (incl. overflow hidden for 'nearest'), CI + release workflow in #23, yarn in #24. Still 0.7.2 on master, unpublished, linked into @wix/interact through portal. Remaining - real `declare module 'fizban'` types, clamp re-applied lastP in refreshDynamicRanges, run the release workflow as `minor` (0.8.0), and replace the portal link with ^0.8.0
    status: in_progress
  - id: interact-types-resolvers
    content: Add scrollState types, CSSRuleData extensions, and default triggerType ('alternate') in packages/interact/src/types/ and resolvers.ts (container condition cascading was dropped after the #441 review)
    status: completed
  - id: interact-generate-css
    content: Implement scrollState and container condition CSS rendering in packages/interact/src/core/cssUtils.ts and css.ts through the list and slot mechanism (thresholds and timeline-triggers as scroller list entries, animation-trigger list property, global play-state @supports, configIndex support)
    status: completed
  - id: interact-runtime-handler
    content: Not started (handlers/index.ts still has a no-op scrollState placeholder). Implement the three-tier runtime handler (Tier 1 skip guard in add.ts mirroring generate()'s CSS/runtime split, Tier 2 phase-event sentinel without clobbering the scroller's animation list, Tier 3 fizban Scroll controller), store configIndex on dataCache, and forward Interact.setup scrollOptionsGetter. Must satisfy the runtime contract the shipped docs already promise (see Phase 4)
    status: pending
  - id: interact-validate-schema
    content: Not started. Add scrollState schema (incl. scroller objects), non-negative offset validation, containerName-only offset warning, RECOMMENDED_FILL_BOTH semantic check, extend the drift guard to cover TriggerType and trigger params (it currently passes without scrollState), and write the validate docs (rules/validate.md, skills validate.md, interact-validate README)
    status: pending
  - id: interact-tests-verify
    content: generate() tests are done (css.scrollState.spec.ts, cssUtils.spec.ts, resolvers.spec.ts). Remaining - add resolveScrollSource to vi.mock('fizban') factories, add scrollState.spec.ts for the runtime tiers, and verify full monorepo build, typecheck, and test suite
    status: pending
  - id: docs-rules-skills
    content: First pass done in 44dd6bee - rules/scrollstate.md (new), full-lean.md, integration.md, root + interact READMEs, docs/api/types.md + functions.md, docs/guides/understanding-triggers.md, skills/interactor SKILL.md + triggers.md + config-schema.md, generate-llms.mjs ordering. They document the final generate() split and the runtime contract up front
    status: completed
  - id: docs-alignment-pass
    content: After Phases 4 and 5, a validation and alignment pass over the already-updated docs/rules/skills against the shipped runtime and validator, plus the small gaps left - interact-class.md (scrollOptionsGetter also applies to scrollState), conditions-and-media-queries.md (generate() now emits @container for container conditions), and skills validate.md / rules validate.md cross-checks
    status: pending
isProject: false
---

# ScrollState Trigger Implementation Plan

## Current Status (Dec 7, 2026)

Branch `scrollstate-trigger-phase-3`, PR [#441](https://github.com/wix/interact/pull/441). Phase 2 and the plan were squash-merged to `master` in [#437](https://github.com/wix/interact/pull/437); this branch also changes some of that code after the #441 review (see Phases 2 and 3).

| Phase                           | State                                                                                                                                                                                                                                         |
| :------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. fizban `ScrollTimeline`      | Merged ([#22](https://github.com/wix-incubator/fizban/pull/22), [#23](https://github.com/wix-incubator/fizban/pull/23), [#24](https://github.com/wix-incubator/fizban/pull/24)), not yet published. Interact uses a `portal:` link.           |
| 2. Types, conditions, resolvers | Done.                                                                                                                                                                                                                                         |
| 3. `generate()` static CSS      | Done, with tests, and restructured onto the list and slot mechanism after the #441 review.                                                                                                                                                    |
| 4. Runtime                      | Not started. `src/handlers/index.ts` still has a no-op `scrollState` entry, and `add.ts` / `Interact.ts` are unchanged.                                                                                                                       |
| 5. `@wix/interact-validate`     | Not started. No changes in the package.                                                                                                                                                                                                       |
| 6. Tests                        | `generate()` tests done. Runtime tests not started.                                                                                                                                                                                           |
| 6. Docs, rules, skills          | First pass done, ahead of the runtime: the docs already describe the runtime's behavior (see "Runtime contract already documented" in Phase 4). What's left is a validation and alignment pass after Phases 4 and 5, plus the validator docs. |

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
    AddCall["addInteraction or _processSequences"] --> Tier1Check{"Generated CSS in DOM and Native CSS Supported?"}
    Tier1Check -->|Yes| Tier1["Tier 1: Pure CSS (skip JS and runtime sheet)"]
    Tier1Check -->|No| Tier2Check{"No direction and CSS scroll supported?"}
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

- **Names.** `abbreviate()` yields `--anm-trggr-N` for `animation-trigger` (the doubled `g` is kept) and `--tmln-trggr-N` for `timeline-trigger`. Timeline trigger names are `--intrct-trgr-<k>` / `--intrct-trgr-c<ci>-<k>`, thresholds `--intrct-scrl-<k>` / `--intrct-scrl-c<ci>-<k>` with `@keyframes intrct-scrl-<k>`. Trigger names are global by default (animation-triggers-1 §2.3), so a target finds a trigger no matter where it is in the tree.
- **Lists.**
  - A new list kind, `trigger`, holds `timeline-trigger` (`--tmln-trggr-N`). `timeline-trigger` only accepts `none` as its whole value, not as one entry, so its fallback (and `@property` initial value) is `--_ none`: a trigger without a timeline that no animation uses, the same idea as `timeline-scope`'s `--_`. A bare `_` (like `transition`'s fallback) is invalid, since the spec requires each entry's name and source, and would invalidate the whole list.
  - `animation-trigger` is an `animation`-kind list property (`--anm-trggr-N`, fallback `none`). It's in `LIST_ANIMATION_PROPERTY_NAMES` after the `animation` shorthand, which resets it, so every config with animations lists it, and an effect only writes it when it isn't `none` or was assigned before. Sequences get `--anm-trggr-slot-N` slots like the other animation properties, so the trigger list lines up with the animation list. Any effect that writes an animation entry without a trigger resets its `--anm-trggr-N` to `none` (a `customEffect` fallback, a sequence effect, or a runtime-only effect).
- **Scrollers are list targets.** `:root` or a `scrollerSelector` becomes a key-less `TargetContext` whose `childSelector` is the scroller selector (`CSSRuleData.key` is optional; without it, `childSelector` selects the element from the document). Each scroller gets its own lists rule with only the lists it holds, concatenated across configs given their `configIndex`.
  - A **threshold** (state effect with `stateAction: 'toggle'`) is an `animation` entry on the scroller: `intrct-scrl-<k> auto linear` with `animation-timeline: scroll(root|self <axis>)` and the offset's range, gated by `@supports SCROLL_TIMELINE_SUPPORTS`. Its `@property` uses syntax `<integer>` (`buildScrollThresholdAtPropertyRule`), and its keyframes go through `ctx.keyframesMap`.
  - A **trigger** (time effect without `direction`) is a `timeline-trigger` entry on the scroller: `--intrct-trgr-<k> scroll(root|self <axis>) <range>`.
  - For a `{ containerName }`-only scroller, the trigger is an entry on the interaction's **source** target, with `scroll(nearest <axis>)`, so the named container must be the source's nearest scroll container.
  - Thresholds and triggers are deduplicated by scroller (and source, for `containerName`-only scrollers), axis and range.
  - `container-name` and (for `direction`) `container-type: scroll-state` are plain declarations on the scroller, written once and only when the scroller owns its container (no `containerName`) and a state effect queries it.
- **Global rule** (`buildScrollStateRule`): `:root { --intrct-scrl[-c<ci>]: 1 }` (named by `getConfigListPropName`), the generated-CSS marker the runtime probes. When the config has triggers, it adds `@supports SCROLL_TRIGGER_SUPPORTS { :root { --intrct-trgr-play-state: running } }`. Triggered animations end with `var(--intrct-trgr-play-state, paused)` instead of `paused`, so a single global `@supports` un-pauses them where triggers are supported.
- **Effects.**
  - Range helper: `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))` (unreachable `after` phase).
  - State effects apply the state in `@container <container> style(--intrct-scrl-<k>: 1)` (Form 1), plus `and scroll-state(scrolled: <dir>)` (Form 2), or `scroll-state(scrollable: <axis>-start)` alone at `offset: 0`, keeping the reduced-motion variants.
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
  - `'root'`: `id` `root`, selector `:root`, container `--intrct-root`.
  - `{ scrollerSelector }`: `id` `s<djb2 hash of the selector>` (the same in every config, so its lists concatenate across configs), container `--intrct-scrlr-<id>` unless `containerName` is given, `scroll(self <axis>)` timelines.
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

**Status:** not started. `src/handlers/index.ts` has a no-op `scrollState: { add, remove }` placeholder. There's no `src/handlers/scrollState.ts`, and `add.ts` / `Interact.ts` have no `scrollState` code.

**Runtime contract already documented.** `rules/scrollstate.md`, `full-lean.md`, `integration.md`, `docs/api/types.md` / `functions.md`, `docs/guides/understanding-triggers.md`, and `skills/interactor` already promise all of the following, so the runtime has to deliver them (or the alignment pass has to change the docs):

- The runtime handles every limitation of the CSS path except the setup requirement for a `{ containerName }`-only time effect. That covers `'self'` / `'nearest'`, Form 2 time effects, state effects with an offset on `{ containerName }` alone, sequences, `customEffect`, `stateAction: 'add' | 'remove' | 'clear'`, and state effects on a `{ scrollerSelector }` scroller whose target is **outside** the scroller.
- It also takes over in browsers without the CSS features. `Interact.create()` must still run when the CSS was generated.
- Form 1 is active on load when the page is already past the offset. Form 2 stays inactive on load until the user scrolls.
- `'nearest'` counts `overflow: hidden` ancestors as scroll containers. This comes from fizban's `resolveScrollSource`, merged in #22.
- `stateAction` `'add'` / `'remove'` / `'clear'` apply on enter only. `triggerType` defaults to `'alternate'` and behaves as it does for `viewEnter`.
- A scroller object should be described the same way in every interaction, and its `scrollerSelector` should match a single element.

**Open issues to resolve before coding:**

- **Tier 2's sentinel would clobber the scroller's `animation`.** The plan below sets an `animation` on `scrollerEl` from an adopted sheet. That's exactly the limitation documented for thresholds ("the threshold animation runs in the scroller's own `animation` list and replaces its animations"). On `:root` or a `{ scrollerSelector }` scroller it would also replace the threshold animations `generate()` wrote for the same scroller's CSS-path interactions, for example a root sequence (runtime) next to a root state effect (CSS). Pick one of these:
  - Host the sentinel on an injected, visually hidden child of the scroller that uses `scroll(nearest <axis>)`. For the root, append it so that no scroll container sits between it and the root.
  - Fall back to Tier 3 whenever the scroller already has `animation-name`s.
  - Drop Tier 2 and always use Tier 3.
- **`configIndex` isn't stored on `dataCache`.** `parseConfig` receives it (for fallback ids), but `InteractCache` (`src/types/internal.ts`) has no field for it. Add one so `add.ts` can probe `--intrct-scrl-c<ci>`.

**Reuse from Phase 3:** `cssUtils.ts` exports `SCROLL_STATE_CONTAINER`, `SCROLL_TIMELINE_SUPPORTS`, `SCROLL_TRIGGER_SUPPORTS`, `TRIGGER_PLAY_STATE`, `getCustomPropName` / `getConfigListPropName` (threshold, trigger and marker names), `getScrollerId`, and `getScrollerContainerName`. The Tier 1 probes and the generated-CSS marker name should use these instead of repeating the strings. The decision about which effects `generate()` renders (in `css.ts`, around `getScrollStateHost`, `triggerScrollState`, and the `stateAction` check) is internal. Either extract it into a shared predicate or mirror it exactly in the skip guard, and test that the two agree.

- **Create `[packages/interact/src/handlers/scrollState.ts](packages/interact/src/handlers/scrollState.ts)`:**
  - **Feature & generated-CSS probes (`canUseNativeScrollStateCSS`):** cached one-time checks for `CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)')`, `@container style(...)` computed-style custom-property probe on `document.body`, `CSS.supports('container-type: scroll-state')` + `@container scroll-state(scrolled: block-end)` computed-style probe, `CSS.supports('animation-trigger: --x play')`, and `getComputedStyle(document.documentElement).getPropertyValue(genMarkerProp).trim() === '1'`.
  - **Tier 2 (Form 1 when JS is required and CSS `scroll()` is supported):** ref-counted adopted `CSSStyleSheet` rule per `(scrollerEl, axisCss, offsetCss)` injecting an empty `@keyframes intrct-scrl-s<n> {}` sentinel on `scrollerEl` (`scroll(self <axisCss>)` + `<range>`) with passive `animationstart`, `animationend`, and `animationcancel` listeners (`e.target === scrollerEl && e.animationName === sentinelName`).
  - **Scroller resolution (Tiers 2 and 3):** keywords use fizban's `resolveScrollSource(scroller, source)`, so they agree on which element scrolls. A scroller object resolves to `source.closest(scrollerSelector) ?? document.querySelector(scrollerSelector)` when it has a `scrollerSelector`, and otherwise to the nearest ancestor of the source whose computed `container-name` includes `containerName` (falling back to the root), the same element a named `@container` query finds.
  - **Tier 1 skip guard for scroller objects:** skip a state effect only when `generate()` rendered it (a `scrollerSelector`, or `containerName` at `offset: 0`) **and** the target is inside the resolved scroller, since container queries can't reach other targets. Skip a time effect without `direction` for any scroller object (a `containerName`-only one's trigger is on the source). The generated-CSS marker stays `--intrct-scrl[-c<ci>]` on `:root`.
  - **Tier 3 (Form 2 without `scrolled:` or Form 1 without CSS `scroll()`):** one ref-counted fizban `Scroll` controller per `(scrollerEl, axis)`.
    - Config: `{ root: scrollerEl, horizontal: axis === 'x', observeViewportResize: true, observeContentResize: true, ...scrollOptionsGetter(), velocityActive: true, clampToScrollRange: true, observeViewportEntry: false, transitionActive: false }`. The options from `scrollOptionsGetter()` are spread before the forced ones, because the trigger breaks if they are overridden: direction comes from velocity, the clamp keeps elastic overscroll from flipping the velocity sign, and lerp smoothing would only delay crossing the threshold.
    - Scene: `{ start: offset, duration: 0.01, effect }`, where `offset` is passed as is (a number or a `LengthPercentage` object) and is **not** shifted by `+0.1px`. Since the controller rounds `p` to 0.1px and `calcProgress` returns `0` exactly at `start`, treating `progress > 0` as active means "active when `scrollOffset > offset`". That also matches the CSS tiers' `calc(offset + 0.1px)` range start for offsets on a 0.1px grid. When `offset` uses `%` or viewport/font units, fizban recomputes it on resize and re-applies the position with velocity `0`.
    - The effect updates a latched `lastDirection` only when `velocity !== 0` (`> 0` means `'end'`, `< 0` means `'start'`). It computes `active = progress > 0 && (!direction || lastDirection === direction)` and dispatches edge-triggered `'scrollstateenter'` / `'scrollstateleave'` `Event`s into `createTransitionHandler` / `createTimeEffectHandler`.
    - On `start()` the first tick has velocity `0`. Form 1 is therefore active right away when the page loads past the threshold, and Form 2 stays inactive until the user scrolls. This matches native `scroll-state(scrolled: none)` on load.
- **Wire runtime integration:**
  - `[packages/interact/src/handlers/index.ts](packages/interact/src/handlers/index.ts)`: register `scrollState: scrollStateHandler`.
  - `[packages/interact/src/core/Interact.ts](packages/interact/src/core/Interact.ts)`: pass `configIndex` onto `instance.dataCache` and forward `Interact.setup({ scrollOptionsGetter })` to `TRIGGER_TO_HANDLER_MODULE_MAP.scrollState.registerOptionsGetter`.
  - `[packages/interact/src/core/add.ts](packages/interact/src/core/add.ts)`: in `addInteraction` (never in `_processSequences`, since sequences need runtime `Sequence.ts` `endDelay` and `--motion-<sequenceId>-index`), return early before `createTransitionCSS` and `TRIGGER_TO_HANDLER_MODULE_MAP.scrollState.add` when `trigger === 'scrollState'` and `canUseNativeScrollStateCSS(...)` returns `true`. The skip is per effect, not per interaction: a `TimeEffect` with `direction` is never generated in CSS (see the Phase 3 decision), so it always goes to the runtime handler, even when the interaction's state effects are skipped.

---

## Phase 5: Static Validation in `@wix/interact-validate`

**Status:** not started. Nothing in `packages/interact-validate` has changed. Today a `scrollState` interaction fails validation with `SCHEMA_INVALID_UNION`. The drift guard (`test/type-parity.spec.ts`) still passes, because it only covers conditions, top-level config fields, `reducedMotionPolicy`, and plugin keys, not `TriggerType` or trigger params. So it didn't catch Phase 2 adding `'scrollState'` to interact.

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
  - Add `resolveScrollSource` to the existing `vi.mock('fizban', ...)` factories (for example in `conditions.spec.ts`), which currently export only `Scroll`. Vitest throws when code reaches an export that the mock does not define.
  - Add `[packages/interact/test/scrollState.spec.ts](packages/interact/test/scrollState.spec.ts)` covering Tier 1 double-play skip guard, Tier 2 phase-event sentinel enter/leave/cancel & ref-counted cleanup, Tier 3 `fizban` `Scroll` integration (direction latching, `offset` units, `scrollOptionsGetter`, `Sequence` reverse stagger), and custom element / React / vanilla controller cleanup.
- **Documentation, rules & skills: first pass done (`44dd6bee`).** It added [`rules/scrollstate.md`](packages/interact/rules/scrollstate.md) and updated:
  - [`rules/full-lean.md`](packages/interact/rules/full-lean.md) and [`rules/integration.md`](packages/interact/rules/integration.md)
  - the root [`README.md`](README.md) and [`packages/interact/README.md`](packages/interact/README.md)
  - [`docs/api/types.md`](packages/interact/docs/api/types.md), [`docs/api/functions.md`](packages/interact/docs/api/functions.md) (the "Scroll-state CSS" section and "Limitations of the CSS path"), and [`docs/guides/understanding-triggers.md`](packages/interact/docs/guides/understanding-triggers.md)
  - [`skills/interactor/SKILL.md`](skills/interactor/SKILL.md), [`references/triggers.md`](skills/interactor/references/triggers.md), and [`references/config-schema.md`](skills/interactor/references/config-schema.md)
  - `scripts/generate-llms.mjs`, to place `scrollstate.md` in the ordering

  These docs describe the final `generate()` split, the scroller objects, and the runtime contract listed in Phase 4. The validator docs moved to Phase 5.

- **Docs alignment pass (after Phases 4 and 5).** This is validation, not a rewrite:
  - Re-check every runtime claim in the files above against the shipped handler: the scope of "the runtime handles every case below", Form 2 being inactive on load, `'nearest'` and `overflow: hidden`, how a scroller object's `scrollerSelector` / `containerName` is resolved at runtime, and taking over in browsers without the CSS features. Fix whichever side diverges.
  - If Tier 2's design changes how the scroller's `animation` is owned (see the open issue in Phase 4), update the "Don't set the scroller's `animation` yourself" notes in `scrollstate.md`, `functions.md`, `integration.md`, and `triggers.md`.
  - [`docs/api/interact-class.md`](packages/interact/docs/api/interact-class.md) and the `scrollOptionsGetter` rows in `full-lean.md` / `config-schema.md`: say that the getter also applies to `scrollState`'s fizban fallback, and which options are forced (`velocityActive`, `clampToScrollRange`, `observeViewportEntry`, `transitionActive`). Today they say it's for `viewProgress` only, or say nothing.
  - [`docs/guides/conditions-and-media-queries.md`](packages/interact/docs/guides/conditions-and-media-queries.md): `generate()` now wraps effect rules in `@container` for interaction- and effect-level `type: 'container'` conditions. That changed for every trigger in Phase 2/3 and isn't documented yet.
  - Check that the validator docs from Phase 5 agree with `scrollstate.md`. For example, the `{ containerName }`-only offset warning should match the "Runtime only" row of the `generate()` table.
  - Regenerate the llms output (`scripts/generate-llms.mjs`) and check that `scrollstate.md` is included.
