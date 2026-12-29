# ScrollState Trigger Rules for @wix/interact

These rules help generate scroll-state interactions using `@wix/interact`. A `scrollState` trigger is a discrete enter/leave trigger, like `hover`, driven by how far a scroller has been scrolled: it activates once the scroll position passes `offset`, and leaves when it scrolls back to `offset` or above. With `direction`, it's active only while the last scroll direction also matches. Use it for headers that shrink or hide on scroll, back-to-top buttons, and similar UI that switches state at a scroll position.

## Table of Contents

- [Params](#params)
- [Rule 1: ScrollState with a State Effect](#rule-1-scrollstate-with-a-state-effect)
- [Rule 2: ScrollState with a Time Effect](#rule-2-scrollstate-with-a-time-effect)
- [Pre-rendering ScrollState CSS with generate()](#pre-rendering-scrollstate-css-with-generate)
- [Limitations of the CSS path](#limitations-of-the-css-path)

---

## Params

```typescript
params: {
  offset?: number | LengthPercentage; // default 0 - a number is pixels, a percentage is of the scroll range
  direction?: 'end' | 'start';        // optional - also require the last scroll direction ('end' = down/right)
  axis?: 'y' | 'x';                   // default 'y'
  // default 'root' - the page, the source itself, its nearest scroll container, or a scroller element
  scroller?:
    | 'root' | 'self' | 'nearest'
    | { scrollerSelector: string; containerName?: string }  // a CSS selector matching the scroller
    | { scrollerSelector?: string; containerName: string }; // a container-name the page already sets on it
}
```

- Without `direction`: active when the scroll offset is past `offset`, inactive when it's at `offset` or above.
- With `direction`: active when past `offset` **and** the last scroll direction is `direction`; inactive otherwise. It stays inactive on load until the user scrolls.
- `offset` MUST be non-negative.
- `scroller: 'nearest'` resolves to the closest ancestor scroll container, which includes `overflow: hidden` ancestors (the same as CSS `scroll(nearest)`).
- A scroller object MUST have `scrollerSelector`, `containerName`, or both:
  - `scrollerSelector` SHOULD match a single element. `generate()` sets the threshold animations, timeline triggers and (without `containerName`) the container on it.
  - `containerName` is a `container-name` the page sets on the scroller. `generate()` then sets neither its `container-name` nor its `container-type` — with `direction`, or without `scrollerSelector`, the page MUST also set `container-type: scroll-state` on it.
  - Without `scrollerSelector`, time effects find the scroller as the source's nearest scroll container (`scroll(nearest)`), so the named container MUST be the source's nearest scroll container — with no other scroll container, including `overflow: hidden`, in between.
  - Describe a scroller the same way in every interaction.
  - At runtime, `scrollerSelector` resolves to the source's closest match, else the first match in the document, and `containerName` alone to the source's nearest ancestor with that `container-name`. If nothing matches when the effect is attached, the runtime doesn't attach it — it doesn't fall back to the page's scroller.
- Prefer the default `scroller: 'root'`, or `{ scrollerSelector }` when the page scrolls inside an element (with `html, body { overflow: hidden }` and a scrolling `<main>`, `'root'` never activates). Both are rendered in static CSS by `generate()`; `'self'` / `'nearest'` aren't.

---

## Rule 1: ScrollState with a State Effect

**Use Case**: Toggle styles at a scroll position, e.g. a compact header past 80px.

`stateAction` defaults to `'toggle'`: the state is added on enter and removed on leave. `'add'`, `'remove'` and `'clear'` apply only on enter.

### Template

```typescript
{
    key: '[SOURCE_KEY]',
    trigger: 'scrollState',
    params: { offset: [OFFSET_PX] },
    effects: [
        {
            key: '[TARGET_KEY]',
            transition: {
                duration: [DURATION_MS],
                easing: '[EASING_FUNCTION]',
                styleProperties: [{ name: '[CSS_PROPERTY]', value: '[VALUE]' }],
            },
            effectId: '[UNIQUE_EFFECT_ID]'
        }
    ]
}
```

### Variables

- `[SOURCE_KEY]` — identifier matching the element's key (`data-interact-key` for web, `interactKey` for React). With `scroller: 'root'` (the default) or a scroller object it only needs to exist; with `'self'` / `'nearest'` it determines the scroller.
- `[TARGET_KEY]` — the element to style (can be the same as the source).
- `[OFFSET_PX]` — scroll offset in pixels past which the state applies.

---

## Rule 2: ScrollState with a Time Effect

**Use Case**: Play an animation when the page is scrolled past a position, e.g. reveal a back-to-top button, or hide a header while scrolling down.

`triggerType` defaults to `'alternate'` (play forwards on enter, backwards on leave). `'once'`, `'repeat'` and `'state'` behave as they do for `viewEnter`. Use `fill: 'both'` so the end state holds while active.

### Template

```typescript
{
    key: '[SOURCE_KEY]',
    trigger: 'scrollState',
    params: { offset: [OFFSET_PX], direction: '[DIRECTION]' }, // direction is optional
    effects: [
        {
            key: '[TARGET_KEY]',
            keyframeEffect: { name: '[EFFECT_NAME]', keyframes: [EFFECT_KEYFRAMES] },
            duration: [DURATION_MS],
            fill: 'both',
            triggerType: 'alternate',
            effectId: '[UNIQUE_EFFECT_ID]'
        }
    ]
}
```

---

## Pre-rendering ScrollState CSS with generate()

`generate()` renders a `scrollState` interaction in static CSS only where CSS can express it reliably. Everything else is played by the runtime once `Interact.create()` runs, and the runtime also takes over in browsers that lack the CSS features below.

| Configuration                                                        | `generate()` output                                                                                                                                                                                  |
| :------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scroller: 'root'` + state effect with `stateAction: 'toggle'`       | Static CSS: a threshold animation on `:root`'s scroll timeline, queried by the target with `@container --intrct-rt style(...)` (plus `scroll-state(scrolled: ...)` for `direction`)                  |
| `scroller: 'root'` + time effect **without** `direction`             | Static CSS: a `timeline-trigger` on `:root`, referenced by the target's `animation-trigger`                                                                                                          |
| `scroller: { scrollerSelector }` (with or without `containerName`)   | Static CSS, like the root, on the `scrollerSelector` with `scroll(self)` timelines. Targets query its `containerName` (or a generated name). State effects apply only to targets inside the scroller |
| `scroller: { containerName }` + state effect at `offset: 0`          | Static CSS: `@container <containerName> scroll-state(scrollable: ...)` (plus `scroll-state(scrolled: ...)` for `direction`)                                                                          |
| `scroller: { containerName }` + time effect **without** `direction`  | Static CSS: a `timeline-trigger` on the source with a `scroll(nearest)` timeline, which must resolve to the named container                                                                          |
| `scroller: { containerName }` + state effect with an `offset`        | Runtime only                                                                                                                                                                                         |
| Time effect **with** `direction`                                     | Runtime only — CSS holds the animation paused                                                                                                                                                        |
| `scroller: 'self'` or `'nearest'`                                    | Runtime only                                                                                                                                                                                         |
| Sequences, `customEffect`, `stateAction: 'add' / 'remove' / 'clear'` | Runtime only                                                                                                                                                                                         |

The static path needs scroll-driven animations (`animation-timeline: scroll()`), container style queries for state effects, `scroll-state()` container queries for `direction` and named containers at `offset: 0`, and CSS animation triggers (`timeline-trigger` / `animation-trigger`) for time effects.

**Notes:**

- For state effects, the generated CSS owns the scroller's `animation` (on `:root` or the `scrollerSelector`) and, unless `containerName` is given, its `container-name` and (with `direction`) `container-type`. Don't set those yourself. Time effects only set the scroller's `timeline-trigger` — or, for a scroller given only by `containerName`, the source's.
- When the CSS of several configs is on the same page, pass each its `configIndex` — a scroller's lists are concatenated across configs.
- Effects in one interaction on the same target are alternatives. If a later effect can leave an earlier state's properties behind, `generate()` marks the winning effect on the wrapper and gates the first child's styles with `@container style(...)`. This requires `useFirstChild: true`, no explicit target selector or list, and media-only conditions. Otherwise, or without style-query support, `Interact.create()` drives the selected toggle state at runtime. Effects that already override every earlier property need no flag.
- Tell the instance the generated CSS is on the page — mark its stylesheet `<style data-interact-style="<configIndex>">` (`"0"` without a `configIndex`), or pass `Interact.create(config, { hasGeneratedCSS: true })`, which a linked stylesheet needs since only a `<style>` is detected. Otherwise the runtime also plays the effects the generated CSS already drives, and renders their states without the gate.
- Where the runtime plays an effect, it reads the scroll position from a scroll-timeline animation of its own on the scroller, in an adopted stylesheet, but only if the scroller runs no other CSS animation when the first such effect is attached. Otherwise (e.g. when a generated threshold runs on it), with `direction`, or inside a shadow root, it measures the scroll in JS. Until its last effect is removed, that animation overrides animations set on the scroller afterwards.

---

## Limitations of the CSS path

These are why `'self'` and `'nearest'` aren't rendered statically (describe the scroller with `scrollerSelector` / `containerName` instead), and why time effects with `direction` are left to the runtime. They're accepted limitations of CSS, not bugs. The runtime plays every effect the generated CSS leaves out or can't apply on its target (including targets outside their scroller). The rest come with the generated CSS, and the page must allow for them: the threshold replacing the scroller's animations, the generated container replacing the page's, global trigger names, and the named container's setup requirement.

| Limitation                                                                                                                                                                                                                                                                         | Affects                                                                                                                                                        |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container queries only reach a target's **ancestors**, so a target outside the scroller can't react to it. The root is every element's ancestor.                                                                                                                                   | State effects on targets outside a scroller object's element                                                                                                   |
| An element can't query **its own** scroll-state, so its direction must be read from inside it.                                                                                                                                                                                     | `scroller: 'self'` with `direction`                                                                                                                            |
| The threshold animation has to run in the scroller's own `animation` list, which replaces the scroller's own animations.                                                                                                                                                           | State effects with an offset on a `scrollerSelector` scroller                                                                                                  |
| CSS can't select an element by its container name, so it can't hold a threshold animation.                                                                                                                                                                                         | State effects with an `offset` on `{ containerName }` alone                                                                                                    |
| Without `scrollerSelector`, a time effect's trigger is on its source, which finds the scroller with `scroll(nearest)` — not by the container's name. A scroll container between them (including `overflow: hidden`) captures it.                                                   | Time effects on `{ containerName }` alone (a setup requirement)                                                                                                |
| Without `containerName`, the generated `container-name` / `container-type` replace the ones the page sets on the scroller.                                                                                                                                                         | State effects on a `{ scrollerSelector }` scroller the page already makes a container                                                                          |
| Trigger names are global: a `scrollerSelector` matching several scrollers makes them ambiguous (in Chrome, the last one in tree order wins).                                                                                                                                       | Time effects on a `scrollerSelector` matching several elements, or on `{ containerName }` alone with a source matching several elements in different scrollers |
| CSS can't select "the nearest scroll container", so it can't hold a threshold, a trigger or a container.                                                                                                                                                                           | `scroller: 'nearest'`                                                                                                                                          |
| Chrome measures a timeline trigger by an RTL scroller's negative `scrollLeft`, so it never fires on that scroller's horizontal axis.                                                                                                                                               | Time effects with `axis: 'x'` on an RTL scroller                                                                                                               |
| Switching an animation between triggers by the scroll direction re-applies the triggers' actions, which in current browsers (Chrome 150) rewinds an animation that's already finished in its direction — so it flickers. Changing a trigger's range instead doesn't deactivate it. | Time effects with `direction`                                                                                                                                  |
