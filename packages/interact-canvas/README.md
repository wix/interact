# @wix/interact-canvas

Canvas and WebGL scenes driven by [`@wix/interact`](../interact) triggers.

You write a scene once, as a small **canvas effect** that draws from a set of named numbers. The
Interact config then decides when those numbers change: scroll, pointer, hover, click, entering the
viewport, or a running clock. The plugin creates the canvas, gives it a context, renders when a
value changes, and shares a limited number of contexts between all scenes on the page.

It works with any renderer that can draw into a canvas you hand it: plain 2D canvas, raw WebGL,
[three.js](https://threejs.org), and [kampos](https://github.com/wix-incubator/kampos) through a
ready-made adapter.

```ts
Interact.create({
  interactions: [
    {
      key: 'hero',
      trigger: 'viewProgress',
      $canvas: { sceneId: 'hero', effect: 'ripples', container: '.media' },
      effects: [
        {
          rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
          rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
          fill: 'both',
          customEffect: { strength: [0, 1, 0] },
        },
      ],
    },
  ],
});
```

## Contents

- [Install](#install)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Writing a canvas effect](#writing-a-canvas-effect): [2D](#2d-canvas), [WebGL](#raw-webgl),
  [three.js](#threejs), [kampos](#kampos)
- [Sending values](#sending-values): [stops](#value-stops), [pointer](#pointer-values),
  [clocks](#clocks), [scroll paths with holds](#scroll-paths-with-holds),
  [waiting for a scene](#waiting-for-a-scene)
- [Contexts](#contexts)
- [Rules that fail silently](#rules-that-fail-silently)
- [Testing](#testing)
- [API](#api)

## Install

```bash
npm install @wix/interact @wix/interact-canvas @wix/motion-presets
npm install kampos
npm install three && npm install -D @types/three
```

Install `kampos` only for kampos scenes, and `three` with `@types/three` only for three.js scenes.
`@wix/motion-presets` provides `CustomMouse`, which `pointerMove` needs to send values (see
[Pointer values](#pointer-values)). `@wix/interact-canvas` has no runtime dependency on
`@wix/interact`; it plugs into it through `Interact.use()`.

For TypeScript, add the `$canvas` field to Interact's plugin map once in your app:

```ts
import type { CanvasSceneConfig } from '@wix/interact-canvas';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    canvas: CanvasSceneConfig;
  }
}
```

kampos ships no types. Add `declare module 'kampos';` to a `.d.ts` file when you import it.

## Quick start

A 2D spotlight that follows the pointer inside a card.

```html
<article class="card" data-interact-key="card">
  <div class="media"></div>
  <h2>Pro</h2>
</article>
```

```css
.card {
  position: relative;
}

.card .media {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.card .media canvas {
  display: block;
}
```

```ts
import { Interact, add } from '@wix/interact';
import { CustomMouse } from '@wix/motion-presets';
import { canvasPlugin, registerCanvasEffects, type CanvasEffect } from '@wix/interact-canvas';

const spotlight: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context) {
    return {
      render({ x = 0.5, y = 0.5 }) {
        const { width, height } = context.canvas;
        context.clearRect(0, 0, width, height);
        const glow = context.createRadialGradient(
          x * width,
          y * height,
          0,
          x * width,
          y * height,
          width / 2,
        );
        glow.addColorStop(0, 'rgba(255, 220, 140, 0.45)');
        glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
      },
    };
  },
};

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
registerCanvasEffects({ spotlight });
Interact.use('canvas', canvasPlugin);

Interact.create({
  interactions: [
    {
      key: 'card',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: { sceneId: 'card', effect: 'spotlight', container: '.media' },
      effects: [{ fill: 'both', customEffect: { x: { x: [0, 1] }, y: { y: [0, 1] } } }],
    },
  ],
});

add(document.querySelector<HTMLElement>('[data-interact-key="card"]')!, 'card');
```

The `as unknown as …` cast on `CustomMouse` is only for TypeScript: its type doesn't match
`registerEffects`' parameter, but it registers and runs correctly.

## How it works

There are three parts, and they meet at the **scene's element**.

1. **A canvas effect** is the drawing code. It is registered by name with
   `registerCanvasEffects({ name: effect })`. Its `setup` receives a context and returns a renderer
   with `render(values)`.
2. **A scene** is one instance of a canvas effect on the page. You declare it with a `$canvas` field
   on an interaction: `{ sceneId, effect, container?, params? }`. The plugin adds a canvas to the
   `container` (or to the keyed element), sized to it.
3. **Value effects** are ordinary Interact effects that **target the scene's element**, with a
   `customEffect` of value stops, such as `{ time: [0, 600] }`. As the effect plays or scrubs,
   Interact interpolates the stops and dispatches them from the effect's target as an
   `interact:customeffect` event. The scene calls `render(values)` on the next animation frame.

```
  trigger ──► effect { key: 'hero', customEffect: { glow: [0, 1] } }
                 │  interpolated values, as an `interact:customeffect` DOM event on 'hero'
                 ▼
  scene declared by $canvas on 'hero' ── render({ glow: 0.42, … }) ──► canvas
```

A scene receives the values of every effect whose target is its `container`, or an element that
contains the container inside the keyed element that declares it (the keyed element itself
included). So:

- An effect on the interaction that declares the scene reaches it with no `key`: its target is
  already the keyed element. Add `selector: '<container>'` to reach only that scene when the keyed
  element hosts several.
- An effect on any other element reaches it with `key: '<keyed element>'` (plus `selector` for a
  container).

Value effects don't have to be on the element that declares the scene. A button's `click`, a card's
`hover`, a section's `viewEnter` and the page's `pointerMove` can all drive the same scene by
targeting it. This is the main pattern for immersive pages: one scene, with each trigger placed on
the content that motivates it.

### The render model

- `render(values)` receives **all** of the scene's values received so far, merged into one object,
  not only the ones that changed.
- It runs **only when a value arrives**, at most once per animation frame, plus once right after
  `setup`. Nothing redraws the scene on its own. For continuous motion, or to keep video frames
  flowing, run a [clock](#clocks).
- A value doesn't exist until some effect sends it. Read every value with a default, or set initial
  state in `setup`.
- Scene ids are global to the page. Two scenes with the same id collide and the later one replaces
  the earlier one. For repeated components, derive the id from the instance (`card-${id}`).

### When a scene has a canvas

The plugin watches the scene's container with two `IntersectionObserver`s:

| Container is…                                  | Scene should be… | What happens                                           |
| ---------------------------------------------- | ---------------- | ------------------------------------------------------ |
| in the viewport                                | `running`        | holds a context and renders                            |
| within `prepareMargin` of the viewport (`50%`) | `ready`          | holds a context, `setup` has run, ready to show        |
| further away                                   | `inactive`       | its context goes back to the pool, `destroy` is called |

A scene that is visible but has no context (because the [limit](#contexts) is reached) shows
whatever is under the canvas. Keep a fallback there: the source `<video>`/`<img>`, a poster, or a
CSS background.

## Writing a canvas effect

```ts
type CanvasEffect<T extends '2d' | 'webgl' | 'webgl2'> = {
  type: T;
  attributes?: CanvasRenderingContext2DSettings | WebGLContextAttributes;
  setup(
    context,
    options: { params: Record<string, unknown>; root: HTMLElement },
  ):
    | { render(values: Record<string, number>): void; destroy?(): void }
    | Promise<{ render(values: Record<string, number>): void; destroy?(): void }>;
};
```

- **`type` and `attributes`** decide which context the scene gets. Contexts are reused between
  scenes with the same type and attributes, so keep them identical across scenes where you can.
- **`setup(context, { params, root })`** builds everything the scene needs. `params` is
  `$canvas.params`; `root` is the keyed element, for finding media and other DOM. `setup` may be
  async, for example to wait for a video to load. The canvas is `context.canvas`, already in the
  container and sized to it at `devicePixelRatio`.
- **`render(values)`** applies values and draws one frame.
- **`destroy()`** frees what `setup` created. It is called whenever the scene gives its context
  back, which can happen many times as the user scrolls.

Rules for every effect:

- Never call `canvas.getContext()` with other attributes, and never lose the context yourself
  (`WEBGL_lose_context`, three.js `forceContextLoss()`). The context goes back to a pool and the
  next scene of the same type gets it.
- Don't assume a clean context in `setup`. A reused WebGL context still has the previous scene's
  bindings and state. Set what you need explicitly.
- Free everything in `destroy`: programs, buffers, textures, library instances.
- The canvas element goes back to the pool with its context. Undo in `destroy` whatever the effect
  did to it (inline styles such as `visibility` or `position`, listeners, attributes), or the next
  scene that gets the canvas inherits it.
- Don't run your own `requestAnimationFrame` loop. Rendering is driven by values.
- The canvas is sized once, when mounted. If the container can change size, follow it yourself
  (see [three.js](#threejs)).

### 2D canvas

```ts
import type { CanvasEffect } from '@wix/interact-canvas';

export const pulse: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context, { params }) {
    const color = (params.color as string) ?? '#ffd23f';
    return {
      render({ time = 0, x = 0.5, y = 0.5 }) {
        const { width, height } = context.canvas;
        context.fillStyle = '#101018';
        context.fillRect(0, 0, width, height);
        context.fillStyle = color;
        context.beginPath();
        const radius = (Math.min(width, height) / 8) * (1 + 0.15 * Math.sin(time * 2));
        context.arc(x * width, y * height, radius, 0, Math.PI * 2);
        context.fill();
      },
    };
  },
};
```

### Raw WebGL

```ts
export const ripple: CanvasEffect<'webgl'> = {
  type: 'webgl',
  setup(gl, { params }) {
    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    const buffer = gl.createBuffer();
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const time = gl.getUniformLocation(program, 'time');
    const strength = gl.getUniformLocation(program, 'strength');

    return {
      render(values) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.uniform1f(time, values.time ?? 0);
        gl.uniform1f(strength, values.strength ?? 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      destroy() {
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      },
    };
  },
};
```

`createProgram` stands for your usual compile-and-link helper; see
[`examples/effects.ts`](./examples/effects.ts) for a complete one.

### three.js

three.js must use the context the plugin gives it. It needs WebGL2.

```ts
import * as THREE from 'three';
import type { CanvasEffect, SceneValues } from '@wix/interact-canvas';

export const world: CanvasEffect<'webgl2'> = {
  type: 'webgl2',
  attributes: { antialias: true },
  setup(gl) {
    const canvas = gl.canvas as HTMLCanvasElement;
    const host = canvas.parentElement!;
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    renderer.resetState();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0x88aaff, flatShading: true });
    const fade = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false }),
    );
    scene.add(new THREE.Mesh(geometry, material), new THREE.HemisphereLight(0xffffff, 0x223344, 2));
    camera.add(fade);
    fade.position.z = -0.2;
    scene.add(camera);

    const setters: Record<string, (value: number) => void> = {
      reveal: (value) => (fade.material.opacity = 1 - value),
      travel: (value) => camera.position.set(0, 0, 6 - value * 3),
    };
    const applied: SceneValues = { reveal: 0, travel: 0 };
    Object.entries(applied).forEach(([name, value]) => setters[name](value));

    const resize = () => {
      const ratio = Math.min(devicePixelRatio, 1.5);
      renderer.setSize(
        Math.round(host.clientWidth * ratio),
        Math.round(host.clientHeight * ratio),
        false,
      );
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(() => {
      resize();
      renderer.render(scene, camera);
    });
    observer.observe(host);
    resize();

    return {
      render(values) {
        Object.entries(values).forEach(([name, value]) => {
          if (applied[name] !== value) {
            applied[name] = value;
            setters[name]?.(value);
          }
        });
        renderer.render(scene, camera);
      },
      destroy() {
        observer.disconnect();
        geometry.dispose();
        material.dispose();
        fade.geometry.dispose();
        fade.material.dispose();
        renderer.dispose();
      },
    };
  },
};
```

What matters here:

- `new THREE.WebGLRenderer({ canvas, context: gl })`, then `renderer.resetState()`, because the
  context may have been used by another scene.
- `renderer.setSize(width, height, false)`: the `false` leaves the canvas' CSS size alone.
- Cap the pixel ratio. A full-screen scene at 2× or 3× is expensive.
- Apply a starting value for every setter in `setup`, and only call a setter when its value changed
  (`render` receives every value, every frame).
- `renderer.dispose()` in `destroy`, never `forceContextLoss()`.

### kampos

`@wix/interact-canvas/kampos` turns kampos effect chains into canvas effects. You describe each
scene as data, and bind value names to effect properties.

```ts
import * as kampos from 'kampos';
import { canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';
import { createKamposEffects, type KamposModule } from '@wix/interact-canvas/kampos';

registerCanvasEffects(
  createKamposEffects(kampos as KamposModule, {
    ripples: {
      effects: [
        {
          name: 'turbulence',
          params: {
            noise: 'simplex',
            frequency: { x: 0.004, y: 0.004 },
            octaves: 4,
            isFractal: true,
            output: '',
          },
        },
        { name: 'displacement', params: { input: 'turbulence' } },
      ],
      bindings: {
        time: 'turbulence.time',
        dispX: 'displacement.scale.x',
        dispY: 'displacement.scale.y',
      },
    },
    grade: {
      effects: [{ name: 'hueSaturation' }],
      bindings: { hue: 'hueSaturation.hue', saturation: 'hueSaturation.saturation' },
    },
  }),
);
Interact.use('canvas', canvasPlugin);
```

A scene definition is `{ effects, bindings }`:

- **`effects`**: the kampos chain, in order. Each step is `{ name, id?, params? }`. `name` is a
  kampos effect or utility (`turbulence`, `displacement`, `hueSaturation`, `channelSplit`,
  `kaleidoscope`, …). `id` defaults to `name`; set it when the chain uses the same
  effect twice.
- **String params** are resolved for you: `noise: 'simplex'` becomes `kampos.noise.simplex`, and any
  other string is looked up as an upper-cased constant on the effect factory (`input: 'turbulence'`
  becomes `displacement.TURBULENCE`). Other values pass through.
- **`bindings`** map a value name to `'<id>.<property>'` or `'<id>.<property>.<axis>'`. Every value
  name a config sends must have a binding, or it is ignored. Unbound values still cause a redraw.

The scene's media comes from `$canvas.params.source`, a selector inside the keyed element:

```ts
$canvas: { sceneId: 'hero', effect: 'ripples', container: '.media', params: { source: 'video' } }
```

```html
<header data-interact-key="hero">
  <div class="media">
    <video src="surf.mp4" crossorigin="anonymous" muted loop autoplay playsinline></video>
  </div>
</header>
```

```css
.media {
  position: relative;
}

.media video,
.media canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
```

- `setup` waits for the video's `loadeddata` (or the image's `decode()`). In Safari, videos outside
  the viewport load lazily, so setup can take a few hundred milliseconds after the scene comes near.
- Cross-origin media must be served with CORS headers and loaded with `crossorigin="anonymous"`
  (set `crossOrigin` before `src` when you create it in JavaScript). Otherwise WebGL refuses it as a
  texture.
- Keep the video visible beneath the canvas. It is the scene's fallback when it has no context.
- A video only advances when the scene redraws. Run a clock on a video scene, even one bound to
  nothing (`{ frame: [0, 600] }`), or the picture freezes.
- No `source` means kampos runs with `noSource`, for generated effects like pure noise.

Value ranges that work, from the examples:

| Binding                       | Unit / useful range      | Example stops                                      |
| ----------------------------- | ------------------------ | -------------------------------------------------- |
| `turbulence.time`             | **milliseconds**         | clock `time: [0, 1200000]` over `duration: 600000` |
| `displacement.scale.x` / `.y` | 0 – 0.2                  | `[0, 0.12, 0]`                                     |
| `hueSaturation.hue`           | degrees, -180 – 180      | `[-180, 180]`                                      |
| `hueSaturation.saturation`    | 0 (grey) – 1 (unchanged) | `[0, 1]`                                           |
| `channelSplit.red.x` (etc.)   | ±0.01 – ±0.03            | `[0, 0.025]`                                       |
| `kaleidoscope.rotation`       | degrees                  | `[0, 36000]` over 600000 ms                        |

A bound value that hasn't been sent leaves the kampos effect at its own default. `displacement`'s
scale defaults to 0, so turbulence + displacement shows nothing until a nonzero scale is sent: give
it a resting value (`[0.03, 0.12, 0.03]` on the effect that owns it, or `dispX: [0.03]` on a clock).

Your own kampos-style effects work too: merge them into the module's `effects` before calling
`createKamposEffects` (`{ ...kampos, effects: { ...kampos.effects, ascii, trail } }`).

## Sending values

### Value stops

A value effect is a normal Interact effect whose `customEffect` is an object of number lists:

```ts
{ key: 'hero', duration: 1200, easing: 'ease-out', fill: 'both', customEffect: { reveal: [0, 1], hue: [120, 0] } }
```

- Stops are spread evenly over the effect's progress and interpolated linearly. `[0, 1, 0]` rises
  then falls; `[42]` sends a constant.
- The effect's `easing` applies to its progress, so it shapes every value in it.
- Use them with `viewEnter`, `viewProgress`, `hover`/`interest`, `click`/`activate` and
  `pointerMove`, with the usual `triggerType`, `rangeStart`/`rangeEnd`, `duration` and `delay`.
- Always set `fill: 'both'`. Without it a value snaps back when the effect ends or leaves its range.
- A value effect has no CSS, so `generate()` emits nothing for it.

### Pointer values

`pointerMove` sends values only after `CustomMouse` from `@wix/motion-presets` is registered with
`Interact.registerEffects()`. Without it nothing happens and nothing is logged.

Values can follow one axis or both:

```ts
{ key: 'card', trigger: 'pointerMove', params: { hitArea: 'self', axis: 'x' },
  effects: [{ fill: 'both', customEffect: { hue: [-30, 30] } }] }

{ key: 'card', trigger: 'pointerMove', params: { hitArea: 'self' },
  effects: [{ fill: 'both', customEffect: { x: { tiltY: [-20, 20] }, y: { tiltX: [20, -20] } } }] }
```

- Flat values follow `params.axis` (default `'y'`).
- Values grouped under `x` and `y` follow their own axis, and `params.axis` is ignored.
- `transitionDuration` / `transitionEasing` on the effect smooth the pointer values.
- Use `hitArea: 'root'` for a whole-page look-around, `'self'` for a single element.

### Clocks

Continuous motion comes from a long, linear value effect:

```ts
{
  selector: '.media',
  triggerType: 'state',
  duration: 600000,
  easing: 'linear',
  fill: 'both',
  customEffect: { time: [0, 600] },
}
```

- `time` counts seconds for ten minutes, then holds. Scale both numbers together for longer clocks
  (`duration: 1200000`, `time: [0, 1200]`). Use the unit the scene expects: kampos
  `turbulence.time` is in milliseconds (`time: [0, 600000]` or faster).
- The value name is yours, and one clock can carry several values.
- `duration: Infinity` does not work: the effect's progress stays at 0.
- On `viewEnter` with `triggerType: 'state'` the clock plays while the element is in view and pauses
  when it fully leaves. On `click` with `'state'` it toggles.
- A `viewEnter` clock needs a target other than its source, or the validator warns with
  `SAME_ELEMENT_RETRIGGER`. On the element that declares the scene, give the scene a `container`
  and target it with `selector`, as above.
- A paused clock sends nothing, so the scene simply stops redrawing.

### Scroll paths with holds

For a camera or object that moves between stations and holds still at each one, use **one effect
per move**, not one value with repeated stops:

```ts
const STATIONS = 3;
const SEGMENTS = STATIONS * 2 - 1;
const at = (segment: number) => ({
  name: 'contain' as const,
  offset: { value: (segment / SEGMENTS) * 100, unit: 'percentage' as const },
});

const legs = Array.from({ length: STATIONS - 1 }, (_, index) => ({
  key: 'story',
  trigger: 'viewProgress' as const,
  effects: [
    {
      key: 'world',
      rangeStart: at(2 * index + 1),
      rangeEnd: at(2 * index + 2),
      easing: 'ease-in-out',
      fill: 'both' as const,
      customEffect: { [`leg${index + 1}`]: [0, 1] },
    },
  ],
}));
```

- `world` is the keyed element that declares the scene; the legs run on the `story` runway.
- Each move has its own range, easing and value name (`leg1`, `leg2`, …), and the scene adds them
  up: `travel = leg1 + leg2`. Holds are the gaps between ranges, so they can be any length.
- Each leg is in its **own interaction**. Effects in one interaction that share a target compete,
  and only the last one applies (see [rules](#rules-that-fail-silently)).
- `fill: 'both'` clamps each leg to 0 before its range and 1 after, so a fast scroll lands exactly
  on the next station.
- Offsets for a `contain` range are `segment / segmentCount × 100%`. The runway's height has to
  match the plan; generate both from the same station list.
- An effect's own `easing` covers its whole range. On a single `[0, 0, 1, 1, 2, 2]` value, easing
  shifts where the holds fall instead of easing each move.

Content panels that should appear at each station read best as `position: sticky` blocks: a panel
arrives during the move, pins at the station and leaves during the next move. The pinned stretch is
the block height minus the panel height, so it lines up with the hold only approximately.

### Waiting for a scene

A heavy scene can take a while to build. To start an effect only once the scene is ready, put a
`$canvas` field with just the `sceneId` on that effect (or on a whole interaction):

```ts
{
  key: 'intro',
  trigger: 'viewEnter',
  effects: [
    {
      key: 'world',
      duration: 2600,
      easing: 'ease-out',
      fill: 'both',
      customEffect: { reveal: [0, 1] },
      $canvas: { sceneId: 'world' },
    },
  ],
}
```

Interact holds what carries the field until the scene's first `setup` finishes, and replays a
`viewEnter` entry that happened meanwhile. Pair it with a hidden starting state in the effect
(`reveal = 0` applied in `setup`), so the scene doesn't pop in before the fade starts.

The two forms of `$canvas` are deliberately separate:

| Field                                                      | Where                                                | What it does                             |
| ---------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| `{ sceneId, effect, container?, params?, prepareMargin? }` | the interaction on the element that hosts the canvas | declares the scene; never holds anything |
| `{ sceneId }`                                              | any effect or interaction                            | holds it until the scene is ready        |

## Contexts

Browsers cap live WebGL contexts per page and drop the oldest (Chromium) or least recently used
(Safari) when you go past it:

| Browser  | Live WebGL contexts per page   | `loseContext()` frees a slot  |
| -------- | ------------------------------ | ----------------------------- |
| Chromium | 16, evicts the oldest          | immediately                   |
| Safari   | 16, evicts least recently used | only after garbage collection |
| Firefox  | no eviction seen at 40         | immediately                   |

The plugin's context manager stays under that:

- It holds at most `maxContexts` contexts (default **8**), counting scenes that are `running` and
  `ready`. Running scenes win over ready ones, then earlier-registered scenes win.
- Released canvases go to a pool with their contexts and are remounted for the next scene of the
  same type and attributes. It never recreates a context on the same canvas, because lose/restore is
  unreliable across browsers and Safari keeps a lost context's slot until GC.
- If the browser evicts one of its contexts anyway (other WebGL on the page), it lowers its own
  limit to what the browser left it.
- A scene whose `setup` throws `maxFailures` times (default 3) is skipped until it is declared
  again.

Plan pages around it:

- **Visible scenes count.** With 12 scenes on screen and a limit of 8, four show their fallback.
  Lay out so that fewer scenes are visible at once, or raise the limit:

  ```ts
  import { ContextManager, createCanvasPlugin } from '@wix/interact-canvas';

  Interact.use('canvas', createCanvasPlugin(new ContextManager({ maxContexts: 12 })));
  ```

  Stay at or below 16, and lower if the page has other WebGL.

- **A fixed background scene holds a context for the whole visit**, because it is always visible.
  Budget the rest around it.
- **Prefer one context type per page.** Pooled contexts are only reused for the same type and
  attributes, so mixing `webgl` (kampos), `webgl2` (three.js) and `2d` leaves fewer reusable
  contexts.
- `maxContexts` is a ceiling, not a guarantee. Third-party WebGL on the page lowers what is left.

`contextManager` (the default instance) exposes `contextLimit`, `heldContexts`,
`getShouldState(sceneId)` and `getCurrentState(sceneId)` for debugging.

## Rules that fail silently

| Symptom                                             | Cause and fix                                                                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only the last of several value effects runs         | Effects in **one interaction** that share a target compete; the last one whose conditions hold wins. Give each value effect its own interaction (same key and trigger are fine).  |
| A value effect never reaches its scene              | Its target is not the scene's keyed element, its `container`, or an element between them. Target the scene with `key` (and `selector` for a container).                           |
| Nothing renders, no canvas appears                  | `Interact.use('canvas', …)` or `registerCanvasEffects(…)` ran after `Interact.create()`, the `effect` name isn't registered, or `container` matches nothing (logged as an error). |
| `pointerMove` does nothing                          | `CustomMouse` isn't registered with `Interact.registerEffects()`.                                                                                                                 |
| A clock never moves                                 | `duration: Infinity`. Use a long finite duration with a linear easing.                                                                                                            |
| A value snaps back after the effect ends            | Missing `fill: 'both'`.                                                                                                                                                           |
| The first frame is wrong (things visible too early) | The value hasn't been sent yet. Set a starting value for everything in `setup` or as a `render` default.                                                                          |
| A video scene freezes                               | Nothing is sending values. Run a clock on it.                                                                                                                                     |
| A visible scene is blank                            | More scenes want contexts than the limit allows. See [Contexts](#contexts); keep a visible fallback under the canvas.                                                             |
| Two scenes show the same thing, or one is empty     | Two `$canvas` declarations share a `sceneId`.                                                                                                                                     |
| A WebGL scene draws garbage after scrolling back    | It relied on state left from `setup` in a reused context, or `destroy` didn't free resources. Set state explicitly; three.js needs `renderer.resetState()`.                       |
| The scene is blurry or wrong-sized after a resize   | The canvas is sized once, when mounted. Follow resizes in the effect (`ResizeObserver`).                                                                                          |
| A kampos value does nothing                         | The value name has no entry in the scene's `bindings`, or the binding path is wrong.                                                                                              |
| WebGL refuses the video or image                    | Cross-origin media without CORS. Serve it with CORS headers and use `crossorigin="anonymous"`.                                                                                    |

Two names written by two interactions into one scene also overwrite each other silently: all of a
scene's values share one namespace. Name each value after the interaction that owns it.

`@wix/interact-validate` checks value stops, and — once `canvasPlugin` is registered
with `Interact.use('canvas', canvasPlugin)` — each `$canvas` value against `canvasPluginSchema`
(required `sceneId`, field types, misspelled fields, `prepareMargin` format). It does not catch
competing effects, an unregistered `effect` name, or missing `CustomMouse`.

## Testing

- **Values prove the wiring.** Record `interact:customeffect` events (`CUSTOM_EFFECT_EVENT` from
  `@wix/interact`) in an init script, and read scene states from `contextManager`.
- **Pixels prove the effect.** A value check can pass while the effect is invisible (too subtle on
  bright footage). Take one screenshot per scene too.
- **Test in Firefox and Safari**, not only Chromium. Firefox has no `ViewTimeline` and scrubs
  through a fallback; Safari's context eviction differs from Playwright's WebKit, so check
  context-heavy pages in real Safari (`safaridriver`) with an explicit window size, and drive
  scrolling step by step from the test.
- Every test page starts with `<!doctype html>`. In quirks mode Firefox computes scroll progress
  from the wrong height.

## API

### `@wix/interact-canvas`

| Export                           | Description                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `canvasPlugin`                   | The plugin, using the default `contextManager`. Register with `Interact.use('canvas', canvasPlugin)`. |
| `createCanvasPlugin(manager?)`   | A plugin bound to another `ContextManager`.                                                           |
| `registerCanvasEffects(effects)` | Register canvas effects by name, for `$canvas.effect`. Shared by all plugin instances.                |
| `canvasPluginSchema`             | JSON Schema of the `$canvas` value, carried by every plugin as `schema` (read by interact-validate).  |
| `ContextManager`                 | `new ContextManager({ maxContexts = 8, maxFailures = 3 })`.                                           |
| `contextManager`                 | The default manager.                                                                                  |

### `$canvas` (`CanvasSceneConfig`)

| Field           | Type                      | Description                                                                                 |
| --------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| `sceneId`       | `string`                  | Required. Unique per page. Names the scene, for waiting on it and for `contextManager`.     |
| `effect`        | `string`                  | A registered canvas effect name. With it, the field declares a scene; without it, it waits. |
| `container`     | `string`                  | Selector inside the keyed element for the canvas' parent. Defaults to the keyed element.    |
| `params`        | `Record<string, unknown>` | Passed to `setup` as `options.params` (kampos reads `source` from it).                      |
| `prepareMargin` | `string`                  | Root margin for preparing the scene before it is visible. Default `'50%'`.                  |

### Value effect fields (`@wix/interact`)

| Field          | Type                                                             | Description                                                                       |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `key`          | `string`                                                         | The keyed element that declares the scene. Defaults to the interaction's element. |
| `selector`     | `string`                                                         | The scene's `container`, to reach only that scene.                                |
| `customEffect` | `Record<string, number[]>` or `{ x?: Record<…>, y?: Record<…> }` | Value stops; the second form for `pointerMove` only.                              |

### `@wix/interact-canvas/kampos`

| Export                                                      | Description                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `createKamposEffects(kampos, scenes)`                       | Turns `{ name: { effects, bindings } }` into `webgl` canvas effects. |
| `KamposModule`, `KamposSceneDefinition`, `KamposEffectStep` | Types.                                                               |

## Examples

[`examples/`](./examples) has three runnable pages: a scroll journey through one three.js scene,
a landing page with kampos and three.js on every trigger, and a kampos showcase with a live view of
the context manager. [`docs/pain-points.md`](./docs/pain-points.md) records what was hard while
building them.
