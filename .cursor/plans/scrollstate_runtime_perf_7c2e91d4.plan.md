---
name: ScrollState Runtime Perf and Simplification
overview: Remove read-after-write layout and style work from the scrollState runtime handler (packages/interact/src/handlers/scrollState.ts) and its caller in add.ts, simplify the handler, and move the workarounds it carries for fizban 0.8.0 into fizban itself.
todos:
  - id: batch-sentinel-render
    content: 'A1 - Batch renderSentinels() into one microtask per task instead of a full replaceSync per attach/detach (scrollState.ts:426, :448)'
    status: completed
  - id: skip-foreign-animation-read
    content: 'A2 - Skip hasForeignAnimations() when the host already carries a sentinel; its !important rule masks foreign names, so the read can only return false (scrollState.ts:335, :349)'
    status: completed
  - id: reorder-native-css-checks
    content: 'A4 - In canUseNativeScrollStateCSS, run cached checks (direction/scrolled, supports, features) before the gate getComputedStyle and the ancestor walk (scrollState.ts:228)'
    status: completed
  - id: simplify-handler
    content: 'S1-S4 - Drop velocityMax passthrough, drop default/no-op Scroll options, O(n) grouping in renderSentinels, optional one-listener-set-per-host for sentinels'
    status: completed
  - id: defer-first-start-scroll
    content: 'A3 - Start every fizban group through scheduleScroll (no synchronous first start), flushing all groups in one microtask with a measure phase before a tick phase. Behaviour change: needs sign-off'
    status: completed
  - id: resolve-scroller-before-render-style
    content: 'A5 - In add.ts, resolve the scroller before renderStyle (add.ts:1420) so the nearest/container-name ancestor walk does not follow an insertRule'
    status: completed
  - id: shared-scroll-frame
    content: 'A6 - One rAF for all fizban groups: the runtime owns the scroll listener and frame, measuring every scrolled group before ticking any'
    status: completed
  - id: probe-without-document-invalidation
    content: 'A7 - Run the container-query feature probe early, or inside a shadow root, so it does not invalidate document styles mid-add()'
    status: pending
  - id: fizban-fixes
    content: 'F1-F6 - fizban changes (cancel queued frame on destroy, start() honours measure/resetProgress, live scene add/remove, public refresh() + full content observation, live-range clamp + RTL logical position, export getScrollMetrics/root check), then a release and the matching cleanup in scrollState.ts'
    status: completed
isProject: false
---

# ScrollState Runtime Perf and Simplification

## Context

Review of `packages/interact/src/handlers/scrollState.ts` on branch `scrollstate-trigger-phase-4-second-try` (after `1b89dc9`), against fizban 0.8.0 (`node_modules/fizban/src`, same as `~/dev/fizban` HEAD `8013f0e`).

**Key fact:** the effect handlers write synchronously. `setActive` → `createTransitionHandler` → `targetController.toggleEffect` writes `dataset` (`InteractionController.ts:144`), and `createTimeEffectHandler` calls `animation.play()` / `reverse()` and deletes `dataset.interactEnter`. Nothing on this path goes through `fastdom`. So every enter or leave is a DOM write in the current task or frame.

**Bottom line:** during scrolling the handler doesn't thrash. The cost is at setup: when `add()` runs for many effects in one task (page load, React mount, a controller update), each effect does one or two style reads after the previous effect's writes, and the fizban tier also forces a layout read per group.

The typical per-effect cycle inside one `add()` task today:

1. Read: `_isScrollStateInCSS` → gate `getComputedStyle(target)` and `getNamedAncestor` walk (`add.ts:1391`).
2. Write: `targetController.renderStyle` → `insertRule` (`add.ts:1420`).
3. Read: `resolveScroller` (`'nearest'` / container name walk), then `hasForeignAnimations` → `getComputedStyle(host)` — forced style recalc.
4. Write: `attachSentinel` → `setAttribute` + full `replaceSync`; or `startScroll` → layout reads, then `tick` → `setActive` → handler writes.
5. Next effect, step 1 — forced recalc again.

## Phase 1 — Safe changes in `scrollState.ts` (no behaviour change)

### A1. Batch `renderSentinels()`

- Today: every `attachSentinel` and every detach calls `renderSentinels()`, which rebuilds and `replaceSync`s the whole adopted sheet (`scrollState.ts:426`, `:448`). N watchers in a task → N document-wide style invalidations, each followed by a read from the next effect.
- Change: a `sentinelsDirty` flag plus one `queueMicrotask(renderSentinels)` per task.
- Safe because sentinel state only arrives through `animationstart` / `animationend` / `animationcancel` events, which are already async.
- Tests: the sentinel tests (`test/scrollState.spec.ts:549`, `:597`, `:620`, `:655`) may need a `flush()` before reading the sheet.

### A2. Skip `hasForeignAnimations()` on a host that already has a sentinel

- The sentinel rule sets `animation-name … !important` on the host, so once a host has one, its computed `animation-name` shows only sentinel names. The check can only return false, and it runs right after a `replaceSync`, forcing a recalc (`scrollState.ts:335`, `:349`).
- Change: in `attachWatcher`, treat "host already in `sentinels`" as "no foreign animations" and skip the read.
- With A1 in place the sheet isn't yet applied for watchers added in the same task, so the read would still be correct for the first watcher, and skipped for the rest.

### A4. Reorder `canUseNativeScrollStateCSS`

- Today the gate `getComputedStyle(target).getPropertyValue(`${gate}-css`)` (`scrollState.ts:228`) runs before the cached checks.
- Order to use:
  1. `params.direction && !getContainerQueryFeatures().scrolled` → false
  2. `usesScrollStateThreshold` + `supports(...)` / `getContainerQueryFeatures().style` → false
  3. gate read
  4. `getQueryContainer` (ancestor walk)
- Keep the exact same truth table; the existing `canUseNativeScrollStateCSS` tests (`test/scrollState.spec.ts:865–1019`) cover it.

### Simplifications

- **S1. Drop the `velocityMax` passthrough** (`scrollState.ts:573`, `:580`). Only the velocity's sign is used. A large `velocityMax` only makes small moves round to `0` in the controller's `toFixed(4)`, losing the direction latch. Update `test/scrollState.spec.ts:174–188`.
- **S2. Remove no-op `Scroll` options**: `transitionActive: false` and `clampToScrollRange: false` are fizban defaults. `observeViewportEntry: false` stays: it only affects scenes with a `viewSource`, which these never have, but fizban creates an `IntersectionObserver` whenever it's on (`controller.js:278`).
- **S3. `renderSentinels` grouping**: replace `[...(bySelector.get(...) || []), sentinel]` (O(n²)) with get-or-create + `push`.
- **S4. (optional) One listener set per host**: today each sentinel watcher adds three listeners on its host. On `:root`, every bubbling animation event on the page hits all of them. Keep one set per host, dispatching through a `name → watcher` map.

### Verify

- `nvm use && yarn workspace @wix/interact test`
- `yarn lint`, `yarn format:check`

## Phase 2 — Behaviour and caller changes (need sign-off)

### A3. No synchronous first `startScroll`

- Today the first watcher of a scroller/axis group runs `startScroll` synchronously inside `add()` (`scrollState.ts:479–483`): `direction` and `scrollWidth`/`clientWidth` reads, fizban `getController` (`clientHeight`, `scrollHeight`, two `getComputedStyle(fontSize)`), `getPosition`, then `tick` → `setActive` → handler writes. The next effect's read then forces layout. Later watchers in the same task recreate the controller in a microtask, measuring it twice in one task.
- Change: always go through `scheduleScroll`; drop the `destroyScroll || scheduled` branch.
- Further: one global flush per microtask for all scheduled groups — create and measure every group first, then tick every group — so groups don't thrash each other. Needs either calling `setupEffect` / `setupEvent` / `resetProgress` / `tick` separately (coupled to fizban internals) or a fizban `start()` option (see F3).
- The "state known once subscribed" rationale doesn't hold for the sentinel tier, which is already async. Activation still happens before paint.
- Tests: only the synchronous assertion at `test/scrollState.spec.ts:320` depends on it.

### A5. Resolve the scroller before `renderStyle` in `add.ts`

- `targetController.renderStyle(createTransitionCSS(args))` (`add.ts:1420`) runs before the handler's `resolveScroller` (`add.ts:1446` → `scrollState.ts:615`). For `'nearest'` and container-name scrollers, that walk calls `getComputedStyle` per ancestor right after an `insertRule`.
- Options: resolve the scroller in `addInteraction` before `renderStyle` and pass it through `InteractOptions`; or have the handler return early before the controller writes.

### A6. One rAF per fizban group (low, optional)

- Each group's `Scroll` has its own `frameThrottle` rAF. In a frame where group A crosses its offset and writes, group B's position read forces layout. Rare (writes only on crossings).
- Fix comes naturally with F3 (fewer controllers) or a shared ticker in fizban.
- Done in interact instead: the runtime no longer calls `start()`. It calls `setupEffect()`, seeds `progress` from the logical position, and owns the scroll listener and one shared rAF that measures every scrolled group before ticking any. As a side effect, the `scroll.tick = () => {}` hack and the `resetProgress` override are gone, so F1 and F2 are no longer needed by interact.

### A7. Container-query feature probe (low)

- `getContainerQueryFeatures()` (`scrollState.ts:109`) inserts a `<style>` and a probe, reads, then removes both. Once and cached, but lazily in the middle of `add()`, and inserting a `<style>` invalidates document-wide styles.
- Options: run it once early (e.g. on `Interact.create`, before any `add()`), or put the `<style>` and probe inside a shadow root so only that subtree is invalidated (verify container style queries resolve inside the shadow tree in Chrome and Safari).

### Not a problem

- `getMaxScroll()` per frame inside `getPosition` (`scrollState.ts:559`) reads the same layout the `scrollY` / `scrollTop` read just flushed, so it isn't thrashing. It's only needed when a watcher has a `direction` (overscroll clamp) or the group `hasRangeOffset`; otherwise `Math.max(0, raw)` is enough. Becomes moot after F5.

## Phase 3 — Move workarounds into fizban (`~/dev/fizban`)

Done in fizban 0.9.0 (wix-incubator/fizban#28), with the cleanup here. Each group keeps one `Scroll`, whose scenes follow its watchers through `addScenes` / `removeScenes`; the runtime still owns the scroll listener and shared frame (A6), calling `measure()` then `tick()`. New groups are created and measured before running groups get scenes, since added scenes run at once. The clamp stays on fizban's cached range, refreshed by its content observers (debounced), not read per frame.

Each fizban change, then a release and a bump in `packages/interact/package.json`, then the cleanup here:

- **F1. Cancel the queued frame on `destroy()` / `removeEvent()`** (give `frameThrottle` a `cancel`, or guard `tick()` when `effect` is null). Removes the `scroll.tick = () => {}` hack (`scrollState.ts:601`).
- **F2. `start()` honours `config.measure` / `config.resetProgress`.** The constructor sets `config.resetProgress`, but `start()` calls `this.resetProgress()`, which reads the raw position. Removes the `resetProgress` override (`scrollState.ts:593`).
- **F3. Add and remove scenes on a live controller** (`addScene` / `removeScene` or `setScenes`), resolving only the new scenes' offsets. Removes `ScrollGroup.scheduled`, recreate-on-change, the per-controller scene copies and the full re-measure; most of `scheduleScroll` / `startScroll` goes.
- **F4. Public `refresh()`** (the existing `refreshDynamicRanges`) and observe all of an element scroller's content, not only `firstElementChild` (e.g. all children plus a `childList` `MutationObserver`). Removes the `hasRangeOffset` / `maxScroll` check and the restart from inside `measure`.
- **F5. `clampToScrollRange` against the live range** (follows from F4), plus a logical position for RTL horizontal scrollers (`scrollLeft` runs 0 → negative). Removes the custom `getPosition` clamp, `getMaxScroll`, `metrics` and `sign`; interact passes `clampToScrollRange: true` and no `measure`.
- **F6. Export `getScrollMetrics` and the document-root check.** Removes the duplicated logic in `normalizeScroller` and `metrics`.

After F1–F6, `startScroll` is roughly: build the scenes, `new Scroll({ root, horizontal, scenes, velocityActive: true, clampToScrollRange: true, observeViewportResize, observeContentResize })`, `start()` — about 60 fewer lines in `scrollState.ts`.

## Order

1. Phase 1 (A1, A2, A4, S1–S4) in one commit on this branch.
2. Phase 2 items each after sign-off; A3 and A5 are the ones with measurable setup wins.
3. Phase 3 as a fizban PR and release, then one interact cleanup commit.
4. Real-browser check (Chrome with scroll timelines, Safari, Firefox fallback): record a Performance trace of a page with many scrollState effects before and after, and confirm the "Forced reflow" / "Recalculate style" warnings under `add()` are gone.
