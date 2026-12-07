---
name: ScrollState Trigger Implementation Plan
overview: Implement the discrete scrollState trigger across fizban (ScrollTimeline JS fallback), @wix/interact (static CSS rendering in generate() and three-tier JS runtime), @wix/interact-validate (schema, semantic checks, and drift guard), and the monorepo documentation and agent rules/skills.
todos:
  - id: fizban-scroll-timeline
    content: ScrollTimeline fallback merged in wix-incubator/fizban#22 (incl. overflow hidden for 'nearest'), CI + release workflow in
    status: in_progress
  - id: interact-types-resolvers
    content: Add scrollState types, CSSRuleData extensions, default triggerType ('alternate'), and container condition cascading in packages/interact/src/types/, resolvers.ts, and utils.ts
    status: completed
  - id: interact-generate-css
    content: Implement scrollState and container condition CSS rendering in packages/interact/src/core/cssUtils.ts and css.ts (deduplicated :root thresholds, :root timeline-triggers, @supports running --anm-N + --anm-trggr-N, configIndex support)
    status: completed
  - id: interact-runtime-handler
    content: Done. src/handlers/scrollState.ts implements the three tiers (Tier 1 skip guard in add.ts sharing isScrollStateEffectInCSS with generate(), Tier 2 sentinel that falls back to Tier 3 when the scroller already has animations, Tier 3 fizban Scroll per scroller and axis), configIndex is on dataCache, and Interact.setup forwards scrollOptionsGetter. Runtime tests in test/scrollState.spec.ts
    status: completed
  - id: interact-validate-schema
    content: Not started. Add scrollState schema (incl. scroller objects), non-negative offset validation, containerName-only offset warning, RECOMMENDED_FILL_BOTH semantic check, extend the drift guard to cover TriggerType and trigger params (it currently passes without scrollState), and write the validate docs (rules/validate.md, skills validate.md, interact-validate README)
    status: pending
  - id: interact-tests-verify
    content: generate() tests are done (css.spec.ts, cssUtils.spec.ts, resolvers.spec.ts). Remaining - add resolveScrollSource to vi.mock('fizban') factories, add scrollState.spec.ts for the runtime tiers, and verify full monorepo build, typecheck, and test suite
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

## Current Status (Dec 2, 2026)

Branch `scrollstate-trigger-phase-3` (2 commits on `master`: `fbf09ddb` plan + Phase 2, `44dd6bee` Phase 3 + docs), clean working tree.

| Phase | State |
| :--- | :--- |
| 1. fizban `ScrollTimeline` | Merged ([#22](https://github.com/wix-incubator/fizban/pull/22), [#23](https://github.com/wix-incubator/fizban/pull/23), [#24](https://github.com/wix-incubator/fizban/pull/24)), not yet published. Interact uses a `portal:` link. |
| 2. Types, conditions, resolvers | Done. |
| 3. `generate()` static CSS | Done, with tests. The scope changed (see the Phase 3 decisions). |
| 4. Runtime | Done (Dec 6). See the Phase 4 status for the decisions. |
| 5. `@wix/interact-validate` | Not started. No changes in the package. |
| 6. Tests | `generate()` tests and runtime tests (`test/scrollState.spec.ts`) done, and the `fizban` mocks export `resolveScrollSource`. Sequence and custom element / React cleanup coverage for `scrollState` still missing. |
| 6. Docs, rules, skills | First pass done, ahead of the runtime: the docs already describe the runtime's behavior (see "Runtime contract already documented" in Phase 4). What's left is a validation and alignment pass after Phases 4 and 5, plus the validator docs. |

Decisions made since the original plan, all reflected in the code and docs:

- Scroller objects `{ selector?, containerName? }` (at least one) were added to `ScrollStateScroller`. `selector` lets `generate()` write the scroll-state container and thresholds itself. `containerName` names a container the page already sets up.
- `'self'` / `'nearest'` stay runtime-only, because CSS can't select an element's own or nearest scroll container. The docs point pages that scroll inside an element to `{ selector }`.
- Time effects with `direction` are runtime-only, because CSS trigger switching flickers in Chrome 150.
- `'nearest'` counts `overflow: hidden` ancestors as scroll containers (fixed in fizban #22). The docs promise this.
- Container conditions now cascade into `generate()` for every trigger, not just `scrollState`.

## Architecture Overview

`scrollState` introduces a discrete enter/leave trigger (structurally parallel to `hover` and `interest`) covering two forms:
- **Form 1 (`direction` omitted):** active when `scrollOffset > offset`; inactive when `scrollOffset <= offset`.
- **Form 2 (`direction: 'end' | 'start'`):** active when `scrollOffset > offset` **and** last scroll direction matches `direction`; inactive when `scrollOffset <= offset` **or** scroll direction reverses.

```mermaid
flowchart TD
  subgraph buildTime [Build Time CSS Generation]
    Config[InteractConfig] --> ParseInt[parseInteraction]
    ParseInt -->|"scroller is root or a selector, and StateEffect toggle"| ThresholdDedup["scrollThresholds per scroller and its container"]
    ParseInt -->|"scroller is root, a selector or a containerName, and TimeEffect without direction"| TriggerDedup["timelineTriggers per scroller (or per source for containerName-only) and supports animation-trigger"]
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
  - `[packages/interact/src/types/triggers.ts](packages/interact/src/types/triggers.ts)`: add `ScrollDirection = 'end' | 'start'`, `ScrollStateAxis = 'y' | 'x'`, `ScrollStateScroller = 'root' | 'self' | 'nearest' | ScrollStateScrollerContainer` (`{ selector: string; containerName?: string } | { selector?: string; containerName: string }`), and `ScrollStateParams` (`offset?: number | LengthPercentage`, `direction?`, `axis?`, `scroller?`); add `'scrollState'` to `TriggerType` and `ScrollStateParams` to `TriggerParams`.
  - `[packages/interact/src/types/handlers.ts](packages/interact/src/types/handlers.ts)`: add `scrollState: ScrollStateParams` to `InteractionParamsTypes`.
  - `[packages/interact/src/types/external.ts](packages/interact/src/types/external.ts)`: re-export `ScrollDirection`, `ScrollStateAxis`, `ScrollStateScroller`, `ScrollStateScrollerContainer`, and `ScrollStateParams`.
- **CSS generation types (`[packages/interact/src/types/css.ts](packages/interact/src/types/css.ts)`):**
  - Add `'animation-trigger'` to `ListPropertyName`.
  - Extend `CSSRuleData` with `key?: string`, `selector?: string`, `containers?: string[]`, and `supports?: string`.
- **Resolvers & container conditions (`[packages/interact/src/core/resolvers.ts](packages/interact/src/core/resolvers.ts)` & `[packages/interact/src/utils.ts](packages/interact/src/utils.ts)`):**
  - Add `['scrollState', 'alternate']` to `TIME_TRIGGER_TO_DEFAULT_TYPE`.
  - Cascade interaction-level `'container'` conditions alongside `'media'` in `resolveEffectForCSS` and `resolveSequenceForCSS`.
  - Add `getContainerPredicates(conditionNames, conditions): string[]` in `[packages/interact/src/utils.ts](packages/interact/src/utils.ts)` (preserving predicates that already contain `(` such as `(min-width: 350px)`, `sidebar (min-width: 350px)`, or `style(--x: 1)`, and wrapping bare declarations in parentheses).

---

## Phase 3: Static CSS Rendering in `generate()`

**Status:** completed. Unit tests for the builders are in `test/cssUtils.spec.ts`, and `generate()` tests are in `test/css.spec.ts` (`css.generate scrollState` and `css.generate container conditions`). Differences from the bullets below:

- `abbreviate('animation-trigger')` actually yields `--anm-trggr-N` (the doubled `g` is kept), and the shared abbreviation rule was left unchanged. Phase 4 and the Phase 6 docs should use `--anm-trggr-*`.
- Timeline trigger names are `--intrct-trgr-<k>` / `--intrct-trgr-c<ci>-<k>`, declared on their scroller (`:root` or a scroller's `selector`) with fixed ranges and deduplicated by scroller, axis and range. Trigger names are global by default (animation-triggers-1 §2.3), so a target finds a trigger no matter where it is in the tree, inside the scroller or not.
- **Decision: Form 2 (`direction`) time effects are left to the runtime.** `generate()` keeps their base `paused` `--anm-N` rule only, with no trigger. Two CSS approaches were tried in Chrome 150 and both failed. The repros (`check-root-range-swap.html`, `check-flicker.html`) were scratch files and are no longer in the repo; recreate them if the decision is revisited.
  - Swapping each trigger's range per direction (the original `body` triggers): changing a trigger's range so that it no longer contains the scroll position doesn't deactivate it, and the spec doesn't define that case, so the exit action never plays.
  - Switching the target's `animation-trigger` between the offset's trigger and an always-active one per direction: every switch re-applies the new trigger's current action, and in Chrome 150 a play action rewinds an animation that's already finished in its direction (`play-backwards` at the start jumps to the end and plays back), so animations flicker near the top and the offset. Switching only the action pairs on the offset trigger instead misses reversals when a direction flip and an offset crossing land in the same frame, and can't express `direction: 'start'`.
  Form 2 **state effects** stay in CSS: transitions reverse from where they are, without rewinding.
- `timeline-trigger` only accepts `none` as its whole value, not as one list entry. So the multi-config lists fall back to a `--_ scroll()` placeholder (`var(--tmln-trgr-root-c0, --_ scroll())`), the same idea as `timeline-scope`'s `--_`. The `:root` threshold lists use `var(--intrct-anm-c0, none)` / `auto` / `normal` fallbacks, so `--intrct-anm/tmln/rng-*` and `--tmln-trgr-*` need no `@property` rules.
- Thresholds and triggers are not gated by media. Only the consuming target rules carry the effect's media, container, and selector conditions.
- `_generate()` also returns `scrollStateRules` (threshold `@keyframes` plus the setup rules) and `animationTriggerListsRule`. `generate()` emits them in this order: `@property` rules, keyframes, `scrollStateRules`, `cssRules`, `listsRule`, `animationTriggerListsRule`, `timelineScopeRule`. The `animation-trigger` lists rule only covers targets (and their parts) that have a trigger.
- `--anm-trggr-N` is reset to `none` by any effect in the same list entry that writes the entry without a trigger. That covers a `customEffect` fallback, a sequence effect, or a sequence's slot list.
- Container conditions are also applied to every effect rule and to `viewProgress` source rules, not just to sequence list rules.
- **Known limitations:**
  - A later config whose `listsRule` targets the same element resets an earlier config's `animation-trigger` (the `animation` shorthand resets it, and the rules have equal specificity).
  - An earlier config with no triggers leaves its `--anm-trggr-c<i>` as a single `none`. If that config writes several animations on the element, the trigger list no longer lines up with the animation list.
- **Scroller objects (`scroller: { selector?, containerName? }`, at least one).** `ScrollStateScroller` also accepts `ScrollStateScrollerContainer`, exported from `types/external.ts`. `generate()` resolves every scroller to a `ScrollStateHost` (`id`, `selector?`, `containerName`, `ownsContainer`, `usesScrolled`, `used`), deduplicated by `id` with the first description winning:
  - `'root'`: `id` `root`, `selector` `:root`, container `--intrct-root`. Its output is unchanged.
  - `{ selector }`: `id` `s<djb2 hash of the selector>` (the same in every config, so its lists concatenate across configs), container `--intrct-scrlr-<id>` unless `containerName` is given. Thresholds and triggers go on the selector with `scroll(self <axis>)`, in lists named `--intrct-anm/tmln/rng-<id>` and `--tmln-trgr-<id>`. `container-name` / `container-type` are only written when `ownsContainer` (no `containerName`) and a state effect queries the container (the host has thresholds or `usesScrolled`); time effects find the triggers by their global names, so a scroller of time effects alone keeps the page's `container-name`. The same goes for `:root`'s `container-name: --intrct-root`.
  - `{ containerName }` only: no selector, so nothing is written on the scroller; it relies on the container the page sets up. State effects at `offset: 0` query `<name> scroll-state(scrollable: <axis>-start)` (plus `scrolled:` for Form 2); state effects with an offset are left to the runtime (no element to hold the threshold). Time effects without `direction` get a `timeline-trigger` on the interaction's **source** (`[data-interact-key] <childSelector>`) with `scroll(nearest <axis>)`, so the named container must be the source's nearest scroll container. These triggers are deduplicated per host, source, axis and range, and each source's list is named `--tmln-trgr-<djb2 hash of the source selector>` so it concatenates across configs.
  - Thresholds and triggers are deduplicated per host (`<host id> <axis> <offset/range>`); `--intrct-scrl-gen` is always on `:root`, and `:root`'s `container-name` is written only when the root host is used.
  - `'self'` / `'nearest'` stay runtime-only. For a page that scrolls inside an element, the docs recommend `{ selector }`.
- **Limitations of the CSS path (accepted, documented in `rules/scrollstate.md` and `docs/api/functions.md`).** These are why `'self'` / `'nearest'` aren't static, why a scroller element must be described by `selector` / `containerName`, and why Form 2 time effects are runtime-only. The scratch repros (`tmp/scroller-issues/01`-`06`) are no longer in the repo.

  | Limitation | Affects |
  | :--- | :--- |
  | Container queries only reach a target's ancestors, so a target outside the scroller can't react to it. The root is every element's ancestor. | State effects on targets outside a scroller object's element |
  | An element can't query its own scroll-state. | `scroller: 'self'` with `direction` |
  | The threshold animation runs in the scroller's own `animation` list and replaces its animations. | State effects with an offset on a `{ selector }` scroller |
  | CSS can't select an element by its container name, so it can't hold a threshold. | State effects with an offset on `{ containerName }` alone |
  | A `{ containerName }`-only time effect's trigger is on its source and resolves `scroll(nearest)`, not the name; a scroll container in between (including `overflow: hidden`) captures it. A setup requirement, not covered by the runtime. | Time effects on `{ containerName }` alone |
  | Without `containerName`, the generated `container-name` / `container-type` replace the page's. They're only written when a state effect queries the scroller. | State effects on a `{ selector }` scroller the page already makes a container |
  | Trigger names are global, so a selector matching several scrollers is ambiguous (Chrome: last in tree order wins). | Time effects on a `selector` matching several elements |
  | CSS can't select the nearest scroll container. | `scroller: 'nearest'` |
  | Direction-based trigger switching re-applies actions, which in Chrome 150 rewinds finished animations (flicker); changing a trigger's range doesn't deactivate it. | Time effects with `direction` |

- **Rule & list builders (`[packages/interact/src/core/cssUtils.ts](packages/interact/src/core/cssUtils.ts)`):**
  - Add `'animation-trigger': 'none'` to `LIST_PROPERTY_FALLBACKS` (`abbreviate('animation-trigger')` yields `--anm-trggr-0` / `--anm-trggr-c0-0` / `--anm-trggr-c0`).
  - Update `CSSRuleToString(rule)` to use `rule.selector ?? \`[data-interact-key="${rule.key}"]\`` and wrap innermost-to-outermost in `rule.containers` (nested `@container`), `rule.media` (`@media`), and `rule.supports` (`@supports`).
  - Extend `buildSequenceListsRule` to attach `containers` from `getContainerPredicates`.
  - Extend `buildAtPropertyRules` with `hasAnimationTriggers: boolean = false` so `@property --anm-trggr-*` rules are emitted only when at least one `scrollState` `TimeEffect` is generated (keeping existing configs byte-for-byte unchanged).
  - Add `buildAnimationTriggerListsRule(targets, animationLength, configIndex)` wrapped in `@supports (animation-trigger: --x play)` with `configIndex` list concatenation.
  - Add `buildScrollStateSetupRules(ctx)` emitting:
    - `:root` generation marker `--intrct-scrl-gen: 1` (or `--intrct-scrl-gen-c<configIndex>: 1`).
    - Separate longhands `container-name: --intrct-root` and (under `@supports (container-type: scroll-state)` when any interaction sets `direction`) `container-type: scroll-state`, preventing multi-config `container:` shorthands from resetting `container-type`.
    - Deduplicated `:root` threshold animations (`@property --intrct-scrl-<k>` `<integer>` `0`, `@keyframes intrct-scrl-<k>` `0%, 100% { --intrct-scrl-<k>: 1; }`, and coordinated `--intrct-anm/tmln/rng-*` lists with `configIndex` concatenation inside `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`, declaring `animation` before `animation-timeline` and `animation-range`).
    - Deduplicated `timeline-trigger` lists on `:root` (`--tmln-trgr-root-*`), holding the offset triggers of Form 1 time effects (Form 2 time effects have none, see the decision above).
- **Effect & interaction compilation (`[packages/interact/src/core/css.ts](packages/interact/src/core/css.ts)`):**
  - Range helper: `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))` (unreachable `after` phase).
  - Defer `scrollState` trigger wiring to runtime (while still emitting base `--trns-N` + `:state()` or `paused` `--anm-N` + `@keyframes` rules and keeping `collectSlots` / `getKeyframeSlots` identical) when `scroller` is `'self'` / `'nearest'` (or, for a state effect, a `containerName`-only object with an offset), `sequence` is present, `customEffect` is used, or `StateEffect.stateAction` is `'add' | 'remove' | 'clear'`.
  - For `StateEffect` (root or scroller-object host, `stateAction === 'toggle'`): emit `@container <host containerName>` rule with `style(--intrct-scrl-<k>: 1)` (Form 1), `style(--intrct-scrl-<k>: 1) and scroll-state(scrolled: <dir>)` (Form 2 `offset > 0`), or zero-animation `scroll-state(scrollable: <axis>-start) and scroll-state(scrolled: <dir>)` (Form 2 `offset === 0`), preserving reduced-motion variants (`0ms` collapsed transition duration with active state intact).
  - For `TimeEffect` (any host, `!sequence`, no `direction`): keep base `paused` `--anm-N` rule and emit `@supports`-gated rule setting `--anm-N` without `paused` (`anim.animation.replace(/\s+paused$/, '')`) and `--anm-trggr-N` (`animations.map(() => \`${triggerName} ${actions}\`).join(', ')`) for `'alternate' -> 'play-forwards play-backwards'`, `'once' -> 'play'` (`play-once` was removed from animation-triggers-1: an animation keeps its own state, so `play` without a reverse/reset/replay plays once), `'repeat' -> 'replay reset'`, and `'state' -> 'play pause'`. Track `--anm-trggr-N` in `current.assigned` so cascading `customEffect` overrides reset it to `none`.
  - Emit `animationTriggerListsRule` strictly **after** `listsRule` in `generate()` so the `animation` shorthand in `listsRule` never resets `animation-trigger`.

---

## Phase 4: Three-Tier JS Runtime & Double-Play Guard in `@wix/interact`

**Status:** done (Dec 6, 2026). How the open issues and details below were resolved:

- **Tier 2 vs. the scroller's `animation`:** Tier 2 is kept, but a watcher uses it only when the scroller's computed `animation-name` has no names other than the runtime's own sentinels (`intrct-scrl-s<n>`). Otherwise, including when `generate()` wrote threshold animations on the scroller, it uses Tier 3. The sentinels of a scroller share one rule in one adopted sheet, on `:root` (with `scroll(root <axis>)`) or on a `[data-interact-scroll-state="<n>"]` attribute the runtime sets on the scroller (`scroll(self <axis>)`, removed with its last sentinel). The longhands are `!important` so page-wide resets (e.g. reduced motion) don't stop them. Tier 2 also needs `document.adoptedStyleSheets`.
- **Shared predicate:** `isScrollStateEffectInCSS(effect, params)` and `getScrollStateCSSSupport(params)` in `css.ts` decide which effects `generate()` wires, and `effectToCSS` uses them. `usesScrollStateThreshold`, `isZeroScrollStateOffset`, `getScrollStateOffsetCss`, and `getScrollStateRangeCss` moved to `cssUtils.ts`, shared with the runtime. `test/scrollState.spec.ts` checks the predicate against `generate()`'s output for every scroller × offset × direction.
- **Tier 1 probes (`canUseNativeScrollStateCSS` in the handler):** the `:root` marker is read every time (not cached). `CSS.supports()` results and a one-time DOM probe for style queries and `scroll-state(scrolled: none)` are cached (`scrollStateHandler.reset()` clears them).
- **Tier 3:** one controller per (scroller, axis). Its scenes are fixed on creation, so it's recreated (batched in a microtask) whenever its watchers change, with new scene objects, since fizban resolves offsets on the scene in place. Watcher state (`active`, latched `lastDirection`) lives outside the controller, so a rebuild's velocity-0 first tick doesn't change it. `root` and `horizontal` are forced after `scrollOptionsGetter()` too, not only the four options in the plan. The window scroller is passed as `document.documentElement`, which fizban normalizes to `window`.
- **Watchers:** effects with the same scroller, axis, offset, and direction share one watcher. A subscriber that joins an active watcher gets an enter right away. A `'once'` time effect unsubscribes after its first enter.

**Runtime contract already documented.** `rules/scrollstate.md`, `full-lean.md`, `integration.md`, `docs/api/types.md` / `functions.md`, `docs/guides/understanding-triggers.md`, and `skills/interactor` already promise all of the following, so the runtime has to deliver them (or the alignment pass has to change the docs):

- The runtime handles every limitation of the CSS path except the setup requirement for a `{ containerName }`-only time effect. That covers `'self'` / `'nearest'`, Form 2 time effects, state effects with an offset on `{ containerName }` alone, sequences, `customEffect`, `stateAction: 'add' | 'remove' | 'clear'`, and state effects on a `{ selector }` scroller whose target is **outside** the scroller.
- It also takes over in browsers without the CSS features. `Interact.create()` must still run when the CSS was generated.
- Form 1 is active on load when the page is already past the offset. Form 2 stays inactive on load until the user scrolls.
- `'nearest'` counts `overflow: hidden` ancestors as scroll containers. This comes from fizban's `resolveScrollSource`, merged in #22.
- `stateAction` `'add'` / `'remove'` / `'clear'` apply on enter only. `triggerType` defaults to `'alternate'` and behaves as it does for `viewEnter`.
- A scroller object should be described the same way in every interaction, and its `selector` should match a single element.

**Open issues to resolve before coding:**

- **Tier 2's sentinel would clobber the scroller's `animation`.** The plan below sets an `animation` on `scrollerEl` from an adopted sheet. That's exactly the limitation documented for thresholds ("the threshold animation runs in the scroller's own `animation` list and replaces its animations"). On `:root` or a `{ selector }` scroller it would also replace the threshold animations `generate()` wrote for the same scroller's CSS-path interactions, for example a root sequence (runtime) next to a root state effect (CSS). Pick one of these:
  - Host the sentinel on an injected, visually hidden child of the scroller that uses `scroll(nearest <axis>)`. For the root, append it so that no scroll container sits between it and the root.
  - Fall back to Tier 3 whenever the scroller already has `animation-name`s.
  - Drop Tier 2 and always use Tier 3.
- **`configIndex` isn't stored on `dataCache`.** `parseConfig` receives it (for fallback ids), but `InteractCache` (`src/types/internal.ts`) has no field for it. Add one so `add.ts` can probe `--intrct-scrl-gen-c<ci>`.

**Reuse from Phase 3:** `cssUtils.ts` exports `SCROLL_STATE_CONTAINER`, `SCROLL_TIMELINE_SUPPORTS`, `SCROLL_TRIGGER_SUPPORTS`, `ANIMATION_TRIGGER_SUPPORTS`, `getScrollStateName`, `getScrollerId`, and `getScrollerContainerName`. The Tier 1 probes and the generated-CSS marker name should use these instead of repeating the strings. The decision about which effects `generate()` renders (in `css.ts`, around `getScrollStateHost`, `triggerScrollState`, and the `stateAction` check) is internal. Either extract it into a shared predicate or mirror it exactly in the skip guard, and test that the two agree.

- **Create `[packages/interact/src/handlers/scrollState.ts](packages/interact/src/handlers/scrollState.ts)`:**
  - **Feature & generated-CSS probes (`canUseNativeScrollStateCSS`):** cached one-time checks for `CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)')`, `@container style(...)` computed-style custom-property probe on `document.body`, `CSS.supports('container-type: scroll-state')` + `@container scroll-state(scrolled: block-end)` computed-style probe, `CSS.supports('animation-trigger: --x play')`, and `getComputedStyle(document.documentElement).getPropertyValue(genMarkerProp).trim() === '1'`.
  - **Tier 2 (Form 1 when JS is required and CSS `scroll()` is supported):** ref-counted adopted `CSSStyleSheet` rule per `(scrollerEl, axisCss, offsetCss)` injecting an empty `@keyframes intrct-scrl-s<n> {}` sentinel on `scrollerEl` (`scroll(self <axisCss>)` + `<range>`) with passive `animationstart`, `animationend`, and `animationcancel` listeners (`e.target === scrollerEl && e.animationName === sentinelName`).
  - **Scroller resolution (Tiers 2 and 3):** keywords use fizban's `resolveScrollSource(scroller, source)`, so they agree on which element scrolls. A scroller object resolves to `source.closest(selector) ?? document.querySelector(selector)` when it has a `selector`, and otherwise to the nearest ancestor of the source whose computed `container-name` includes `containerName` (falling back to the root), the same element a named `@container` query finds.
  - **Tier 1 skip guard for scroller objects:** skip a state effect only when `generate()` rendered it (a `selector`, or `containerName` at `offset: 0`) **and** the target is inside the resolved scroller, since container queries can't reach other targets. Skip a time effect without `direction` for any scroller object (a `containerName`-only one's trigger is on the source). The generated-CSS marker stays `--intrct-scrl-gen[-c<ci>]` on `:root`.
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
  - Define `ScrollStateParams`: `z.object({ offset: z.union([z.number().min(0), LengthPercentage.refine(v => v.value >= 0)]).optional(), direction: z.enum(['end', 'start']).optional(), axis: z.enum(['y', 'x']).optional(), scroller: z.union([z.enum(['root', 'self', 'nearest']), z.object({ selector: z.string().min(1).optional(), containerName: z.string().min(1).optional() }).strict().refine(s => s.selector || s.containerName)]).optional() }).strict()`. Add a semantic warning for a `{ containerName }` scroller without `selector` that has an `offset` and state effects (never rendered in CSS).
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
  - ~~Extend `cssUtils.spec.ts` and `css.spec.ts`~~ Done in Phase 3, along with `resolvers.spec.ts` (the `scrollState` default `triggerType` and container-condition cascading). `css.spec.ts` has `css.generate scrollState` and `css.generate container conditions`, which cover Form 1 / Form 2, deduplication, the `offset: 0` fast path, scroller objects, `configIndex`, reduced motion, deferral, and the ordering of the lists rules.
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
  - Re-check every runtime claim in the files above against the shipped handler: the scope of "the runtime handles every case below", Form 2 being inactive on load, `'nearest'` and `overflow: hidden`, how a scroller object's `selector` / `containerName` is resolved at runtime, and taking over in browsers without the CSS features. Fix whichever side diverges.
  - If Tier 2's design changes how the scroller's `animation` is owned (see the open issue in Phase 4), update the "Don't set the scroller's `animation` yourself" notes in `scrollstate.md`, `functions.md`, `integration.md`, and `triggers.md`.
  - [`docs/api/interact-class.md`](packages/interact/docs/api/interact-class.md) and the `scrollOptionsGetter` rows in `full-lean.md` / `config-schema.md`: say that the getter also applies to `scrollState`'s fizban fallback, and which options are forced (`velocityActive`, `clampToScrollRange`, `observeViewportEntry`, `transitionActive`). Today they say it's for `viewProgress` only, or say nothing.
  - [`docs/guides/conditions-and-media-queries.md`](packages/interact/docs/guides/conditions-and-media-queries.md): `generate()` now wraps effect rules in `@container` for interaction- and effect-level `type: 'container'` conditions. That changed for every trigger in Phase 2/3 and isn't documented yet.
  - Check that the validator docs from Phase 5 agree with `scrollstate.md`. For example, the `{ containerName }`-only offset warning should match the "Runtime only" row of the `generate()` table.
  - Regenerate the llms output (`scripts/generate-llms.mjs`) and check that `scrollstate.md` is included.
