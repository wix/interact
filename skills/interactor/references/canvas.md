# Canvas & WebGL scenes (@wix/interact-canvas)

Use this when the motion is drawn, not styled: shaders, video effects, particles, 3D. A **scene**
is a canvas on the page. Interact triggers send it **named numbers**; the scene draws from them.
Works with 2D canvas, raw WebGL, three.js, and kampos (through a shipped adapter).

**Do not** reach for canvas when CSS can do it (fades, slides, tilts of DOM elements). Canvas
scenes cost a WebGL context each, and browsers cap those.

To run an effect over **live HTML** instead of media, see `html-in-canvas.md`.

## Contents

1. [Mental model](#mental-model)
2. [Install & wiring](#install--wiring) — the four registration calls and their order
3. [Declaring a scene (`$canvas`)](#declaring-a-scene-canvas)
4. [Value effects](#value-effects) — stops, clocks, scroll, pointer, hover/click, waiting
5. [Canvas effect templates](#canvas-effect-templates) — 2D, raw WebGL, three.js, kampos
6. [Recipes](#recipes) — scroll path with holds, many scenes, one scene driven from everywhere
7. [Contexts budget](#contexts-budget)
8. [Failure modes](#failure-modes)
9. [Checklist](#checklist)

---

## Mental model

```
registerCanvasEffects({ spotlight })        ← drawing code, by name
$canvas: { sceneId: 'card', effect: 'spotlight', container: '.media' }   ← a scene on the page
{ key: 'card', customEffect: { x: { x: [0, 1] } } }                    ← values from a trigger, targeting the scene
```

| Piece             | What it is                                                                               | Where it lives                                      |
| ----------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Canvas effect** | `{ type, attributes?, setup(context, { params, root }) → { render(values), destroy? } }` | Your code; registered with `registerCanvasEffects`  |
| **Scene**         | One instance of a canvas effect, with a unique `sceneId`                                 | `$canvas: { sceneId, effect, … }` on an interaction |
| **Value effect**  | A normal Interact effect that targets the scene, with `customEffect: { name: number[] }` | Any interaction, any trigger, anywhere on the page  |

- Value effects send their values from their target as an `interact:customeffect` DOM event. A
  scene takes the values of effects whose target is its `container`, or an element that contains
  it inside the keyed element that declares the scene (that element included). So a value effect
  **targets its scene**: no `key` on the interaction that declares it, `key: '<scene's keyed
element>'` anywhere else, plus `selector: '<container>'` when one element hosts several scenes.
- They do **not** have to be on the element that holds the canvas: a button `click`, a card
  `hover`, a section `viewEnter` and the page's `pointerMove` can all drive one scene by targeting
  it.
- `render(values)` gets **all** values received so far, merged, at most once per animation frame,
  **only when a value arrives** (plus once after `setup`). Nothing redraws on its own → continuous
  motion needs a [clock](#clocks).
- A value doesn't exist until its effect first runs → every value needs a default in `render` or an
  initial value applied in `setup`.
- Value effects produce **no CSS**. A canvas-only config needs no `generate()` step; a config that
  also has CSS effects follows the normal CSS policy.

---

## Install & wiring

```bash
npm install @wix/interact @wix/interact-canvas @wix/motion-presets
npm install kampos
npm install three && npm install -D @types/three
```

Install `kampos` only for kampos scenes, and `three` with `@types/three` only for three.js scenes.
`@wix/motion-presets` is required whenever a `pointerMove` effect sends values (`CustomMouse`).

Runtime wiring — **all four calls before `Interact.create()`**:

```ts
import { Interact, add } from '@wix/interact';
import { CustomMouse } from '@wix/motion-presets';
import { canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
registerCanvasEffects({ spotlight, world });
Interact.use('canvas', canvasPlugin);
Interact.create(config);
```

- The `CustomMouse` cast is a TypeScript-only workaround (its type doesn't match the parameter); in
  plain JS write `Interact.registerEffects({ CustomMouse })`. Skip it if no `pointerMove` sends values.
- **Any entry point works** — `$canvas` is an ordinary plugin field. Pick the entry point with
  SKILL.md Step 2 as usual. Vanilla: `add(document.querySelector<HTMLElement>('[data-interact-key="hero"]')!)`
  after `create()` (the key argument is optional when the element has `data-interact-key`). `/web`:
  `<interact-element data-interact-key="…">`. React: `<Interaction interactKey="…">`.
- `$canvas` has **no SSR half**: don't pass anything for it to `generate()`'s `plugins` option. A
  canvas-only config (no CSS effects) skips `generate()` and `useFirstChild` entirely; validation
  still applies.
- Add the TypeScript type once, in a `.d.ts` (e.g. `src/interact-canvas.d.ts`) or any module the
  project compiles. With it, `$canvas` and value stops type-check without casting the
  config:

  ```ts
  import type { CanvasSceneConfig } from '@wix/interact-canvas';

  declare module '@wix/interact' {
    interface InteractPluginConfigMap {
      canvas: CanvasSceneConfig;
    }
  }
  ```

- kampos has no types: add `declare module 'kampos';` in a `.d.ts`.
- To change the context limit, use `createCanvasPlugin` **instead of** `canvasPlugin`:

  ```ts
  import { ContextManager, createCanvasPlugin } from '@wix/interact-canvas';

  Interact.use('canvas', createCanvasPlugin(new ContextManager({ maxContexts: 12 })));
  ```

  `ContextManager` takes `{ maxContexts = 8, maxFailures = 3 }` (see [Contexts budget](#contexts-budget)).

---

## Declaring a scene (`$canvas`)

Put the declaration on the **interaction of the element that hosts the canvas**:

```ts
{
  key: 'hero',
  trigger: 'viewEnter',
  $canvas: { sceneId: 'hero', effect: 'ripples', container: '.media', params: { source: 'video' } },
  effects: [{ effectId: 'hero-clock', selector: '.media', triggerType: 'state' }],
}
```

| Field           | Required | Meaning                                                                                                  |
| --------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `sceneId`       | yes      | **Unique per page.** Names the scene, to wait for it and in `contextManager`. For repeats: `card-${id}`. |
| `effect`        | yes      | A name passed to `registerCanvasEffects`. With it the field _declares_; without it the field _waits_.    |
| `container`     | no       | Selector **inside** the keyed element for the canvas' parent; defaults to the keyed element.             |
| `params`        | no       | Arbitrary object, handed to `setup` as `options.params` (kampos reads `params.source`).                  |
| `prepareMargin` | no       | How far outside the viewport a scene gets its context and runs `setup` early. Default `'50%'`.           |

Container CSS (an absolute layer, or any box with a real size) — the canvas is appended to it, sized to it once at mount (`devicePixelRatio`), and
styled `width/height: 100%`:

```css
.media {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.media canvas,
.media video,
.media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
```

- The container must have a size when the scene mounts (an empty `div` with no height gives a 1px
  canvas).
- Put a **fallback** under the canvas — the source `<video>`/`<img>`, a poster, or a CSS background.
  A visible scene that can't get a context shows whatever is beneath it.
- If the canvas layer sits over interactive content, give it `pointer-events: none`.

---

## Value effects

### Stops

```ts
{ key: 'hero', duration: 1200, easing: 'ease-out', fill: 'both', customEffect: { reveal: [0, 1], hue: [120, 0] } }
```

- Each list is spread evenly over the effect's progress, interpolated linearly. `[0, 1, 0]` rises
  then falls; `[42]` is a constant. Lists need at least one number.
- The effect's `easing` shapes its progress, so it shapes every value in it.
- **Always `fill: 'both'`** — without it a value snaps back when the effect ends or leaves its range.
- Works with `viewEnter`, `viewProgress`, `hover`/`interest`, `click`/`activate`, `pointerMove`, with
  the usual `triggerType`, `rangeStart`/`rangeEnd`, `duration`, `delay`.

### One interaction per value effect on a shared target

Inside **one interaction**, effects that share a target **compete: only the last one applies**, and
the others are silently never created. This rule exists for CSS, but applies to value effects too.

**Wrong** — only `fade` ever runs:

```ts
{ key: 'runway', trigger: 'viewProgress', effects: [{ effectId: 'warp' }, { effectId: 'fade' }] }
```

**Right** — same key and trigger, separate interactions:

```ts
{ key: 'runway', trigger: 'viewProgress', effects: [{ effectId: 'warp' }] },
{ key: 'runway', trigger: 'viewProgress', effects: [{ effectId: 'fade' }] },
```

Effects on **different** targets (`selector` / `key` on the effect) don't compete. The validator
does **not** catch this.

### Clocks

Continuous motion (flowing noise, rotating objects, video frames) is a long, linear value effect:

```ts
{
  key: 'hero',
  trigger: 'viewEnter',
  effects: [
    {
      selector: '.media',
      triggerType: 'state',
      duration: 600000,
      easing: 'linear',
      fill: 'both',
      customEffect: { time: [0, 600] },
    },
  ],
}
```

- `time` counts seconds for 10 minutes, then holds. Scale both numbers together for longer clocks.
  Pick the unit the scene expects: `[0, 600]` gives seconds (2D/three.js templates here), but kampos
  `turbulence.time` expects **milliseconds** — use `[0, 600000]` or faster (see the kampos ranges table).
  The name is yours: any value name works (`time`, `shimmer`, `rotation: [0, 36000]`), and one clock
  can carry several values.
- A one-stop list is a constant: a clock can also set a scene's resting values
  (`customEffect: { time: [0, 1200000], dispX: [0.015] }`). Don't send the same name from another
  interaction, or they overwrite each other.
- **Never `duration: Infinity`** (progress stays 0) and never `iterations: Infinity` for a clock.
- `viewEnter` + `triggerType: 'state'` → plays while in view, pauses when fully out.
  `click` + `'state'` → toggles play/pause.
- A `viewEnter` clock may target its own source: value stops can't move the element, so the
  validator's `SAME_ELEMENT_RETRIGGER` doesn't apply to them.
- A paused clock sends nothing; the scene just stops redrawing.
- **Video scenes need a running clock** even if nothing is bound to it (`{ frame: [0, 600] }`),
  because a video texture only advances when the scene redraws.

### Scroll

```ts
{
  key: 'hero',
  trigger: 'viewProgress',
  effects: [
    {
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { dispX: [0.03, 0.12, 0.03] },
    },
  ],
}
```

Normal `viewProgress` rules apply (`overflow: clip` not `hidden` on ancestors, ranges on the effect).
Pick the range by intent: `cover` (from entering to leaving), `contain` (while fully inside — the
range for tall runways), `exit` (as it scrolls away — use this for a hero already at the top of the
page, where `cover` starts halfway), `entry` (as it scrolls in). See `triggers.md`.
For moves with holds between them, see [the recipe](#scroll-path-with-holds).

### Pointer

```ts
{ key: 'card', trigger: 'pointerMove', params: { hitArea: 'self' },
  effects: [{ fill: 'both', customEffect: { x: { spotX: [0, 1] }, y: { spotY: [0, 1] } } }] }

{ key: 'card', trigger: 'pointerMove', params: { hitArea: 'self', axis: 'x' },
  effects: [{ fill: 'both', customEffect: { hue: [-30, 30] } }] }
```

- **Requires `CustomMouse` registered** — otherwise silently nothing.
- Grouped under `x`/`y` → each group follows its axis (don't set `params.axis`; validator warns
  `POINTER_AXIS_IGNORED`). Flat values → follow `params.axis` (default `'y'`).
- `hitArea: 'self'` for one element; `'root'` (also the default) for a whole-page look-around.
- `transitionDuration: 600, transitionEasing: 'easeOut'` on the effect smooths the values.
- No `rangeStart`/`rangeEnd` on `pointerMove`.
- Don't rely on pointer values resetting when the cursor leaves. For something that should show
  only while the cursor is over the element (a spotlight), add a `hover` value effect with
  `triggerType: 'alternate'` (`customEffect: { lit: [0, 1] }`) in its own interaction and multiply by
  it in `render`.

### Hover / click

```ts
{ key: 'card', trigger: 'hover', effects: [{ duration: 400, easing: 'ease-out', fill: 'both', triggerType: 'alternate', customEffect: { glitch: [0, 1] } }] }
```

`alternate` plays forward on enter/click and reverses on leave/next click. A canvas value can't move
the element, so the hit-area-shift rule doesn't apply here.

### Waiting for a scene (`$canvas: { sceneId }`)

A heavy scene (three.js world, video load) takes time to build. To start an entrance only once the
scene exists, put `$canvas` with **only `sceneId`** on that effect (or a whole interaction):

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

Interact holds what carries the field until the scene's first `setup` finishes, then replays a
`viewEnter` entry that happened meanwhile. **Pair it with a hidden start state** in the scene
(`reveal = 0` applied in `setup`), so the scene doesn't pop in before the fade.

Don't put `effect` on this waiting form — that would declare a second scene with the same id.

Which element triggers the wait is up to you: the section the entrance belongs to (`intro` above), or
the scene's own host. For a fixed full-screen scene, the host is always in view, so a `viewEnter`
interaction on its key fires on load.

---

## Canvas effect templates

Rules for every canvas effect:

- Use the context you're given. **Never** call `getContext()` yourself, never lose the context
  (`WEBGL_lose_context`, three.js `renderer.forceContextLoss()`): contexts are pooled and reused.
- Don't assume a clean context — a reused WebGL context carries the previous scene's state. Set
  what you need.
- Free everything in `destroy()` (programs, buffers, textures, geometries, library instances). It
  runs every time the scene gives its context back, which happens often while scrolling.
- The canvas element is pooled too. Undo in `destroy()` whatever the effect did to it (inline
  styles such as `visibility` or `position`, listeners, attributes), or the next scene inherits
  it.
- No own `requestAnimationFrame` loop. Draw in `render`.
- Read every value with a default, or apply initial values in `setup`.
- The canvas is sized once at mount. 2D and raw WebGL effects that must follow resizes set
  `canvas.width/height` from `canvas.parentElement` in a `ResizeObserver` (disconnect it in
  `destroy`). If the container can resize (full-screen scenes), follow it
  with a `ResizeObserver` and cap the pixel ratio.

### 2D canvas

```ts
import type { CanvasEffect } from '@wix/interact-canvas';

export const spotlight: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context, { params }) {
    const color = (params.color as string) ?? '255, 220, 140';
    return {
      render({ spotX = 0.5, spotY = 0.5, time = 0 }) {
        const { width, height } = context.canvas;
        const radius = (Math.min(width, height) / 2) * (1 + 0.1 * Math.sin(time * 1.5));
        context.clearRect(0, 0, width, height);
        const glow = context.createRadialGradient(
          spotX * width,
          spotY * height,
          0,
          spotX * width,
          spotY * height,
          radius,
        );
        glow.addColorStop(0, `rgba(${color}, 0.5)`);
        glow.addColorStop(1, `rgba(${color}, 0)`);
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
      },
    };
  },
};
```

### Raw WebGL

```ts
export const ripple: CanvasEffect<'webgl'> = {
  type: 'webgl',
  setup(gl) {
    const program = linkProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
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
        gl.useProgram(program);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.uniform1f(time, values.time ?? 0);
        gl.uniform1f(strength, values.strength ?? 0);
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

`linkProgram` = your compile/link helper (compile both shaders, check `COMPILE_STATUS`, throw on
failure — a throw counts as a failed setup, and 3 failures disable the scene).

### three.js

three.js needs **`type: 'webgl2'`** and must be handed the context.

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
    fade.position.z = -0.2;
    fade.renderOrder = 1;
    camera.add(fade);
    scene.add(
      camera,
      new THREE.Mesh(geometry, material),
      new THREE.HemisphereLight(0xffffff, 0x223344, 2),
    );

    const setters: Record<string, (value: number) => void> = {
      reveal: (value) => (fade.material.opacity = 1 - value),
    };
    const applied: SceneValues = { reveal: 0, leg1: 0, leg2: 0 };
    Object.entries(applied).forEach(([name, value]) => setters[name]?.(value));

    const place = () => {
      const travel = applied.leg1 + applied.leg2;
      camera.position.set(Math.sin(travel) * 6, 2, Math.cos(travel) * 6);
      camera.lookAt(0, 0, 0);
    };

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
      place();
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
        place();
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

Must-haves: `new THREE.WebGLRenderer({ canvas, context: gl })` → `renderer.resetState()` →
`renderer.setSize(w, h, false)`; pixel ratio capped; `ResizeObserver` for full-screen scenes;
initial values applied in `setup`; setters called only when a value changed (`render` gets every
value every frame); `dispose()` everything in `destroy`, never `forceContextLoss()`. Heavy builds
(thousands of meshes) belong in `setup` — `setup` may be `async`. The fade-in from black is the
black plane on the camera, opaque until `reveal` arrives.

Install `three` and `@types/three`.

### kampos

**Don't hand-roll a kampos adapter.** `@wix/interact-canvas/kampos` ships `createKamposEffects`.
A scene is data: the kampos effect chain plus `bindings` from value names to effect properties.

```ts
import * as kampos from 'kampos';
import { registerCanvasEffects } from '@wix/interact-canvas';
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
        { name: 'hueSaturation' },
      ],
      bindings: {
        time: 'turbulence.time',
        dispX: 'displacement.scale.x',
        dispY: 'displacement.scale.y',
        hue: 'hueSaturation.hue',
      },
    },
    glitch: {
      effects: [{ name: 'channelSplit' }],
      bindings: { redX: 'channelSplit.red.x', blueX: 'channelSplit.blue.x' },
    },
    noise: {
      effects: [
        {
          name: 'turbulence',
          params: {
            noise: 'simplex',
            frequency: { x: 0.01, y: 0.01 },
            octaves: 3,
            isFractal: true,
          },
        },
      ],
      bindings: { time: 'turbulence.time' },
    },
  }),
);
```

- `effects`: kampos effect/utility steps `{ name, id?, params? }`, in chain order. `id` defaults to
  `name`; set it when one effect appears twice. Known-good names: `turbulence`, `displacement`,
  `hueSaturation`, `channelSplit`, `kaleidoscope`.
- String params resolve automatically: `noise: 'simplex'` → `kampos.noise.simplex`; other strings →
  the upper-cased constant on the factory (`input: 'turbulence'` → `displacement.TURBULENCE`).
- `bindings`: `valueName: '<id>.<property>'` or `'<id>.<property>.<axis>'`. **Every value name the
  config sends must be bound**, or it's ignored (it still triggers a redraw — that's how a `frame`
  clock keeps video moving). A bound value that hasn't been sent yet leaves the kampos effect at its
  own default. kampos defaults: `displacement.scale` **0 (no visible displacement)**, `channelSplit`
  offsets 0, `hueSaturation` hue 0 and saturation 1. So **turbulence + displacement shows nothing
  until a nonzero scale is sent**: give it a resting scale, either as the first/last stop of the
  effect that owns `dispX`/`dispY` (`[0.03, 0.12, 0.03]`) or as a constant on the clock
  (`dispX: [0.03]`) when no other effect writes that name.

Value ranges that work (from the package's examples):

| Binding                                 | Unit / useful range                                  | Example stops                                           |
| --------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| `turbulence.time`                       | **milliseconds** — the noise moves with real-time ms | clock `time: [0, 1200000]` over `duration: 600000` (2×) |
| `displacement.scale.x` / `.y`           | 0 – 0.2 (fraction of the frame)                      | swell `[0.03, 0.12, 0.03]`; resting `[0.03]`            |
| `hueSaturation.hue`                     | degrees, -180 – 180                                  | `[-180, 180]` on scroll; `[-30, 30]` subtle             |
| `hueSaturation.saturation`              | 0 (grey) – 1 (unchanged) and above                   | entrance `[0, 1]`                                       |
| `channelSplit.red.x` / `.blue.x` (`.y`) | ±0.01 – ±0.03                                        | glitch `redX: [0, 0.025]`, `blueX: [0, -0.025]`         |
| `kaleidoscope.rotation`                 | degrees                                              | clock `rotation: [0, 36000]` over 600000 ms             |

A turbulence clock with `time: [0, 600]` (seconds-style) moves 1000× too slowly and looks frozen.

- `turbulence` + `displacement` with `output: ''` on turbulence = displaced media; without
  `output: ''` turbulence draws the noise itself (use that for pure noise with no source).
- Media: `$canvas.params.source` is a selector inside the keyed element for the `<video>`/`<img>`.
  `setup` waits for `loadeddata` / `decode()`. No `source` → kampos runs without media.
- All kampos scenes use `webgl` with the same attributes, so their contexts are interchangeable.
- Custom kampos-style effects can be merged in: `createKamposEffects({ ...kampos, effects: { ...kampos.effects, myEffect } }, scenes)`.

Media markup and rules:

```html
<header class="hero" data-interact-key="hero">
  <div class="media">
    <video
      src="https://cdn.example.com/surf.mp4"
      crossorigin="anonymous"
      muted
      loop
      autoplay
      playsinline
    ></video>
  </div>
  <div class="hero__copy">…</div>
</header>
```

- Cross-origin media needs CORS headers **and** `crossorigin="anonymous"` (in JS, set
  `video.crossOrigin = 'anonymous'` **before** `src`). Otherwise WebGL rejects the texture.
- Keep the video/image **visible under the canvas** — it's the fallback when the scene has no
  context.
- Video scenes need a running clock (see [Clocks](#clocks)).
- Safari loads off-screen videos lazily; setup may take ~350 ms after the scene comes near.

---

## Recipes

### Scroll path with holds

A camera/object that travels station → station and **holds still** at each, with eased moves:
**one value effect per move**, each in its **own interaction**, each with its own range, easing and
value name. The scene sums them. With three stations A, B, C the runway (`story`, the tall element
wrapping all sections) splits into five segments: hold, move, hold, move, hold.

```ts
const STATIONS = 3;
const SEGMENTS = STATIONS * 2 - 1;
const at = (segment: number) => ({
  name: 'contain' as const,
  offset: { value: (segment / SEGMENTS) * 100, unit: 'percentage' as const },
});

const legInteractions = Array.from({ length: STATIONS - 1 }, (_, index) => ({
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

In the scene, `travel` is 0 at A, 1 at B and 2 at C:

```ts
const travel = applied.leg1 + applied.leg2;
```

- Holds = gaps between leg ranges. Any length.
- **Separate value names** (`leg1`, `leg2`): with one shared name, a fast scroll updates several legs
  in one frame and the last write wins.
- **Separate interactions**: legs in one interaction compete and only the last runs.
- `fill: 'both'` clamps each leg (0 before, 1 after), so a jump from top to bottom lands exactly.
  In general `fill: 'both'` holds the **first stop before** an effect's range and the **last stop
  after** it.
- The runway's height must match the segment plan (`SEGMENTS` equal blocks); generate the markup
  and the offsets from the same station list.
- **Don't** do it with one value and repeated stops (`[0, 0, 1, 1, 2, 2]`): holds become tied to equal
  spacing, and the effect's easing warps the whole timeline instead of each move.
- Panels: `position: sticky` blocks — arrive during a move, pin at the station, leave during the
  next. Alignment with holds is approximate.
- A `position: fixed` background scene is always "visible" → it holds a context for the whole
  visit (see budget).
- Framing next to side panels: keep per-station framing data next to the station list and switch on
  canvas orientation (landscape vs portrait), not a pixel breakpoint duplicated from CSS.

### One scene, many triggers

```ts
{ key: 'world', trigger: 'viewEnter', $canvas: { sceneId: 'world', effect: 'world', container: '.media' },
  effects: [{ effectId: 'world-clock', selector: '.media', triggerType: 'state' }] },
{ key: 'cta', trigger: 'click', effects: [{ key: 'world', duration: 900, easing: 'ease-in-out', fill: 'both', triggerType: 'alternate', customEffect: { glow: [0, 1] } }] },
{ key: 'feature-card', trigger: 'hover', effects: [{ key: 'world', duration: 1400, easing: 'ease-in-out', fill: 'both', triggerType: 'alternate', customEffect: { rings: [0, 1] } }] },
{ key: 'page', trigger: 'pointerMove', params: { hitArea: 'root' }, effects: [{ key: 'world', fill: 'both', transitionDuration: 600, transitionEasing: 'easeOut', customEffect: { x: { lookX: [-1, 1] }, y: { lookY: [-1, 1] } } }] },
```

All of a scene's values share **one namespace**: name each value after the interaction that owns
it (`glow`, `rings`, `lookX`) so two interactions never write the same name.

### Many scenes (galleries, grids)

One kampos definition carries everything a card shows, so every binding the config sends exists:

```ts
const cardScenes = {
  card: {
    effects: [
      {
        name: 'turbulence',
        params: {
          noise: 'simplex',
          frequency: { x: 0.01, y: 0.01 },
          octaves: 3,
          isFractal: true,
          output: '',
        },
      },
      { name: 'displacement', params: { input: 'turbulence' } },
      { name: 'channelSplit' },
    ],
    bindings: {
      time: 'turbulence.time',
      dispX: 'displacement.scale.x',
      redX: 'channelSplit.red.x',
      blueX: 'channelSplit.blue.x',
    },
  },
};

const config: InteractConfig = {
  interactions: products.flatMap(({ id }) => [
    {
      key: `card-${id}`,
      trigger: 'viewEnter' as const,
      $canvas: {
        sceneId: `card-${id}`,
        effect: 'card',
        container: '.media',
        params: { source: 'img' },
      },
      effects: [
        {
          selector: '.media',
          triggerType: 'state' as const,
          duration: 600000,
          easing: 'linear',
          fill: 'both' as const,
          customEffect: { time: [0, 1200000], dispX: [0.02], dispY: [0.02] },
        },
      ],
    },
    {
      key: `card-${id}`,
      trigger: 'hover' as const,
      effects: [
        {
          duration: 300,
          easing: 'ease-out',
          fill: 'both' as const,
          triggerType: 'alternate' as const,
          customEffect: { redX: [0, 0.02], blueX: [0, -0.02] },
        },
      ],
    },
  ]),
};
```

- **One key and one `sceneId` per card**, derived from the item. `listContainer` doesn't work for
  canvas scenes — each scene needs its own keyed host.
- A card has one canvas, so one scene: put every effect the card shows (noise + glitch) in **one**
  kampos definition, as above.
- Images need `crossorigin="anonymous"` like video.
- Size the grid so **on-screen scenes ≤ the context limit** (see below), or raise the limit. Count
  the cards visible in one viewport at the widest layout (4 columns × 3 rows = 12), plus a row for
  scenes inside `prepareMargin`; for dense grids a smaller `prepareMargin` (`'10%'`) keeps that extra
  row from competing for contexts.
- Validate the runtime-built config (it's dynamic — see `validate.md`).

---

## Contexts budget

- The manager holds at most `maxContexts` contexts (**default 8**), counting scenes that are
  visible (`running`) **and** those within `prepareMargin` (`ready`). Visible wins over ready, then
  earlier-declared wins.
- Scenes far from the viewport release their context into a pool; it's reused by the next scene
  with the **same type and attributes**. Mixing `webgl` (kampos), `webgl2` (three.js) and `2d` splits
  the pool → prefer one type per page.
- **Visible scenes over the limit stay blank** (they show the fallback). With 4 columns × 3 rows
  on screen = 12 > 8. Fix by layout (fewer visible scenes) or raise the limit:
  `createCanvasPlugin(new ContextManager({ maxContexts: 12 }))`. **Never above 16** — Chromium
  evicts the oldest and Safari the least-recently-used context past 16 live WebGL contexts per page.
- A fixed full-screen scene holds one context for the whole visit.
- Third-party WebGL on the page lowers what's left; the manager lowers its own limit when the
  browser evicts one of its contexts.
- A scene whose `setup` throws 3 times is disabled until re-declared.

Tell the user about the budget whenever a page has more than ~6 scenes.

---

## Failure modes

All silent unless noted.

| Symptom                                     | Cause → fix                                                                                                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only the last of several value effects runs | Same interaction + same target → they compete. One interaction each (same key/trigger), or distinct targets.                                                |
| Values never reach the scene                | The value effect doesn't target the scene: set `key` to the scene's keyed element (plus `selector` for a container). Not a child of the container.          |
| No canvas at all                            | `Interact.use('canvas', …)` / `registerCanvasEffects` after `create()`; `effect` name not registered; `container` matches nothing (this one logs an error). |
| `pointerMove` does nothing                  | `CustomMouse` not registered.                                                                                                                               |
| Clock frozen                                | `duration: Infinity`. Use 600000 ms linear (`[0, 600]` seconds; kampos turbulence `[0, 1200000]` ms).                                                       |
| Value snaps back                            | Missing `fill: 'both'`.                                                                                                                                     |
| Wrong first frame (visible too early)       | Value not sent yet. Defaults in `render` / initial values in `setup`.                                                                                       |
| Video freezes                               | Nothing sending values. Run a clock.                                                                                                                        |
| Visible scene blank                         | Context limit. Fewer on-screen scenes or higher `maxContexts` (≤16); fallback under the canvas.                                                             |
| Scenes collide                              | Duplicate `sceneId`.                                                                                                                                        |
| WebGL garbage after scrolling back          | Relied on leftover state / didn't free in `destroy`. three.js: `renderer.resetState()`.                                                                     |
| Blurry after resize                         | Canvas sized once. `ResizeObserver` in the effect.                                                                                                          |
| kampos value ignored                        | No `bindings` entry, or wrong `<id>.<property>` path.                                                                                                       |
| Texture refused (console WebGL error)       | Cross-origin media without CORS / `crossorigin="anonymous"`.                                                                                                |
| Scroll scrub looks broken only in Firefox   | Test page in quirks mode — add `<!doctype html>`.                                                                                                           |

`@wix/interact-validate` checks value stops (non-empty number lists, `x`/`y` groups only), and —
with `Interact.use('canvas', canvasPlugin)` run before validating —
each `$canvas` value against `canvasPluginSchema` (required `sceneId`, field types, misspelled
fields, `prepareMargin` px/% format). It does **not** check that `$canvas.effect` is a registered
name, competing effects, `CustomMouse`, or binding names.

---

## Checklist

- [ ] `registerCanvasEffects(…)`, `Interact.registerEffects({ CustomMouse })` (if any pointer values) and `Interact.use('canvas', canvasPlugin)` all run before `Interact.create()`.
- [ ] Every `$canvas.effect` is a registered name; every `sceneId` is unique; every `container` exists inside its keyed element and has a size.
- [ ] Every value effect targets its scene (`key` of the scene's keyed element, plus `selector` for a container) and has `fill: 'both'`.
- [ ] No two value effects on the same target share one interaction.
- [ ] Clocks: finite long duration, linear, `triggerType: 'state'`.
- [ ] Every value the effect reads has a default or initial value; kampos value names all have `bindings`.
- [ ] Canvas effects use the given context, free everything in `destroy`, and never lose the context; three.js calls `resetState()`.
- [ ] Media: `crossorigin="anonymous"` (before `src`), fallback visible under the canvas, a clock on video scenes.
- [ ] On-screen scenes ≤ `maxContexts` (default 8, max 16); one context type where possible; user told about the budget for busy pages.
- [ ] Heavy scene entrances wait with `$canvas: { sceneId }` and start from a hidden value.
- [ ] Config validated (static or dynamic flow); no validator in shipped code.
