---
name: ScrollState Trigger Implementation Plan
overview: Implement the discrete scrollState trigger across fizban (ScrollTimeline JS fallback), @wix/interact (static CSS rendering in generate() and three-tier JS runtime), @wix/interact-validate (schema, semantic checks, and drift guard), and the monorepo documentation and agent rules/skills.
todos:
  - id: fizban-scroll-timeline
    content: ScrollTimeline fallback in fizban is implemented in wix-incubator/fizban#22 (open, unreleased). Already linked into @wix/interact through portal. Remaining - address review follow-ups, merge, publish a minor release (0.8.0), and replace the portal link with the published version
    status: in_progress
  - id: interact-types-resolvers
    content: Add scrollState types, CSSRuleData extensions, default triggerType ('alternate'), and container condition cascading in packages/interact/src/types/, resolvers.ts, and utils.ts
    status: completed
  - id: interact-generate-css
    content: Implement scrollState and container condition CSS rendering in packages/interact/src/core/cssUtils.ts and css.ts (deduplicated :root thresholds, :root/body timeline-triggers, @supports running --anm-N + --anm-trgr-N, configIndex support)
    status: pending
  - id: interact-runtime-handler
    content: Implement three-tier scrollState runtime handler (Tier 1 native CSS skip guard in add.ts, Tier 2 phase-event sentinel, Tier 3 fizban Scroll controller, and Interact.setup scrollOptionsGetter forwarding)
    status: pending
  - id: interact-validate-schema
    content: Add scrollState schema, non-negative offset validation, RECOMMENDED_FILL_BOTH semantic check, and type-parity tests in packages/interact-validate
    status: pending
  - id: interact-tests-verify
    content: Add unit/integration tests in packages/interact/test/ (css.spec.ts, cssUtils.spec.ts, scrollState.spec.ts) and verify full monorepo build, typecheck, and test suite
    status: pending
  - id: docs-rules-skills
    content: Update docs, READMEs, packages/interact/rules/ (new scrollstate.md + full-lean/integration/validate), and skills/interactor/ references
    status: pending
isProject: false
---

# ScrollState Trigger Implementation Plan

## Architecture Overview

`scrollState` introduces a discrete enter/leave trigger (structurally parallel to `hover` and `interest`) covering two forms:
- **Form 1 (`direction` omitted):** active when `scrollOffset > offset`; inactive when `scrollOffset <= offset`.
- **Form 2 (`direction: 'end' | 'start'`):** active when `scrollOffset > offset` **and** last scroll direction matches `direction`; inactive when `scrollOffset <= offset` **or** scroll direction reverses.

```mermaid
flowchart TD
  subgraph buildTime [Build Time CSS Generation]
    Config[InteractConfig] --> ParseInt[parseInteraction]
    ParseInt -->|"scroller is root and StateEffect toggle"| ThresholdDedup["scrollThresholds and container --intrct-root"]
    ParseInt -->|"scroller is root and TimeEffect"| TriggerDedup["timelineTriggers and supports animation-trigger"]
    ParseInt -->|"Sequence or customEffect or non-root"| BaseCSSOnly["Paused --anm-N or :state CSS only"]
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

**Status:** implemented in [wix-incubator/fizban#22](https://github.com/wix-incubator/fizban/pull/22) (branch `implement-scroll-timeline`, open, no reviews, no CI configured, `package.json` still at `0.7.2`). 61 AVA unit tests and 159 Playwright E2E tests (Chromium, Firefox, WebKit, with native `ScrollTimeline` parity checks) pass locally. What the PR actually implements:

- **`[src/scrollTimeline.js](/Users/Yehonatand/dev/fizban/src/scrollTimeline.js)` (new):**
  - `resolveScrollSource(scroller = 'root', sourceElement)`: `'root'`, missing, or unknown keywords map to `window`; `'self'` maps to `sourceElement` (falls back to `window`); `'nearest'` walks up from `sourceElement.parentElement` and returns the first ancestor whose computed `overflow-y`, `overflow-x`, or `overflow` shorthand is `auto | scroll | overlay`. The walk stops at `body` / `documentElement` / `scrollingElement` and returns `window`. **Divergence from CSS:** `overflow: hidden` ancestors are skipped, while native `scroll(nearest)` treats them as scroll containers.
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
- **Review follow-ups for #22 (non-blocking for interact):**
  1. Treat `overflow: hidden` as a scroll container in `resolveScrollSource('nearest')` to match CSS.
  2. Add a real `declare module 'fizban' { ... }` with `Scroll` and `resolveScrollSource`.
  3. Clamp the re-applied `lastP` in `refreshDynamicRanges` when `clampToScrollRange` is on. This only matters briefly, because the browser clamps `scrollTop` and fires its own scroll event.
  4. Add a PR description, a changelog entry, and CI for the AVA and Playwright suites.
- **Release & linking:** merge, publish as a minor release (`0.8.0`, because of the behavior changes above), then bump `"fizban"` in `[packages/interact/package.json](packages/interact/package.json)`. Until then, it stays linked as `"fizban": "portal:/Users/Yehonatand/dev/fizban"` (already set in `package.json` and `yarn.lock`). That link must be replaced with the published version before an interact release.

---

## Phase 2: `@wix/interact` Types, Conditions & Resolvers

**Status:** completed. `ScrollStateParams.offset` stays `number | LengthPercentage` (from `@wix/motion`). A number means pixels and percentages resolve against the scroller's scroll range, which is how both CSS `scroll()` `animation-range` and fizban's `transformScrollRangeToOffset` treat them, so the value reaches all three tiers without conversion. fizban also accepts CSS strings and `l`/`s`/`d` viewport units, but those are deliberately not exposed, to stay consistent with `@wix/motion` and `@wix/interact-validate`. `src/handlers/index.ts` has a no-op `scrollState` entry until Phase 4 replaces it.

- **Trigger & handler types:**
  - `[packages/interact/src/types/triggers.ts](packages/interact/src/types/triggers.ts)`: add `ScrollDirection = 'end' | 'start'`, `ScrollStateAxis = 'y' | 'x'`, `ScrollStateScroller = 'root' | 'self' | 'nearest'`, and `ScrollStateParams` (`offset?: number | LengthPercentage`, `direction?`, `axis?`, `scroller?`); add `'scrollState'` to `TriggerType` and `ScrollStateParams` to `TriggerParams`.
  - `[packages/interact/src/types/handlers.ts](packages/interact/src/types/handlers.ts)`: add `scrollState: ScrollStateParams` to `InteractionParamsTypes`.
  - `[packages/interact/src/types/external.ts](packages/interact/src/types/external.ts)`: re-export `ScrollDirection`, `ScrollStateAxis`, `ScrollStateScroller`, and `ScrollStateParams`.
- **CSS generation types (`[packages/interact/src/types/css.ts](packages/interact/src/types/css.ts)`):**
  - Add `'animation-trigger'` to `ListPropertyName`.
  - Extend `CSSRuleData` with `key?: string`, `selector?: string`, `containers?: string[]`, and `supports?: string`.
- **Resolvers & container conditions (`[packages/interact/src/core/resolvers.ts](packages/interact/src/core/resolvers.ts)` & `[packages/interact/src/utils.ts](packages/interact/src/utils.ts)`):**
  - Add `['scrollState', 'alternate']` to `TIME_TRIGGER_TO_DEFAULT_TYPE`.
  - Cascade interaction-level `'container'` conditions alongside `'media'` in `resolveEffectForCSS` and `resolveSequenceForCSS`.
  - Add `getContainerPredicates(conditionNames, conditions): string[]` in `[packages/interact/src/utils.ts](packages/interact/src/utils.ts)` (preserving predicates that already contain `(` such as `(min-width: 350px)`, `sidebar (min-width: 350px)`, or `style(--x: 1)`, and wrapping bare declarations in parentheses).

---

## Phase 3: Static CSS Rendering in `generate()`

- **Rule & list builders (`[packages/interact/src/core/cssUtils.ts](packages/interact/src/core/cssUtils.ts)`):**
  - Add `'animation-trigger': 'none'` to `LIST_PROPERTY_FALLBACKS` (`abbreviate('animation-trigger')` yields `--anm-trgr-0` / `--anm-trgr-c0-0` / `--anm-trgr-c0`).
  - Update `CSSRuleToString(rule)` to use `rule.selector ?? \`[data-interact-key="${rule.key}"]\`` and wrap innermost-to-outermost in `rule.containers` (nested `@container`), `rule.media` (`@media`), and `rule.supports` (`@supports`).
  - Extend `buildSequenceListsRule` to attach `containers` from `getContainerPredicates`.
  - Extend `buildAtPropertyRules` with `hasAnimationTriggers: boolean = false` so `@property --anm-trgr-*` rules are emitted only when at least one `scrollState` `TimeEffect` is generated (keeping existing configs byte-for-byte unchanged).
  - Add `buildAnimationTriggerListsRule(targets, animationLength, configIndex)` wrapped in `@supports (animation-trigger: --x play)` with `configIndex` list concatenation.
  - Add `buildScrollStateSetupRules(ctx)` emitting:
    - `:root` generation marker `--intrct-scrl-gen: 1` (or `--intrct-scrl-gen-c<configIndex>: 1`).
    - Separate longhands `container-name: --intrct-root` and (under `@supports (container-type: scroll-state)` when any interaction sets `direction`) `container-type: scroll-state`, preventing multi-config `container:` shorthands from resetting `container-type`.
    - Deduplicated `:root` threshold animations (`@property --intrct-scrl-<k>` `<integer>` `0`, `@keyframes intrct-scrl-<k>` `0%, 100% { --intrct-scrl-<k>: 1; }`, and coordinated `--intrct-anm/tmln/rng-*` lists with `configIndex` concatenation inside `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`, declaring `animation` before `animation-timeline` and `animation-range`).
    - Deduplicated `timeline-trigger` lists on `:root` (`--tmln-trgr-root-*` for Form 1) and `body` (`--tmln-trgr-body-*` for Form 2, defaulting to unreachable `calc(100% + 1px) calc(100% + 2px)` and switching to `<range>` inside `@container --intrct-root scroll-state(scrolled: <dir>)` under the Kleene tautology `@container --intrct-root scroll-state(scrolled: <dir>) or (not scroll-state(scrolled: <dir>))`).
- **Effect & interaction compilation (`[packages/interact/src/core/css.ts](packages/interact/src/core/css.ts)`):**
  - Range helper: `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))` (unreachable `after` phase).
  - Defer `scrollState` trigger wiring to runtime (while still emitting base `--trns-N` + `:state()` or `paused` `--anm-N` + `@keyframes` rules and keeping `collectSlots` / `getKeyframeSlots` identical) when `scroller !== 'root'`, `sequence` is present, `customEffect` is used, or `StateEffect.stateAction` is `'add' | 'remove' | 'clear'`.
  - For `StateEffect` (`scroller === 'root'`, `stateAction === 'toggle'`): emit `@container --intrct-root` rule with `style(--intrct-scrl-<k>: 1)` (Form 1), `style(--intrct-scrl-<k>: 1) and scroll-state(scrolled: <dir>)` (Form 2 `offset > 0`), or zero-animation `scroll-state(scrollable: <axis>-start) and scroll-state(scrolled: <dir>)` (Form 2 `offset === 0`), preserving reduced-motion variants (`0ms` collapsed transition duration with active state intact).
  - For `TimeEffect` (`scroller === 'root'`, `!sequence`): keep base `paused` `--anm-N` rule and emit `@supports`-gated rule setting `--anm-N` without `paused` (`anim.animation.replace(/\s+paused$/, '')`) and `--anm-trgr-N` (`animations.map(() => \`${triggerName} ${actions}\`).join(', ')`) for `'alternate' -> 'play-forwards play-backwards'`, `'once' -> 'play-once'`, `'repeat' -> 'replay reset'`, and `'state' -> 'play pause'`. Track `--anm-trgr-N` in `current.assigned` so cascading `customEffect` overrides reset it to `none`.
  - Emit `animationTriggerListsRule` strictly **after** `listsRule` in `generate()` so the `animation` shorthand in `listsRule` never resets `animation-trigger`.

---

## Phase 4: Three-Tier JS Runtime & Double-Play Guard in `@wix/interact`

- **Create `[packages/interact/src/handlers/scrollState.ts](packages/interact/src/handlers/scrollState.ts)`:**
  - **Feature & generated-CSS probes (`canUseNativeScrollStateCSS`):** cached one-time checks for `CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)')`, `@container style(...)` computed-style custom-property probe on `document.body`, `CSS.supports('container-type: scroll-state')` + `@container scroll-state(scrolled: block-end)` computed-style probe, `CSS.supports('animation-trigger: --x play')`, and `getComputedStyle(document.documentElement).getPropertyValue(genMarkerProp).trim() === '1'`.
  - **Tier 2 (Form 1 when JS is required and CSS `scroll()` is supported):** ref-counted adopted `CSSStyleSheet` rule per `(scrollerEl, axisCss, offsetCss)` injecting an empty `@keyframes intrct-scrl-s<n> {}` sentinel on `scrollerEl` (`scroll(self <axisCss>)` + `<range>`) with passive `animationstart`, `animationend`, and `animationcancel` listeners (`e.target === scrollerEl && e.animationName === sentinelName`).
  - **Scroller resolution (Tiers 2 and 3):** both use fizban's `resolveScrollSource(scroller, source)`, so they agree on which element scrolls. They inherit fizban's `nearest` divergence (`overflow: hidden` ancestors are skipped, see the Phase 1 follow-ups). Tier 1 only handles `scroller === 'root'`, so it is not affected.
  - **Tier 3 (Form 2 without `scrolled:` or Form 1 without CSS `scroll()`):** one ref-counted fizban `Scroll` controller per `(scrollerEl, axis)`.
    - Config: `{ root: scrollerEl, horizontal: axis === 'x', observeViewportResize: true, observeContentResize: true, ...scrollOptionsGetter(), velocityActive: true, clampToScrollRange: true, observeViewportEntry: false, transitionActive: false }`. The options from `scrollOptionsGetter()` are spread before the forced ones, because the trigger breaks if they are overridden: direction comes from velocity, the clamp keeps elastic overscroll from flipping the velocity sign, and lerp smoothing would only delay crossing the threshold.
    - Scene: `{ start: offset, duration: 0.01, effect }`, where `offset` is passed as is (a number or a `LengthPercentage` object) and is **not** shifted by `+0.1px`. Since the controller rounds `p` to 0.1px and `calcProgress` returns `0` exactly at `start`, treating `progress > 0` as active means "active when `scrollOffset > offset`". That also matches the CSS tiers' `calc(offset + 0.1px)` range start for offsets on a 0.1px grid. When `offset` uses `%` or viewport/font units, fizban recomputes it on resize and re-applies the position with velocity `0`.
    - The effect updates a latched `lastDirection` only when `velocity !== 0` (`> 0` means `'end'`, `< 0` means `'start'`). It computes `active = progress > 0 && (!direction || lastDirection === direction)` and dispatches edge-triggered `'scrollstateenter'` / `'scrollstateleave'` `Event`s into `createTransitionHandler` / `createTimeEffectHandler`.
    - On `start()` the first tick has velocity `0`. Form 1 is therefore active right away when the page loads past the threshold, and Form 2 stays inactive until the user scrolls. This matches native `scroll-state(scrolled: none)` on load.
- **Wire runtime integration:**
  - `[packages/interact/src/handlers/index.ts](packages/interact/src/handlers/index.ts)`: register `scrollState: scrollStateHandler`.
  - `[packages/interact/src/core/Interact.ts](packages/interact/src/core/Interact.ts)`: pass `configIndex` onto `instance.dataCache` and forward `Interact.setup({ scrollOptionsGetter })` to `TRIGGER_TO_HANDLER_MODULE_MAP.scrollState.registerOptionsGetter`.
  - `[packages/interact/src/core/add.ts](packages/interact/src/core/add.ts)`: in `addInteraction` (never in `_processSequences`, since sequences need runtime `Sequence.ts` `endDelay` and `--motion-<sequenceId>-index`), return early before `createTransitionCSS` and `TRIGGER_TO_HANDLER_MODULE_MAP.scrollState.add` when `trigger === 'scrollState'` and `canUseNativeScrollStateCSS(...)` returns `true`.

---

## Phase 5: Static Validation in `@wix/interact-validate`

- **Schema (`[packages/interact-validate/src/schema/interactions.ts](packages/interact-validate/src/schema/interactions.ts)` & `[packages/interact-validate/src/types.ts](packages/interact-validate/src/types.ts)`):**
  - Add `'scrollState'` to `TriggerType`.
  - Define `ScrollStateParams`: `z.object({ offset: z.union([z.number().min(0), LengthPercentage.refine(v => v.value >= 0)]).optional(), direction: z.enum(['end', 'start']).optional(), axis: z.enum(['y', 'x']).optional(), scroller: z.enum(['root', 'self', 'nearest']).optional() }).strict()`.
  - Add `ScrollStateInteraction` (accepting `TimeEffect | TimeEffectRef | StateEffect | StateEffectRef`, `sequences`, and `hasEffectsOrSequences` refinement) to `TriggerParams` and the `Interaction` discriminated union.
- **Semantic nudges & drift guard:**
  - `[packages/interact-validate/src/semantic/recommendedPatterns.ts](packages/interact-validate/src/semantic/recommendedPatterns.ts)`: include `scrollState` `TimeEffect`s whose effective `triggerType` (`effect.triggerType ?? 'alternate'`) is in `RETRIGGER_TYPES` when checking `RECOMMENDED_FILL_BOTH`.
  - Verify compile-time parity in `[packages/interact-validate/test/type-parity.spec.ts](packages/interact-validate/test/type-parity.spec.ts)` and add schema/semantic unit tests in `packages/interact-validate/test/`.

---

## Phase 6: Tests, Documentation & Agent Rules/Skills

- **Unit & integration tests (`packages/interact/test/`):**
  - Extend `[packages/interact/test/cssUtils.spec.ts](packages/interact/test/cssUtils.spec.ts)` and `[packages/interact/test/css.spec.ts](packages/interact/test/css.spec.ts)` (Form 1 & Form 2 `StateEffect` / `TimeEffect`, threshold & `timeline-trigger` deduplication, `offset: 0` Form 2 fast path, `configIndex` multi-config coexistence, `reducedMotionPolicy`, `Sequence` & `customEffect` deferral, `type: 'container'` conditions, and `animationTriggerListsRule` ordering after `listsRule`).
  - Add `resolveScrollSource` to the existing `vi.mock('fizban', ...)` factories (for example in `conditions.spec.ts`), which currently export only `Scroll`. Vitest throws when code reaches an export that the mock does not define.
  - Add `[packages/interact/test/scrollState.spec.ts](packages/interact/test/scrollState.spec.ts)` covering Tier 1 double-play skip guard, Tier 2 phase-event sentinel enter/leave/cancel & ref-counted cleanup, Tier 3 `fizban` `Scroll` integration (direction latching, `offset` units, `scrollOptionsGetter`, `Sequence` reverse stagger), and custom element / React / vanilla controller cleanup.
- **Documentation, rules & skills:**
  - Add `[packages/interact/rules/scrollstate.md](packages/interact/rules/scrollstate.md)` and update `[packages/interact/rules/full-lean.md](packages/interact/rules/full-lean.md)`, `[packages/interact/rules/integration.md](packages/interact/rules/integration.md)`, and `[packages/interact/rules/validate.md](packages/interact/rules/validate.md)`.
  - Update `[packages/interact/README.md](packages/interact/README.md)`, `[packages/interact/docs/api/types.md](packages/interact/docs/api/types.md)`, `[packages/interact/docs/api/interact-class.md](packages/interact/docs/api/interact-class.md)`, `[packages/interact/docs/api/functions.md](packages/interact/docs/api/functions.md)`, `[packages/interact/docs/guides/understanding-triggers.md](packages/interact/docs/guides/understanding-triggers.md)`, `[packages/interact/docs/guides/conditions-and-media-queries.md](packages/interact/docs/guides/conditions-and-media-queries.md)`, and `[packages/interact-validate/README.md](packages/interact-validate/README.md)`.
  - Update `[skills/interactor/SKILL.md](skills/interactor/SKILL.md)`, `[skills/interactor/references/triggers.md](skills/interactor/references/triggers.md)`, `[skills/interactor/references/config-schema.md](skills/interactor/references/config-schema.md)`, and `[skills/interactor/references/validate.md](skills/interactor/references/validate.md)`.
