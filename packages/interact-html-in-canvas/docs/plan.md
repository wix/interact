# Plan: an Interact plugin for HTML-in-Canvas

Status: implemented, 2026-12-16, except what section 9 lists. Where the spike proved a design
decision wrong, section 5 has the finding and section 9 what was built instead; sections 1 to 4
are as proposed.

Plugin name `htmlInCanvas`, config field `$htmlInCanvas`, package `@wix/interact-html-in-canvas`
(`packages/interact-html-in-canvas`).

> This plan was written while the package was built in a separate pnpm monorepo, against prebuilt
> `@wix/interact-canvas` packages, and it keeps that repository's names for packages, scripts and
> the skill: `pnpm check` is `yarn test` here, `pnpm --filter … spike` is
> `yarn workspace @wix/interact-html-in-canvas spike`, and `skill/references/` is
> `skills/interactor/references/`.

Sources: the Chrome for Developers HTML-in-Canvas pages
([intro](https://developer.chrome.com/docs/web-platform/html-in-canvas),
[concepts](https://developer.chrome.com/docs/web-platform/html-in-canvas/concepts),
[2D](https://developer.chrome.com/docs/web-platform/html-in-canvas/2d),
[WebGL](https://developer.chrome.com/docs/web-platform/html-in-canvas/webgl),
[WebGPU](https://developer.chrome.com/docs/web-platform/html-in-canvas/webgpu)), the
[WICG explainer](https://github.com/WICG/html-in-canvas), the demo sites
[html-in-canvas.dev](https://html-in-canvas.dev/) and
[chrome.dev/html-in-canvas](https://chrome.dev/html-in-canvas/), the Interact plugin contract
(`skill/references/plugins.md`), and `@wix/interact-canvas` as installed in
`packages/animate-all-around-interact-canvas` (types and the built `dist/es/index.js`).

The proposal was written without running anything in a browser. Section 5 has what the spike found.

## 1. What the platform gives us

HTML-in-Canvas lets a canvas lay out real DOM children and draw them into its 2D, WebGL or WebGPU
context. The DOM stays live: focusable, selectable, accessible, and animatable with CSS.

| Piece          | API                                                                                                                                              | Notes                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Canvas opt-in  | `<canvas content="drawable">`                                                                                                                    | Children are laid out instead of being fallback content. Immediate children are blockified, static position                      |
| Element opt-in | `drawable` attribute on a descendant                                                                                                             | Makes it a paint root (implies `isolation: isolate`, containing block). Drawing an element without it throws `InvalidStateError` |
| Paint signal   | `paint` event (`canvas.onpaint`), `CanvasPaintEvent.changedElements`                                                                             | Fires once per rendering update, after paint, when a drawable's rendering changed                                                |
| Forced paint   | `canvas.requestPaint()`                                                                                                                          | One `paint` on the next frame, like `requestAnimationFrame`                                                                      |
| 2D             | `ctx.drawElementImage(el, dx, dy[, dw, dh][, options])`, plus source-rect forms                                                                  | Destination in canvas grid px, source rect in CSS px. Updates hit-test geometry itself                                           |
| WebGL          | `gl.texElementSubImage2D(target, level, xoffset, yoffset, element[, config])`                                                                    | Texture is pre-allocated with `texImage2D(..., null)`                                                                            |
| WebGPU         | `device.queue.drawElementImageToTexture(source, destination)`                                                                                    |                                                                                                                                  |
| Geometry       | `canvas.updateElementGeometry(el, { canvasTransform, canvasClip, preserveHitTestOrder })`, `clearElementGeometry(el)`, `getElementTransform(el)` | Required for WebGL and WebGPU: the browser can't know where a texture ends up                                                    |
| Size           | `canvas.getElementImageDefaultSize(el)`                                                                                                          | In canvas grid px                                                                                                                |
| Workers        | `canvas.captureElementImage(el)` returns a transferable `ElementImage`                                                                           | For `OffscreenCanvas`                                                                                                            |

Facts that shape the design:

- **The HTML must be a child of the canvas.** There is no "draw this element from elsewhere in
  the page" call. Whatever we draw has to live inside the `<canvas>` element.
- **Children of a canvas are fallback content in browsers without the API**, so they are not
  rendered there. Authoring the canvas in markup is the wrong default for progressive enhancement.
- Drawing done inside a `paint` handler lands in the current frame. DOM changes made inside it
  land in the next frame. `requestAnimationFrame` callbacks run before `paint` in the same frame.
- A drawable that was never drawn has no geometry: it is not hit-testable, and assistive tech
  gets its semantics without a position.
- In 2D the geometry follows the draw call and the context transform. In WebGL the code must pass
  a `DOMMatrix` in CSS px that maps the element's border box to where it appears.
- The canvas grid should match device pixels 1:1 (`ResizeObserver` with
  `device-pixel-content-box`). Setting `width` or `height` clears the canvas.
- Painting is privacy-preserving, so the canvas is not tainted. In exchange some things are left
  out of the picture: cross-origin iframes, images and `url()` resources, visited-link styling,
  spelling markers, system colours, subpixel text anti-aliasing.
- **Support: Chromium only.** The Chrome docs say the API shipped in Chrome 157.
  html-in-canvas.dev says Chromium 147 to 156 have it behind `chrome://flags/#canvas-draw-element`
  under the older attribute name `layoutsubtree`, and that Firefox and Safari have no
  implementation. Feature detection: `'drawElementImage' in CanvasRenderingContext2D.prototype`.
- Libraries with their own wrappers, per the Chrome intro: three.js `HTMLTexture`, Babylon.js
  `HtmlTexture`, PixiJS `HTMLSource`, PlayCanvas. This repository pins `three@0.160.0`, which has
  no `HTMLTexture`.

## 2. What Interact and interact-canvas give us

- A plugin is `(value, { root, key, scope, config }) => cleanup | Promise<cleanup>`, registered
  with `Interact.use('htmlInCanvas', plugin)` and fed by a `$htmlInCanvas` field on an interaction
  or an effect. It runs at connect time, before targets are resolved. A promise holds back
  whatever carries the field. A plugin can carry a JSON Schema for `@wix/interact-validate`.
- `@wix/interact-canvas` already solves most of what a drawn scene needs:
  - `$canvas: { sceneId, effect, container?, params?, prepareMargin? }` declares a scene.
  - `registerCanvasEffects({ name: { type, attributes?, setup(context, { params, root }) } })`
    registers drawing code. `setup` returns `{ render(values), destroy? }`.
  - Value effects (`sceneId` + `customEffect: { name: number[] }`) on any trigger send numbers
    through the `interact:scene` DOM event. `render(values)` runs at most once per frame, when a
    value arrives.
  - A `ContextManager` creates the `<canvas>`, caps live contexts (default 8), pools them by type
    and attributes, gives a scene its context when it nears the viewport and takes it back when
    it leaves.
- What the built code does, which matters here:
  - The canvas is created by the manager with `document.createElement('canvas')` and appended to
    the container in `mountCanvas`, **before** `setup` runs. An effect cannot supply its own
    canvas.
  - On release, the effect's `destroy` runs **before** `canvas.remove()`, and the canvas goes back
    to a pool. So an effect gets a canvas that may have been used by another scene, and must leave
    it clean.
  - The canvas is sized once at mount and styled `width: 100%; height: 100%`.
  - Context types are `'2d' | 'webgl' | 'webgl2'`. There is no WebGPU.

## 3. Design

The plugin does not get its own renderer, scene registry or context budget. **An HTML-in-Canvas
scene is an interact-canvas scene whose effect draws DOM.** That gives us value effects, the
context budget, the visibility lifecycle and the `$canvas: { sceneId }` waiting form without
writing any of them again, and it needs no change to `@wix/interact-canvas`.

Two layers, both exported:

1. **`htmlCanvasEffect()`**, an adapter that turns HTML-drawing code into an ordinary
   `CanvasEffect`. It works with plain `$canvas`.
2. **`htmlInCanvasPlugin`**, the `$htmlInCanvas` field. It is a thin front for the canvas plugin
   that adds what `$canvas` cannot express: which element to draw, feature detection, and a
   fallback that never hangs.

```ts
import { Interact } from '@wix/interact';
import { canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';
import {
  createHtmlInCanvasPlugin,
  registerHtmlCanvasEffects,
  frost,
} from '@wix/interact-html-in-canvas';

registerHtmlCanvasEffects({ frost }); // wraps and calls registerCanvasEffects
Interact.use('canvas', canvasPlugin);
Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin));
Interact.create(config);
```

```ts
{
  key: 'card',
  trigger: 'hover',
  $htmlInCanvas: { sceneId: 'card', effect: 'frost', source: '.card-body' },
  effects: [{ sceneId: 'card', duration: 400, fill: 'both', customEffect: { blur: [0, 12] } }],
}
```

### 3.1 The `$htmlInCanvas` value

```ts
type HtmlInCanvasConfig = {
  sceneId: string; // unique per page, same namespace as $canvas scenes
  effect?: string; // registered with registerHtmlCanvasEffects. Absent: wait for the scene
  source?: string; // selector inside the keyed element. Default: its first element child
  container?: string; // canvas parent, as in $canvas. Default: the source's parent
  params?: Record<string, unknown>;
  prepareMargin?: string; // as in $canvas
  interactive?: boolean; // default true. false: the drawn DOM is inert and gets no geometry
  fallback?: 'html' | 'hide'; // without the API. Default 'html': leave the DOM as it is
};
```

- With `effect`, the field declares a scene: the plugin calls the inner canvas plugin with
  `{ sceneId, effect, container, prepareMargin, params: { ...params, $html: { source, interactive } } }`
  and returns its cleanup.
- Without `effect`, it waits for the scene, by delegating to the canvas plugin's own waiting form.
- **Without the API**, a declaration does nothing and a wait resolves at once. The page keeps its
  ordinary DOM, and value effects aimed at the scene are sent to nobody. This is why waiting goes
  through `$htmlInCanvas` and not `$canvas`: a `$canvas: { sceneId }` wait on a scene that never
  mounts would hold its interaction back for good.
- The schema follows `canvasPluginSchema`: one object, `additionalProperties: false`, `required:
['sceneId']`, a `description` per field.

### 3.2 Moving the DOM into the canvas

The adapter owns this, so every effect gets it for free. In `setup(context, { params, root })`:

1. Resolve the source inside `root`. Leave a comment node where it was.
2. Set `content="drawable"` on `context.canvas` (and `layoutsubtree`, for Chromium 147 to 156),
   and `drawable` on the source.
3. Move the source into the canvas with `canvas.moveBefore(source, null)`. `moveBefore` keeps
   focus, iframes, CSS animations and media playing, and every browser that has HTML-in-Canvas has
   it. Fall back to `appendChild` if it throws.
4. Size the canvas (section 3.4), attach the `paint` listener, call the effect's own setup.

In `destroy`, in reverse: remove the listener, `clearElementGeometry`, move the source back to the
comment node, remove both attributes, disconnect the observers. This must be complete, because the
canvas returns to a shared pool.

Consequences:

- The scene is given back and taken again as the user scrolls, so the DOM moves in and out. With
  `moveBefore` that is meant to be invisible. It is the first thing the spike checks.
- The source stays a descendant of the keyed root, so Interact selectors still match it, and CSS
  effects on it keep working. They are simply drawn through the canvas now, which is the point:
  **a CSS entrance on the DOM and a shader on its pixels compose.**
- Page CSS that depends on the source's parent (`>` selectors, flex or grid item placement)
  stops applying while it is inside the canvas. The source should be a self-contained block.
- A source that contains `<interact-element>` or other custom elements may see disconnect and
  connect callbacks on each move. Keep keyed elements outside the source.

### 3.3 What an HTML canvas effect looks like

```ts
type HtmlCanvasEffect<T extends ContextType> = {
  type: T;
  attributes?: ContextAttributesOf<T>;
  setup(
    context: ContextOf<T>,
    html: HtmlScene,
    options: CanvasEffectSetupOptions,
  ): HtmlCanvasRenderer | Promise<HtmlCanvasRenderer>;
};

type HtmlScene = {
  canvas: HTMLCanvasElement;
  element: HTMLElement; // the drawable
  size(): { width: number; height: number; scale: number }; // canvas grid px, and grid px per CSS px
  draw(dx?: number, dy?: number, dw?: number, dh?: number): void; // 2d: drawElementImage
  texture(): WebGLTexture; // webgl: allocated and kept up to date by the adapter
  place(transform: DOMMatrixInit | null): void; // updateElementGeometry, or clear it
  requestPaint(): void;
};

type HtmlCanvasRenderer = {
  render(values: SceneValues, frame: { changed: boolean }): void;
  geometry?(values: SceneValues): DOMMatrixInit | null; // webgl only
  destroy?(): void;
};
```

The adapter hides the two clocks. There are two reasons to draw: a value arrived (interact-canvas
calls `render` from `requestAnimationFrame`) or the DOM changed (`paint`).

- **WebGL**: on `paint`, the adapter uploads the element into its texture with
  `texElementSubImage2D`, reallocating only when the element's size changed, then calls the
  effect's `render` with the last values. When a value arrives it calls `render` straight away,
  against the texture it already has. After each render it calls `place(geometry(values))`.
- **2D**: on `paint`, it calls `render`. When a value arrives it calls `canvas.requestPaint()`
  and draws in the `paint` that follows. If the spike shows `drawElementImage` is allowed outside
  a `paint` handler, it draws directly instead and saves a frame.

`geometry` defaults to the matrix for "the element fills the canvas", which is right for
full-frame shaders that do not move pixels far (blur, colour, grain, mild displacement). An effect
that maps the element onto a moving quad returns its own matrix. An effect that scrambles the
picture (disintegration, heavy warp) should be used with `interactive: false`.

### 3.4 Sizing

interact-canvas sizes the canvas once, to the container. HTML needs more:

- The adapter runs a `ResizeObserver` on the canvas with `box: 'device-pixel-content-box'` and
  sets `width` and `height` from `devicePixelContentBoxSize`, with the rounded
  `contentRect × devicePixelRatio` as the fallback. It then calls `requestPaint()`.
- Moving the source out of normal flow would collapse a container whose height came from its
  content. The adapter observes the source too, and writes its block size to the canvas'
  `style.height`, replacing the `100%` that interact-canvas set. The canvas then takes the room
  the source used to take. A container with its own fixed size can opt out with
  `params.fit: 'container'`.
- The source needs `box-sizing: border-box`, because the border box is what gets drawn.

### 3.5 Built-in effects

A small set that covers the three families the demo sites show, each driven by named values:

| Effect   | Context | Values                                             | Shows                                                                          |
| -------- | ------- | -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `filter` | 2d      | `blur`, `brightness`, `saturate`, `hue`, `opacity` | `ctx.filter` plus `drawElementImage`. The hello world                          |
| `slices` | 2d      | `progress`, `count`                                | Source-rect draws: the element cut into strips that slide apart                |
| `shader` | webgl   | any, bound to uniforms                             | A fragment shader over the element texture. `params.fragment` is the GLSL body |
| `bulge`  | webgl   | `x`, `y`, `strength`                               | Pointer-driven lens, with a matching `geometry` so clicks land                 |
| `curl`   | webgl   | `progress`                                         | Page curl on a subdivided plane, `interactive: false` while it turns           |

`shader` is the one that matters: with it, a new effect is a string of GLSL and a config.

### 3.6 kampos and three.js

- **kampos** takes a media element and calls `texImage2D` with it, so it cannot take an element
  directly. Two routes, in order of preference:
  1. After kampos sets up, the adapter uploads into kampos' source texture itself with
     `texElementSubImage2D` on every `paint`, and calls `draw()`. This needs access to the
     source texture, which is kampos-internal. To check in the spike.
  2. A bridge: the source lives in a second, 2D, `content="drawable"` canvas stacked under the
     kampos canvas, drawn there with `drawElementImage`, and that canvas is kampos' media. The 2D
     draw keeps hit-testing correct at no cost, and the kampos canvas gets `pointer-events: none`.
     It costs a second canvas and one more copy per paint.
     Either way the export is `createHtmlKamposEffects(kampos, definitions)`, mirroring
     `createKamposEffects`, so the landing effects in `interact-canvas/src/effects.ts` can run over
     HTML unchanged.
- **three.js**: at `0.160.0` there is no `HTMLTexture`. The adapter's `texture()` is a raw
  `WebGLTexture`, which can be handed to a three.js `Texture` through the renderer's properties
  map. Bumping three to a version with `HTMLTexture` is the cleaner option and belongs to
  whoever owns that pin. Out of scope for the first version, apart from one demo if time allows.

### 3.7 Fallbacks and accessibility

- No API: the DOM stays as authored (`fallback: 'html'`), or is hidden (`'hide'`) for content
  that only makes sense with the effect. No canvas is created and no context is spent.
- `prefers-reduced-motion`: no special handling in the plugin. The DOM is drawn either way, and
  motion comes from value effects, which follow the config's own conditions.
- The source stays in the accessibility tree. The adapter always gives it geometry unless
  `interactive: false`, in which case it sets `inert` and restores it on destroy.
- A scene past the context limit, or one whose setup threw three times, never mounts. The
  DOM was not moved, so the content is still on the page.
- Cross-origin images and iframes inside the source are missing from the picture. The docs say
  so in the failure table.

## 4. Package layout

`packages/animate-all-around-interact-html-in-canvas`, following `AGENTS.md` and the two sibling
plugin packages.

```
package.json            name, private, type: module, exports ./src/index.ts and ./kampos
tsconfig.json           extends ../../tsconfig.base.json
vite.config.ts          dedupe @wix/motion, as interact-canvas does
index.html              demo index
src/
  index.ts              public exports
  types.ts              HtmlInCanvasConfig, HtmlCanvasEffect, HtmlScene
  dom.d.ts              ambient types for the API (not in TypeScript's DOM lib)
  support.ts            feature detection, attribute names
  schema.ts             htmlInCanvasPluginSchema
  plugin.ts             createHtmlInCanvasPlugin, registerHtmlCanvasEffects
  adapter.ts            htmlCanvasEffect: move, size, paint loop, geometry, teardown
  geometry.ts           fill matrix, quad-to-matrix helpers (pure, unit-tested)
  effects/              filter, slices, shader, bulge, curl
  kampos.ts             createHtmlKamposEffects
  *.test.ts             next to the code
demos/                  hello, shader-card, pointer-bulge, scroll-curl, kampos-hero
test/browser.test.ts    Playwright, behind an env flag like the view-transition package
```

- Dependencies: `@wix/interact`, `@wix/interact-canvas` and `@wix/motion` from the same pinned
  commit as `animate-all-around-interact-canvas` (`ameerf-wix/interact#b273844…`), since value
  effects exist only on that branch. `@wix/interact-canvas` is a peer dependency of the library
  surface. `kampos` is a dev dependency, for the demo.
- `typescript` 7.0.2, `vite` 8.4.0, `vitest` 5.1.2, all exact, matching the canvas package.
- Unit tests run in Node against fakes: schema, config translation, the no-API paths, geometry
  maths, and the adapter's teardown order with a stub canvas. The browser test needs Chromium 157
  or newer. Check which Chromium the pinned `playwright-core` drives, and use `channel: 'chrome'`
  if it is older.

## 5. What the spike found

Chrome 158, `pnpm --filter animate-all-around-interact-html-in-canvas spike`.

1. **`moveBefore` keeps everything**: focus without `blur` or `focus` events, selection, and the
   same running CSS animation, both ways. A playing video was not tried. One catch: moving a focused
   element scrolls the page to it, at once, so the adapter puts the scroll offsets back.
2. **Drawing works outside `paint`**, but from the last painted state: a style changed in the same
   frame is not in it. Before an element's first paint, `drawElementImage` throws.
3. **`requestPaint()` from `requestAnimationFrame` fires `paint` in the same frame.**
4. **A pooled canvas is reusable** in both directions once the attributes are gone.
5. **The canvas can follow the source's height**, but observing the canvas as well raises
   "ResizeObserver loop" errors. Observing only the wrapper does not.
6. Not needed, see 7.
7. **kampos' texture is reachable**, as `kampos.data.source.texture`, and kampos samples it whether
   or not it has a media.
8. **Not on the drawable itself.** Its own `opacity` and `transform` are not in the picture and fire
   no `paint`. On anything inside it they do, on every frame.
9. The lens leaves its own centre in place. With the centre on the pointer, hit-testing needs no
   correction at all.

Also found:

- A drawable shrinks to fit its content, and its margins are lost.
- Only its border box is drawn. A shadow or blur beyond it is cut off.
- Margins do not collapse through a canvas, so one in the flow moves its neighbours.
- A canvas takes the pointer for its whole box, the transparent margins included.
- After `clearElementGeometry()` the old place stays clickable for a while. The adapter turns
  `pointer-events` off as well.

## 6. Work plan

| Step | Output                                                                                                                                                | Depends on       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 0    | Spike page under `demos/spike`, answers written back into section 5                                                                                   |                  |
| 1    | Package scaffold, ambient types, `support.ts`, schema, `pnpm check` green                                                                             |                  |
| 2    | `adapter.ts` for 2D: move, size, paint loop, teardown. `filter` effect. Hello demo                                                                    | 0                |
| 3    | `plugin.ts`: `$htmlInCanvas` declare, wait, no-API paths. Unit tests                                                                                  | 1                |
| 4    | WebGL in the adapter: texture, geometry. `shader` and `bulge`. Pointer demo                                                                           | 2                |
| 5    | `slices`, `curl`, the scroll demo. A demo where a CSS entrance and a shader compose                                                                   | 4                |
| 6    | kampos route and `createHtmlKamposEffects`. Hero demo reusing the landing effects                                                                     | 4, spike 6 and 7 |
| 7    | Browser test, README, failure-mode table                                                                                                              | 5                |
| 8    | `skill/references/html-in-canvas.md` in `animate-all-around-skill-animate`, linked from `canvas.md` and `plugins.md`. Validation in the agent package | 7                |

Steps 0 to 4 are the first version. Step 6 is the first to cut if time runs short.

## 7. Changes to propose for interact-canvas

None is needed for the first version. These would make it simpler or wider:

- **Let a scene adopt an existing canvas** (`$canvas.canvas` selector). Authors who accept
  Chromium-only pages could write the canvas and its children in markup and skip the DOM move.
- **A `'webgpu'` context type**, which would open `drawElementImageToTexture`.
- **A per-scene "hold" flag** that keeps the context while the scene is off screen, for sources
  that should not be moved twice.
- **Tell `setup` when the container resizes**, so effects stop carrying their own
  `ResizeObserver`.

## 8. Decisions to confirm

1. **Build on interact-canvas, not beside it.** Recommended. The cost is a hard dependency on the
   canvas branch of Interact, which this repository already carries.
2. **Move the DOM at runtime, not author the canvas in markup.** Recommended, because markup
   authoring shows nothing outside Chromium.
3. **`$htmlInCanvas` plus a plain-`$canvas` adapter, both public.** Recommended. Dropping the
   adapter from the public surface would be simpler to document.
4. **No WebGPU and no worker rendering in the first version.**
5. **Published name** `@wix/interact-html-in-canvas`, alongside `@wix/interact-canvas`.

## 9. What was built differently

- **The drawable is a wrapper, not the source** (finding 8, and the shrinking). The source keeps its
  width, margins, opacity and transform.
- **A spacer takes the source's place** in the page, and the canvas lies over it. Only the source
  takes the pointer.
- **One clock**: everything is drawn in `paint`, for WebGL as for 2D (finding 3).
- **`bulge` has no geometry of its own** (finding 9).
- **`fit` is a field of `$htmlInCanvas`**, not a param. `source`, `interactive` and `fit` reach the
  adapter as plain params, so plain `$canvas` can set them too.
- **No support for `layoutsubtree`** (Chromium 147 to 156 behind a flag). There was no such browser
  to test with, and the API had another shape. Detection is `canvas.content === "drawable"`.
- **kampos uses the direct route.** The bridge canvas was not needed.

- **`inert` does not hide the HTML from assistive technology** inside a canvas, in Chrome 158.

Not done:

- **The agent package** (step 8). `ani-mate-agent-public` has no canvas support to extend: it
  registers no plugins, does not bundle `@wix/interact-canvas`, and its `@wix/interact-validate`
  0.3.0 does not read plugin schemas. `$htmlInCanvas` needs `$canvas` there first.
- A three.js demo, and evals for the skill.
- An adapter unit test with a stub canvas. The browser tests cover it, but `pnpm check` skips them.
