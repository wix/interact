# @wix/interact-html-in-canvas

An [`@wix/interact`](https://github.com/wix/interact) plugin that draws live HTML through canvas
and WebGL effects. The drawn HTML is still the page's own: it can be focused, selected, clicked and
read by a screen reader. Built on [`@wix/interact-canvas`](../interact-canvas/README.md), with the browser's
[HTML-in-Canvas API](https://developer.chrome.com/docs/web-platform/html-in-canvas).

**Chrome 157 and newer only.** Other browsers show the page without the effect: no canvas is
created and nothing waits for one.

## Use

```ts
import { Interact } from '@wix/interact';
import { canvasPlugin } from '@wix/interact-canvas';
import {
  createHtmlInCanvasPlugin,
  filter,
  registerHtmlCanvasEffects,
} from '@wix/interact-html-in-canvas';

registerHtmlCanvasEffects({ filter });
Interact.use('canvas', canvasPlugin);
Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin));
Interact.create({
  effects: {},
  interactions: [
    {
      key: 'card',
      trigger: 'hover',
      $htmlInCanvas: { sceneId: 'card', effect: 'filter', source: '.card' },
      effects: [
        {
          duration: 400,
          fill: 'both',
          triggerType: 'alternate',
          customEffect: { blur: [0, 12] },
        },
      ],
    },
  ],
});
```

The effects are ordinary
[value effects](../interact-canvas/README.md#sending-values):
any trigger, anywhere on the page, can send numbers to the scene by targeting the keyed element
that declares it (`key`), or its `container`. Not the `source`: it is drawn inside the canvas, so
it doesn't contain the scene. A scene also shares the context limit of `@wix/interact-canvas`, 8 by
default.

### `$htmlInCanvas`

| Field           | Meaning                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| `sceneId`       | Required. Unique per page, `$canvas` scenes included                                                     |
| `effect`        | A registered effect. Without it, the field waits for the scene to be ready                               |
| `source`        | Selector, inside the keyed element, of the HTML to draw. Default: its first child                        |
| `container`     | Selector of another parent for the canvas, such as a layer. Default: the canvas takes the source's place |
| `params`        | Passed to the effect                                                                                     |
| `prepareMargin` | As in `$canvas`                                                                                          |
| `interactive`   | `false` makes the drawn HTML `inert`: no clicks, no focus. Default `true`                                |
| `fit`           | `content` (default): as high as the HTML. `container`: as high as the canvas' parent                     |
| `fallback`      | Without the API: `html` (default) leaves the HTML, `hide` hides it                                       |

Wait for a scene with `$htmlInCanvas: { sceneId }`, not `$canvas: { sceneId }`. Without the API the
scene never exists, and `$canvas` would wait for it forever.

### Effects

| Effect   | Context | Values                                                                |
| -------- | ------- | --------------------------------------------------------------------- |
| `filter` | 2D      | `blur` (CSS px), `brightness`, `saturate`, `hue` (degrees), `opacity` |
| `slices` | 2D      | `progress`, `count`                                                   |
| `shader` | WebGL   | The names in `params.uniforms`. `params.fragment` is the GLSL         |
| `bulge`  | WebGL   | `x`, `y`, `strength` (up to 0.6), `radius`                            |
| `curl`   | WebGL   | `progress`                                                            |

`htmlShaderEffect()` makes an effect of a few lines of GLSL. They change `color`, the premultiplied
pixel at `uv` (0 to 1, from the top left); `html(point)` reads another one.

```ts
const prism = htmlShaderEffect({
  uniforms: { split: 0 },
  fragment: `
    color.r = html(uv - vec2(split, 0.0)).r;
    color.b = html(uv + vec2(split, 0.0)).b;`,
});
```

kampos effects run over HTML with `createHtmlKamposEffects(kampos, definitions)` from
`@wix/interact-html-in-canvas/kampos`. It takes what `createKamposEffects` takes and returns
effects for `registerHtmlCanvasEffects()`.

### Your own drawing code

```ts
const tilt: HtmlCanvasEffect<'2d'> = {
  type: '2d',
  setup(context, html) {
    return {
      render({ angle = 0 }) {
        context.rotate(angle);
        html.draw();
      },
    };
  },
};
```

`render` runs when a value arrives and when the HTML changes, on a cleared canvas. In 2D,
`html.draw()` also tells the browser where the HTML now is. In WebGL, `html.texture()` gives a
texture that stays up to date, and the HTML is taken to fill the canvas. Return a `geometry(values)`
if it does not: a matrix in CSS px (`fillMatrix`, `quadMatrix`), or `null` while it can't be clicked.

## What happens to the page

While a scene is near the viewport, its source is inside the canvas, in a wrapper that is what gets
drawn. A spacer keeps its place in the page. When the scene leaves, everything is put back. Focus,
selection, input values and running CSS animations survive the move.

- **The source should be a self-contained block.** Selectors that depend on its parent or siblings
  (`.list > .card`, `:first-child`, flex and grid placement) stop applying while it is drawn.
- **A framework must not add or remove siblings of the source while it is drawn**, because the source
  is not where the framework left it. Give the source a parent of its own. With server-rendered
  markup, register the plugin with `{ defer: "hydrated" }`.
- **Prefer a `null` geometry to `interactive: false`** for an effect that scrambles the HTML only some
  of the time, as `curl` does. Inert content is meant to be hidden from screen readers too (Chrome
  158 still exposes it inside a canvas).
- **Keep keyed elements and trigger sources outside the source.** CSS effects on it and on what is
  in it are fine: they are drawn through the canvas.
- **Nothing is drawn outside the canvas**, which is as large as the source with its margins. Give
  the source a margin where a blur, a shadow or a wave needs room.

| Symptom                                                                                       | Cause                                                                                                   |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| A blur or shadow ends in a straight line                                                      | No room around the source: give it a margin                                                             |
| An image or iframe is missing                                                                 | It is cross-origin. The browser leaves it out of the drawing                                            |
| The HTML is not drawn, and `No element matches source` or `Shader does not compile` is logged | The effect failed. The HTML stays in the page                                                           |
| An effect that waits for the scene never runs                                                 | The scene never mounted: its effect failed, its source matches nothing, or it is over the context limit |
| The source is missing its layout                                                              | Its CSS depends on its parent                                                                           |
| A scene with an absolutely positioned source has no height                                    | Use `fit: "container"`                                                                                  |
| Clicks land next to what they should                                                          | The effect moves pixels and has no `geometry`. Add one, or set `interactive: false`                     |

## Develop

From the repository root:

```bash
yarn workspace @wix/interact-html-in-canvas examples   # the examples, at http://localhost:5181
yarn workspace @wix/interact-html-in-canvas test       # unit tests
yarn workspace @wix/interact-html-in-canvas test:e2e   # in installed Chrome 157 or newer
yarn workspace @wix/interact-html-in-canvas spike      # what the API does today
```

`yarn test` runs the unit tests only. The drawing itself is covered by `test:e2e`, which needs an
installed Chrome with HTML-in-Canvas, so it is not part of CI. The design, and what the spike found,
are in [docs/plan.md](docs/plan.md).
