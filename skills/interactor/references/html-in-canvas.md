# HTML drawn through canvas effects (@wix/interact-html-in-canvas)

Use this when a canvas or shader effect should apply to **live HTML**: a blur or ripple over a card
that still works as a card, a lens over a list of links, a page curl, a kampos effect over a
headline. The HTML stays focusable, selectable, clickable and accessible.

Read `canvas.md` first. A scene here is an `@wix/interact-canvas` scene: values, clocks, waiting,
the context budget and "one value effect per interaction per target" all work as described there.

**Chrome 157+ only.** Elsewhere the page shows its plain HTML. Tell the user. Never put content or
meaning only in the effect. **Do not** use it for what CSS does everywhere (`filter: blur()`, fades,
transforms).

## Wiring

```ts
import { Interact } from '@wix/interact';
import { canvasPlugin } from '@wix/interact-canvas';
import {
  createHtmlInCanvasPlugin,
  htmlShaderEffect,
  registerHtmlCanvasEffects,
} from '@wix/interact-html-in-canvas';

const water = htmlShaderEffect({
  uniforms: { time: 0, amount: 0 },
  fragment: `color = html(uv + vec2(sin(uv.y * 22.0 + time * 3.0), 0.0) * 0.012 * amount);`,
});

registerHtmlCanvasEffects({ water });
Interact.use('canvas', canvasPlugin);
Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin));
Interact.create(config);
```

All before `Interact.create()`, plus `Interact.registerEffects({ CustomMouse })` when a
`pointerMove` sends values. Runtime-only: nothing goes into `generate()`'s `plugins`.

```ts
{
  key: 'card',
  trigger: 'hover',
  $htmlInCanvas: { sceneId: 'card', effect: 'water', source: '.card-body' },
  effects: [
    { duration: 500, fill: 'both', triggerType: 'alternate', customEffect: { amount: [0, 1] } },
  ],
}
```

| Field           | Default            | Meaning                                                                     |
| --------------- | ------------------ | --------------------------------------------------------------------------- |
| `sceneId`       | required           | Unique per page, shared with `$canvas` scenes                               |
| `effect`        |                    | Registered name. Without it the field **waits** for the scene               |
| `source`        | first child        | Selector, inside the keyed element, of the HTML to draw                     |
| `container`     | the source's place | Selector of another parent for the canvas                                   |
| `params`        |                    | Passed to the effect                                                        |
| `prepareMargin` | `'50%'`            | As in `$canvas`                                                             |
| `interactive`   | `true`             | `false` makes the drawn HTML inert, for effects that scramble it            |
| `fit`           | `'content'`        | `'container'` for a source sized by its parent (`height: 100%`, `inset: 0`) |
| `fallback`      | `'html'`           | `'hide'` hides the HTML without the API, for what only makes sense drawn    |

## Effects

| Effect                    | Values                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| `filter` (2D)             | `blur` (px), `brightness`, `saturate`, `hue` (deg), `opacity`          |
| `slices` (2D)             | `progress` 0 to 1, `count`                                             |
| `shader` (WebGL)          | `params: { fragment, functions?, uniforms? }`; values set the uniforms |
| `bulge` (WebGL)           | `x`, `y` (0 to 1, on the pointer), `strength` (up to 0.6), `radius`    |
| `curl` (WebGL)            | `progress` 0 to 1; not clickable while it turns                        |
| `htmlShaderEffect({ … })` | The same as `shader`, as an effect to register under its own name      |

In the GLSL, `color` starts as the HTML's pixel at `uv` (0 to 1 from the **top left**,
premultiplied alpha), `html(point)` reads another pixel and `resolution` is the canvas size. Every
value the config sends needs an entry in `uniforms`; that entry is also its value before the effect
runs.

kampos: `createHtmlKamposEffects(kampos, definitions)` from `@wix/interact-html-in-canvas/kampos`,
passed to `registerHtmlCanvasEffects()`. Same definitions as in `canvas.md`, without
`params.source`.

## Rules

- **Wait with `$htmlInCanvas: { sceneId }`, never `$canvas: { sceneId }`.** Without the API the
  scene never exists, and `$canvas` holds its interaction back forever.
- **The source is a self-contained block.** While drawn it sits inside a canvas, so `>` and sibling
  selectors and its own flex or grid placement do not reach it. Put the grid item around it.
- **Always set `source` with `<interact-element>` or `<Interaction>`**, to an element inside the
  first child: those target their first child, and it must stay in place.
- **Keyed elements and trigger sources stay outside the source.** Effect targets may be inside, so a
  CSS entrance and a shader compose.
- **Value effects target the keyed element** (or the `container`), never the source or anything in
  it: the source is drawn inside the canvas, so it doesn't contain the scene.
- **Give the source a margin when the effect needs room.** Nothing is drawn beyond it: blurs, waves
  and shadows are cut off.
- **React and SSR**: register with `{ defer: 'hydrated' }` (see `plugins.md`), and give the source a
  parent that renders nothing else. React must not insert or remove its siblings while it is drawn.
- A waiting effect never runs if the scene never mounts: a `source` that matches nothing, an effect
  that throws, or a scene over the context limit.
- `interactive: false` is `inert`: it can also hide the HTML from screen readers. Use it only for HTML
  that says nothing new.
- Cross-origin images and iframes are left out of the drawing.
- A shader that moves pixels far puts clicks in the wrong place: `interactive: false`, or a
  `geometry` in a hand-written effect.

## Checklist

- [ ] Both plugins and `registerHtmlCanvasEffects()` before `Interact.create()`.
- [ ] `source` is one self-contained element, with a margin if the effect bleeds.
- [ ] Waiting effects use `$htmlInCanvas`.
- [ ] The page works and reads well without the effect.
- [ ] The user knows it is Chrome-only.
- [ ] `canvas.md`'s checklist for the values.
