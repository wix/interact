# Modes and tab navigation

For an example that shows several variants of one behaviour, as `click-hexagon.html` does for
the four click `triggerType` values. Skip this file entirely for a single-mode example.

When one example has several modes (as `click-hexagon.html` does for the four
`triggerType` values), the mode list **is** the navigation: a right-aligned column
of plates.

**Put every mode in ONE file and switch in place with hash links. Never one file
per mode.** This was learned the hard way: the modes started as four documents with
`<a href="other-file.html">` between them, which made every switch a cross-document
navigation *inside the iframe*. Between navigation commit and first paint the
renderer produces no frame at all — measured at ~85ms warm and ~790ms cold, with
`Page.captureScreenshot` hanging outright during the window because there is
nothing to capture. Every switch visibly flickered. Same-document hash routing has
no teardown, no blank frame and no flicker (verified: 0 frame navigations across 8
switches).

```html
<nav aria-label="Click trigger type">
  <a class="vx-tag vx-tag--right vx-row-1" href="#alternate" data-mode-link="alternate">ALTERNATE</a>
  <a class="vx-tag vx-tag--right vx-row-2" href="#repeat"    data-mode-link="repeat">REPEAT</a>
  …
</nav>
```

- All modes are `<a href="#mode">`, so they stay real links — keyboard, focus,
  copyable, and each state individually linkable.
- The switcher sets `aria-current="page"` on the active one and toggles
  `vx-tag--dim` on the rest. Do not hard-code the active mode in the markup.
- Wrap them in `<nav aria-label="…">`. The nav is a static, zero-height wrapper;
  the plates are absolutely positioned, so it adds the landmark without touching
  layout.
- Link styling, hover, focus ring and coarse-pointer tap targets all come from
  `a.vx-tag` — add nothing.

## Switching mode safely

Scope each mode's at-rest paint with `[data-mode="…"]` on `<body>`, keep the object's
markup in a `<template>`, and re-mount it on every switch. Order matters:

```js
if (current) {
  host.replaceChildren();      // unmount FIRST, while the registry is still intact
  Interact.destroy();          // load-bearing — see below
  document.getAnimations().forEach((a) => a.cancel());  // drop what fill:'both' was holding
}
document.body.dataset.mode = name;   // new at-rest paint, before anything is visible
const config = MODES[name].build();
genStyle.textContent = generate(config, true);
Interact.create(config);             // register FIRST...
host.appendChild(tpl.content.cloneNode(true));   // ...THEN mount, so the controller finds the key
```

**`Interact.destroy()` is not optional, and `remove(key)` is not a substitute.**
`remove(key)` unbinds the element but leaves the registry populated, so a second
`Interact.create()` for the same key does **not** replace the first. Every later
mode then silently inherits the FIRST mode's playback semantics, and any effect id
the first mode didn't declare never binds at all. The symptoms are downstream and
look like unrelated animation bugs — `repeat` easing back to 0 instead of cutting,
`once` never applying its end state, `state` reversing instead of pausing.

**Order matters twice over:**
- Unmount *before* `destroy()`, or `<interact-element>`'s own `disconnectedCallback`
  can no longer find its instance and logs `Instance for key … not found`.
- `Interact.create()` *before* mounting, so the fresh controller connects to an
  already-registered key.

Re-mounting from a template is what guarantees no residue — no held transform,
colour or class.

**Test by switching, never only by deep-linking.** Loading each mode directly by
hash exercises a first-`create()` path that always looks correct — that is precisely
how the `Interact.destroy()` bug above survived a full round of testing that included per-mode
screenshots, animation-timing dumps and pixel diffs. What catches it is asserting
each mode's *behaviour across repeated clicks* after arriving by clicking a tab, and
comparing against the pre-combination originals:

- `alternate` — second click returns to the start
- `repeat` — second click **cuts** to the start (sample the transform ~70ms after
  the click; anything mid-rotation means it is animating back, which is wrong)
- `once` — second click does nothing; the end state holds
- `state` — second click **holds** the current frame; a third resumes forward

Also check `document.getAnimations().length` and the `interact-element` count are
stable across several cycles rather than climbing, and that the console stays clean.
