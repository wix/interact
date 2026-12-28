# Smoothed progress and velocity effects for `viewProgress`: design

> **Status: proposed.** Nothing here is implemented. Phase 0 (§8) is a prototype that must confirm the browser behavior §4 depends on before any of the API ships.

## Context

`viewProgress` effects follow the scroll position exactly. Interact hands each effect to motion, and motion either binds a WAAPI `Animation` to a `ViewTimeline` (`packages/motion/src/api/webAnimations.ts`) or, without `ViewTimeline`, builds a scene that fizban drives from scroll events (`getScrubScene` in `packages/motion/src/motion.ts`, `handlers/viewProgress.ts`). `generate()` emits the same effects as CSS with `animation-timeline: --<triggerId>` (`getCSSAnimation` in `packages/motion/src/api/cssAnimations.ts`).

Two kinds of effect can't be expressed today:

1. **Smoothed progress**: the effect trails the scroll position and eases into it, like a lerp-ed parallax. `ScrubEffect` already has `transitionDuration` and `transitionEasing`, but only `pointerMove` reads them (`handlers/pointerMove.ts`, and the mouse presets through `getMouseTransitionEasing`).
2. **Velocity effects**: the effect follows how fast, and in which direction, the page scrolls, not where it is: skew while scrolling, blur at speed, stretch in the scroll direction. fizban can compute velocity (`velocityActive`, `velocityMax`), but motion's view-progress scene ignores the `velocity` argument fizban passes to `effect()`.

[CSS Scroll Detection](https://www.bram.us/2023/10/23/css-scroll-detection/) shows that both can be done in CSS alone:

- **Position as a number.** `@property` registers `--scroll-position` and `--scroll-position-delayed` as `<number>` with `inherits: true`. A scroll-driven animation moves both from 0 to 1.
- **Lag.** A `transition` on `--scroll-position-delayed` makes the second value trail the first. The transition sits on `body`, not on the scroller `html`. A value that an animation changes never starts a transition on the same element, but a value a descendant inherits from it does.
- **Velocity.** Velocity is `calc(var(--scroll-position) - var(--scroll-position-delayed))`. Speed and direction follow from `max()`, `min()` and `clamp()`, and style queries can branch on them when the properties are registered.
- **Caveats the article lists.** Custom-property animations run and repaint on the main thread ([crbug 1411864](https://crbug.com/1411864)). Velocity lags on reversals and abrupt stops. Scrollbar drags update faster than touchpads. The article's demos needed Chromium.

This document applies that mechanism to `viewProgress` in motion and interact, and makes fizban the fallback with the same behavior.

## Goals

1. **Smoothed progress.** A `viewProgress` effect with `transitionDuration` trails its scroll-driven progress and eases into it with `transitionEasing`.
2. **Velocity effects.** A `viewProgress` effect with `velocity` is driven by the scroll speed (or signed velocity) of the source's scroller, normalized to a configured maximum, and settles back to rest when scrolling stops.
3. **Native first.** Where the browser has scroll-driven animations and registered custom properties, both features run in CSS with no per-frame JavaScript, through `generate()` as well as the runtime.
4. **One behavior everywhere.** The fizban fallback reproduces the CSS mechanism's math on the same quantities (the clamped range progress, and the scroller's position), so an effect looks the same in every tier. The runtime and `generate()` emit the same CSS, as the [reduced-motion design](./reduced-motion-design.md) already requires.
5. **Strictly opt-in.** An effect without the new fields produces exactly the output it does today: no new `@property` rules, no driver animations, no listeners.
6. **Every effect kind works at runtime.** At runtime, Tier 1 serializes the keyframes motion already computes for WAAPI into `@keyframes`, so every `keyframeEffect` and `namedEffect` works. `customEffect` works through the fizban tier (§6.4). `generate()` keeps today's coverage: `keyframeEffect`, and presets that have a `style()` method.

## Non-goals

- **Literal `transitionDelay`.** The trailing value is a transition that's retargeted on every scrolled frame, and each retarget restarts a transition's delay. A delay would hold the effect still for the whole scroll and only release it after the scroll stops. "Delayed" in this design means trailing, as in the article's `--scroll-position-delayed`.
- **Scroll direction as a trigger.** Toggling a state on scroll direction (hide the header on scroll down) is `scrollState`'s `direction` param. This design drives continuous effects; it adds no new trigger.
- **Public CSS variables.** Exposing `--interact-scroll-velocity` for authors' own CSS is a possible follow-up. The property names here are internal and may change.
- **Velocity on `pointerMove`.** Pointer velocity already reaches mouse presets through kuliso.
- **New presets.** Velocity-specific presets in `@wix/motion-presets` (skew, blur, stretch) are follow-ups (§8, Phase 4).

## Decisions

- **Reuse `transitionDuration` and `transitionEasing`** for smoothing. They're on `ScrubEffect`, in the validate schema and in the reduced-motion `BODY_FIELDS`; `viewProgress` just starts reading them. `transitionEasing` keeps its `ScrubTransitionEasing` enum: both CSS (`MOUSE_TRANSITION_EASING_MAP`) and JS (`getJsEasing`) have a mapping for each value, which the fizban tier needs.
- **Add one effect field, `velocity`.** Velocity is per effect, not per trigger, so one interaction can mix position and velocity effects on the same source.
- **Velocity is measured on the scroller, in px/s.** Velocity belongs to the scroller, not the source, and px/s doesn't depend on the size of an element or a range. fizban measures px too, so the tiers can agree.
- **Keyframe effects are scrubbed by `animation-delay`.** A paused animation whose `animation-delay` is `calc(var(--p) * -1s)` shows the frame at progress `p` (§4.3). This is the only way to drive arbitrary keyframes from a number in CSS.
- **The driver goes on the target's parent.** The lag needs the progress to be inherited (§4.2), and the closest ancestor restyles the smallest subtree each frame. At runtime the driver is a WAAPI animation, so it never clashes with the parent's own CSS animations.
- **The fallback models CSS transitions, not fizban's lerp.** fizban's friction lerp depends on the frame rate, has no easing, and smooths the raw scroll position, not an effect's range progress. Motion's scene smooths its own progress like a retargeted CSS transition instead (§6.2). fizban needs changes for velocity (§6.3).
- **Tier 1 has to earn its place.** If Phase 0 shows Tier 1 is not measurably cheaper than fizban, or not reliable in an engine, that engine gets the fizban tier. Both tiers repaint on the main thread every frame, so the gain is no scroll listeners or layout reads, and working before hydration.

---

## 1. Config

### 1.1 Types

`@wix/interact` (`types/effects.ts`):

```ts
export type ScrubVelocity = {
  /**
   * 'absolute': speed. The effect's progress is 0 at rest and 1 at `max`, in either direction.
   * 'signed': velocity. Progress is 0 at `max` toward the start, 0.5 at rest, 1 at `max` toward the end.
   * Default 'absolute'.
   */
  mode?: 'absolute' | 'signed';
  /** Speed in px/s at which the effect reaches its end. Faster scrolling is clamped. Default 2000. */
  max?: number;
  /** ms the velocity is averaged over. It is also how long the effect takes to settle once scrolling stops. Default 150. */
  window?: number;
  /** The scroller's axis. Default 'y'. */
  axis?: 'x' | 'y';
};

export type ScrubEffect = {
  // ...existing fields
  transitionDuration?: number; // now also read by viewProgress
  transitionEasing?: ScrubTransitionEasing; // now also read by viewProgress
  velocity?: ScrubVelocity | true; // new; `true` takes every default
} & EffectEffectProperty;
```

`@wix/motion` (`types.ts`): `ScrubAnimationDataBase` already has `transitionDuration` and `transitionEasing`. It gets `velocity?: ScrubVelocity | true` with the same type, which interact re-exports instead of declaring it again.

### 1.2 Semantics

| Fields                           | The effect's progress is                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| neither                          | the source's view-timeline progress within `rangeStart` to `rangeEnd`, as today               |
| `transitionDuration`             | that progress, trailing through a transition of `transitionDuration` ms on `transitionEasing` |
| `velocity`                       | the scroller's velocity on `axis`, mapped by `mode` and clamped at `max`                      |
| `velocity`, `transitionDuration` | rejected by validate (§7.2); the velocity is already smoothed by `window`                     |

**Ranges on a velocity effect.** `rangeStart` and `rangeEnd` gate a velocity effect instead of mapping it. While the source is outside the range, the effect is at rest. With the defaults, that means the effect only responds while the source is visible. A gallery card skews only while it's on screen.

**Overshoot.** `hardBackOut`, `elastic` and `bounce` overshoot past 1 and below 0. A scrubbed animation clamps its progress, so the overshoot is cut off at both ends of the range. It still shows mid-range, where it overshoots the scroll position. Validate warns about these easings on `viewProgress` (§7.2).

**Easing and direction.** The effect's own `easing`, `iterations`, `alternate`, `reversed` and `fill` apply to the effect's progress, as they do today. With `mode: 'signed'`, positive means scrolling toward the end of the axis: down, or right in left-to-right writing.

### 1.3 Examples

A parallax image that trails the scroll:

```json
{
  "interactions": [
    {
      "key": "hero",
      "trigger": "viewProgress",
      "effects": [
        {
          "key": "hero-image",
          "keyframeEffect": {
            "name": "hero-parallax",
            "keyframes": [{ "transform": "translateY(-80px)" }, { "transform": "translateY(80px)" }]
          },
          "rangeStart": { "name": "cover", "offset": { "value": 0, "unit": "percentage" } },
          "rangeEnd": { "name": "cover", "offset": { "value": 100, "unit": "percentage" } },
          "fill": "both",
          "transitionDuration": 600,
          "transitionEasing": "easeOut"
        }
      ]
    }
  ]
}
```

Cards that skew with the scroll direction while visible, and blur with speed:

```json
{
  "interactions": [
    {
      "key": "gallery",
      "trigger": "viewProgress",
      "effects": [
        {
          "key": "gallery",
          "selector": ".card",
          "keyframeEffect": {
            "name": "card-skew",
            "keyframes": [
              { "transform": "skewY(-6deg)" },
              { "transform": "skewY(0deg)" },
              { "transform": "skewY(6deg)" }
            ]
          },
          "velocity": { "mode": "signed", "max": 3000 }
        },
        {
          "key": "gallery",
          "selector": ".card img",
          "keyframeEffect": {
            "name": "card-blur",
            "keyframes": [{ "filter": "blur(0px)" }, { "filter": "blur(4px)" }]
          },
          "velocity": true
        }
      ]
    }
  ]
}
```

The signed skew puts rest in the middle keyframe. The absolute blur puts rest in the first one.

---

## 2. Tiers

Each effect picks its tier when it's added, by feature detection, like `scrollState` does.

| Tier          | When                                                                                                                                                        | Mechanism                                                                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1: CSS**    | `ViewTimeline` and `ScrollTimeline` exist, registered properties work (`CSS.registerProperty` or `CSSPropertyRule`), and the effect is not a `customEffect` | A driver animation on an ancestor writes registered `<number>` properties. The target transitions them and scrubs its effect with `animation-delay` (§4). |
| **2: fizban** | anything else                                                                                                                                               | A fizban `Scroll` per effect, with the CSS-transition model (§6) computing the smoothed progress and the velocity.                                        |
| **SSR**       | `generate()`                                                                                                                                                | Tier 1 rules inside `@supports` (§5). Without support, the effect renders as today until the runtime takes over.                                          |

If Phase 0 finds an engine that has the features but gets the behavior wrong (the transition never fires on the inherited value, say), the probe gets a runtime check, the way `scrollState` probes container queries (`CONTAINER_QUERY_PROBES`). If not, a `@supports` condition is enough.

An effect with neither field skips the tier choice and runs the current code unchanged.

---

## 3. Responsibilities

**Motion** owns the mechanism, and knows nothing about interact:

- `getWebAnimation`, for `view-progress` with the new fields: Tier 1 driver animations (§4.1) and the CSS the target needs (§4.2, §4.3), returned in an `AnimationGroup` of `CSSAnimation`s, like the CSS-mode path in `getElementCSSAnimation`.
- `getCSSAnimation`: the same rules as descriptors for `generate()`, which hold the driver keyframes, `@property` registrations, the `transition` entry and the `animation-delay` expression, next to the `animationTimeline` and `animationRange` it returns today.
- `getScrubScene`: the fizban scene reads progress and velocity through the transition model (§6).
- The CSS easing map for `ScrubTransitionEasing` moves from `@wix/motion-presets` (`MOUSE_TRANSITION_EASING_MAP`) into motion, and presets import it.

**Interact** owns the orchestration:

- `handlers/viewProgress.ts` picks the tier, renders the target rules through `InteractionController.renderStyle` (as state transitions do through `createTransitionCSS`), and starts drivers or a fizban `Scroll`.
- `core/css.ts` and `core/cssUtils.ts` put the motion descriptors into `generate()`'s output, through the per-config list properties and slots that keep effects and configs from colliding.

---

## 4. Tier 1: the CSS mechanism

### 4.1 Drivers

A driver is an animation that writes one or more registered numbers on its host and is timed by a scroll timeline. The host is an ancestor of the target, so the target inherits the values.

Drivers belong to each animation-data item, not to each effect. A preset can return several `AnimationData` items, each with its own `part` (so its own target) and its own range from `getRanges`, including `startOffsetAdd` and `endOffsetAdd`. Each item gets its own driver on its own target's parent, created after motion's `measure()` callbacks have run, as the WAAPI path does today.

| Feature   | Timeline                                                      | Keyframes                                                                                           |
| --------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Smoothing | the source's view timeline, with the item's range             | `--p` from 0 to 1, `fill: both`                                                                     |
| Velocity  | the source's nearest scroller on `axis`, over its whole range | `--pos` and `--pos-d`, both from 0 to 1                                                             |
| Velocity  | the source's view timeline, with the item's range             | `--on`: 1 inside the range, `fill: none`, so it falls back to its initial value 0 outside the range |

The nearest scroller resolves like `scrollState`'s `'nearest'` (`resolveScrollSource` from fizban), so all tiers agree on it.

**Driver host.** The host can't be the target itself, since the transition wouldn't fire there. This matters in the common case: an effect without a `key` targets the interaction's own element, so the source and the target are the same element.

- **At runtime**, the host is always `target.parentElement`. A WAAPI driver needs no ownership of the parent's `animation` list, and the parent is the tightest ancestor.
- **In `generate()`**, the host is the nearest strict ancestor that interact owns: the `[data-interact-key]` wrapper when `useFirstChild` is set (the target is the wrapper's first child), or the source when it strictly contains the target (`selector` targets). Otherwise `generate()` falls back to today's output (§5).

A `ViewTimeline` object has an explicit subject, so a runtime driver doesn't need `timeline-scope`. The properties are named per item, so a parent shared by several targets is fine.

**At runtime, drivers are WAAPI animations.** `new Animation(new KeyframeEffect(host, keyframes, { duration: 'auto', fill }), timeline)` stacks with the host's CSS animations instead of replacing them. Ranges go through the existing `setViewProgressRanges`, with its CSS-host fallback for browsers that can't set ranges from script.

**Scroll length.** The velocity driver moves in progress units, which are independent of the scroll length, so its keyframes don't depend on layout. The runtime puts the scroller's scroll length in px on the driver host as `--smax`, and updates it from a `ResizeObserver` on the scroller and its content (the same signals fizban uses for `observeSourcesResize` and `observeContentResize`).

### 4.2 Lag

On the target, for the parallax example in §1.3 (shown on its own; in practice each value is appended to the target's existing entries):

```css
[data-interact-key='hero-image']:not([data-interact-vp-snap]) {
  transition: --intrct-p-c0-s0 600ms ease-out;
}
```

A velocity target transitions its trailing copy instead: `transition: --intrct-pos-d-c0-s0 150ms linear`.

The transition properties go through interact's `transition` list property, so they compose with the target's existing transitions.

`--pos-d` uses `linear` because §4.4 depends on that.

**Snapping.** When a driver starts after the target was first styled, its values jump from the initial value 0 to the current position, so the transitions would play a slide-in (smoothing) or a velocity spike (velocity). The transition entries are on by default, and the runtime sets a snap attribute on the target for the frame it starts a driver, which removes them for that frame. It does the same whenever `--smax` changes, so a resize doesn't look like a scroll. fizban's `resetProgress` exists for the same reason.

The default is on so that `generate()`'s CSS smooths before hydration. Transitions don't run on an element's first style resolution, so a driver that's present from first paint shouldn't need a snap. Phase 0 confirms that.

### 4.3 Scrubbing the effect

The target's effect becomes a CSS animation that's paused and placed by its delay:

```css
[data-interact-key='hero-image'] {
  animation: hero-parallax 1s linear both paused;
  animation-delay: calc(var(--intrct-p-c0-s0) * -1s);
}
```

With `iterations: n`, the delay is `calc(var(--progress) * -1s * n)`.

The effect's `easing` becomes its `animation-timing-function`. `iterations`, `alternate` and `reversed` keep their meaning, because the delay positions the whole active duration.

`--progress` is:

- with smoothing, `var(--p)` (`--intrct-p-c0-s0` above);
- with velocity, the mapping in §4.4.

Changing `animation-delay` from one frame to the next restyles the target each time. An inherited property animated on the host also restyles the host's whole subtree each frame, which is why the host is the target's parent. That's the main-thread cost the article notes, and the reason for the decision about Tier 1 earning its place.

At runtime, the `@keyframes` come from the keyframes motion computes for WAAPI (after `measure()`), rendered through `renderStyle`.

### 4.4 Velocity math

While scrolling at a steady `s` px/ms, a linear transition of `W` ms that's retargeted every frame trails its target by `s × W`, independent of the frame rate. Each frame of length `dt`, the value moves `dt / W` of the way to a target that moved `s × dt`, so the steady state is a lag of `L = s × W`. Velocity normalized to `[-1, 1]` is then:

```
v = clamp(-1, (pos − pos-d) × smax / (W × max / 1000), 1) × on
```

`W × max / 1000` is a constant from the config. Only `smax` comes from layout.

The progress the effect gets:

- `absolute`: `max(v, −1 × v)`
- `signed`: `(v + 1) / 2`

This avoids `sign()` and `abs()` and the `v / speed` division in the article's polyfill, which is NaN at rest. Direction, where something needs it, is `clamp(-1, v × 100000, 1)`.

When scrolling stops, `pos-d` reaches `pos` within `W` ms, so the effect settles to rest in `window` ms, with no timer.

Reversals and sudden stops lag by up to `W`; `window` trades smoothness against responsiveness. A programmatic jump, such as `scrollTo()` or an anchor link, reads as a spike that `clamp()` caps at `max`.

### 4.5 Property registration

`buildAtPropertyRules` registers its list properties with `syntax: "*"` and `inherits: false`. Those don't interpolate, so a transition on them would snap. The new properties get their own rule:

```css
@property --intrct-p-c0-s3 {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}
```

They're named by `configIndex` (`getConfigListPropName`) by effect slot (`getSlotKey`) and by animation-data item, so two configs on one page, two effects on one target, or two parts of one preset never share one. The names in this document are illustrative.

---

## 5. `generate()`

The output follows the existing structure, with these additions for an effect with the new fields:

1. The `@property` rules from §4.5.
2. Target rules from §4.2 and §4.3, inside `@supports (animation-timeline: view())` (the existing `SCROLL_TIMELINE_SUPPORTS`), with the same snap attribute as at runtime.
3. **A smoothing driver as CSS, only when an interact-owned strict ancestor exists** (§4.1): the `useFirstChild` wrapper, or a source that strictly contains the target. Its `animation` list composes through interact's list properties. The wrapper isn't inside the source's subtree, so the timeline name goes through the existing page-level `timeline-scope` (`scopedTimelines`). A source that contains the target already sees its own timeline.
4. **No velocity driver.** The page's first frame is at rest, and the target's `--pos` and `--pos-d` are both 0, so velocity is 0. The runtime starts the driver on hydration.

When `generate()` can't emit the driver, it emits the effect unsmoothed, exactly as today. At hydration the runtime replaces it with the smoothed version, and snaps (§4.2) so the transition starts at the current position and the switch doesn't show. When `generate()` did emit the driver, the runtime finds the generated animations, as `getElementCSSAnimation` does today, and doesn't add a second driver.

`generate()` and the runtime build the same rules from the same motion descriptors, and `generate()`'s `configIndex` and reduced-motion options must match the instance's, as they must today.

---

## 6. Tier 2: fizban

### 6.1 Handler

`handlers/viewProgress.ts` creates one fizban `Scroll` per effect, as it does today, and adds the options the effect needs to `scrollOptionsGetter()`:

- velocity: `velocityActive: true`, `root` set to the resolved nearest scroller, `horizontal` from `axis`, `clampToScrollRange: true` so that an elastic overscroll doesn't flip the velocity (`scrollState.ts` uses it for the same reason);
- smoothing: nothing. The scene smooths its own progress (§6.2), so fizban's `transitionActive` stays off.

Velocity is a property of the scroller, so several velocity effects on one scroller could share one `Scroll`, the way `scrollState` shares one runner per scroller and axis. That's an optimization for later.

### 6.2 Scene

The view-progress scene from `getScrubScene` currently implements `effect(__, p)` and sets `currentTime` from `p`. It becomes `effect(__, p, velocity)`:

- smoothing: the scene runs `p`, its own clamped range progress, through a retargeted transition: on each new `p`, a transition from the current value to `p` over `transitionDuration` on the `transitionEasing` (`getJsEasing`), evaluated on `performance.now()`. It requests its own frames until the value settles, because fizban only ticks on scroll. This is the same quantity and the same model as Tier 1, so the two agree near range edges and with any easing;
- velocity: progress is `v` mapped by `mode` (§4.4), gated to 0 when `p` is outside the open range (0, 1).

`ScrubScrollScene.effect` in motion's `types.ts` gets the third argument.

### 6.3 Changes to fizban

fizban is a sibling repo (`wix-incubator/fizban`, 0.8.0 here). It has the pieces for velocity, but not the behavior this design needs. Smoothing needs no fizban change (§6.2); fizban's own `transitionActive` lerps with a per-frame `transitionFriction` (`Scroll.js`, `lerp()`), so it converges twice as fast at 120Hz as at 60Hz, has no easing, and smooths the scroll position rather than a scene's progress.

1. **Velocity by time.** `velocityActive` reports the progress delta per tick, divided by `velocityMax`, so it's px per frame and depends on the frame rate. Add a mode that computes it like §4.4: a linear-transition copy of the position over `window` ms, then `(pos − pos-d) / (window × max / 1000)`.
2. **Settling.** fizban ticks only on scroll events and while a lerp runs. The controller's `tick` also returns early when `p === lastP` (`controller.js`), which would drop a velocity-only change. After the scroll stops, the last velocity sticks. The fix: keep ticking until the trailing copy reaches the position, then send one last tick with velocity 0, and don't return early when the velocity changed.

Until these ship, the velocity tier can approximate with `velocityMax = max / 60`, which is right at 60Hz only, and its own frame loop to decay the last velocity to 0 over `window`. Validate does not warn about this, because the eventual behavior is the specified one.

### 6.4 `customEffect`

A `customEffect` is JavaScript, so Tier 1 can't call it. It always runs on Tier 2 and gets the smoothed progress or the mapped velocity as its `progress`. That keeps the effect's signature unchanged.

---

## 7. Reduced motion, validation and docs

### 7.1 Reduced motion

No new policy behavior. Both features are scrub effects, and the [reduced-motion design](./reduced-motion-design.md) already resolves `collapse` on a scrub effect to `cancel` (scrub has no end state). `ignore` keeps them. An effect-id replacement must also be scrub, and may have fields of its own. `transitionDuration` and `transitionEasing` are already in `BODY_FIELDS`, and `velocity` is added there.

The new CSS on other elements follows the effect. The driver rules on a host, and the target's transition and delay entries, sit inside the same reduced-motion media gate that drops the effect today, so a dropped effect leaves no driver running. The `@property` registrations stay top-level; they're inert without a driver. At runtime, a dropped effect never starts its drivers.

A policy that only drops the lag and keeps the effect scroll-linked would be a new policy value. It is an open question (§9), not part of this design.

### 7.2 `@wix/interact-validate`

- Schema: `velocity` on scrub effects (`schema/effects.ts`), with `max` and `window` positive, and `mode` and `axis` enums.
- Semantic errors: `velocity` on a trigger other than `viewProgress`; `velocity` together with `transitionDuration`.
- Semantic warnings: `transitionEasing` without `transitionDuration`; an overshooting `transitionEasing` (`hardBackOut`, `elastic`, `bounce`) on `viewProgress` (§1.2).
- `test/type-parity.spec.ts` covers the new type.

### 7.3 Docs

- `packages/interact/rules/viewprogress.md` (deployed, and indexed by `llms.txt`), and the interact and motion API docs for the fields.
- `skills/interactor` references, if the skill's scroll section covers effect fields.
- `CHANGELOG.md` sections for motion, interact and validate.

---

## 8. Phases

**Phase 0: prototype.** A standalone page in `apps/demo` that answers, in Chromium, Safari and Firefox (with scroll-driven animations enabled where they're behind a flag):

1. Does a transition fire on a registered property that a child inherits from a scroll-driven driver? Does it still work when the driver is a WAAPI animation and not a CSS one?
2. Does scrubbing a paused animation through a changing `animation-delay` render every frame, without stutter, for transforms, `opacity` and `filter`?
3. Does a one-frame snap avoid the jump and spike when a driver starts late, and does a driver present from first paint need none?
4. Main-thread cost per frame of Tier 1 against fizban, for 1, 10 and 50 effects, and with small and large subtrees under the driver host.
5. Does the velocity in §4.4 match a JS reference within a few percent, on a touchpad, a mouse wheel and a scrollbar drag?

The answers decide the tier condition (§2), and whether Tier 1 ships at all.

**Phase 1: fizban.** The two changes in §6.3, released as a minor version.

**Phase 2: motion.** Types, Tier 1 descriptors and runtime drivers, the scene's transition model and velocity argument, the easing map move. Unit tests for the descriptors and the velocity mapping.

**Phase 3: interact.** Handler tiers, `renderStyle` rules, `generate()` output and the `@property` rules. Tests for slot and `configIndex` naming, and runtime and `generate()` producing the same rules.

**Phase 4: validate, docs, presets.** §7.2 and §7.3, then velocity presets in `@wix/motion-presets` as a separate change.

---

## 9. Open questions

1. **Driver host without an owned ancestor.** Without `useFirstChild`, a target that is its own source has no interact-owned ancestor, so `generate()` can't smooth it before hydration. Is a `:has(> target)` rule on the parent worth it? It costs selector matching, and it would clash with the parent's own `animation`, since interact doesn't own the parent's list.
2. **Default `max`.** 2000 px/s is a guess. Phase 0's measurements should set it.
3. **A lag-only reduced-motion policy** (§7.1).
4. **Sharing per scroller.** One velocity driver and one fizban `Scroll` per scroller and axis, instead of one per effect, once there's a page with many velocity effects to measure.
5. **Public CSS variables** for authors to read the smoothed progress and velocity in their own CSS, and the naming contract that would freeze.

## References

- Bramus, [CSS Scroll Detection](https://www.bram.us/2023/10/23/css-scroll-detection/) (2023): the mechanism.
- [crbug 1411864](https://crbug.com/1411864): custom-property animations repaint on the main thread.
- Roman Komarov, [Scroll-driven state transfer](https://kizu.dev/scroll-driven-state-transfer/): related techniques for moving scroll-driven values between elements.
- [Reduced-motion design](./reduced-motion-design.md): the policy this design inherits, and the runtime and `generate()` parity rule.
- fizban `src/Scroll.js` (`tick`, `lerp`) and `src/controller.js` (`tick`): the current smoothing and velocity.
