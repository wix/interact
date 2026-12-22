// biome-ignore-all lint/suspicious/noExplicitAny: the probes poke at an API TypeScript does not know.
/** The probes behind section 5 of docs/plan.md. Each one builds its own DOM; run with `yarn spike`. */
import { Kampos, effects as kamposEffects } from 'kampos';

const host = document.querySelector<HTMLElement>('#host')!;
const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const build = (
  type: '2d' | 'webgl' | null = '2d',
  html = `<div class="src" id="src"><button>hi</button></div>`,
) => {
  host.innerHTML = html;
  const source = host.firstElementChild as HTMLElement;
  const canvas = document.createElement('canvas') as any;
  // As interact-canvas does: the context exists before the attributes.
  const context = type ? (canvas.getContext(type) as any) : null;
  canvas.style.cssText = 'width:100%;height:100px;display:block';
  canvas.width = 400 * devicePixelRatio;
  canvas.height = 100 * devicePixelRatio;
  host.append(canvas);
  return { source, canvas, context };
};
const adopt = (canvas: any, source: HTMLElement) => {
  canvas.setAttribute('content', 'drawable');
  source.setAttribute('drawable', '');
  // A drawable shrinks to fit (see layoutInside), so the probes give it a width.
  source.style.width = '100%';
  canvas.moveBefore(source, null);
};
/** The source inside a wrapper that is the drawable, as the adapter does. */
const wrap = (canvas: any, source: HTMLElement) => {
  const wrapper = document.createElement('div') as any;
  wrapper.style.cssText = 'display:flow-root;width:100%;box-sizing:border-box';
  wrapper.setAttribute('drawable', '');
  canvas.setAttribute('content', 'drawable');
  canvas.append(wrapper);
  wrapper.moveBefore(source, null);
  return wrapper as HTMLElement;
};
const nextPaint = (canvas: any) =>
  Promise.race([
    new Promise<any>((resolve) => canvas.addEventListener('paint', resolve, { once: true })),
    wait(500).then(() => null),
  ]);
const attempt = (run: () => void) => {
  try {
    run();
    return 'ok';
  } catch (error) {
    return String(error);
  }
};
const px2d = (context: any, x: number, y: number) => [...context.getImageData(x, y, 1, 1).data];
const pxGl = (gl: any, x: number, yFromTop: number) => {
  const out = new Uint8Array(4);
  gl.readPixels(x, gl.drawingBufferHeight - 1 - yFromTop, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
  return [...out];
};

const animate = async (wrapped: boolean) => {
  const { source, canvas, context } = build();
  const drawn = wrapped ? wrap(canvas, source) : source;
  if (!wrapped) adopt(canvas, source);
  await nextPaint(canvas);
  let paints = 0;
  canvas.addEventListener('paint', () => {
    paints++;
    context.reset();
    context.drawElementImage(drawn, 0, 0);
  });
  const count = async (keyframes: Keyframe[], target: Element) => {
    paints = 0;
    let frames = 0;
    let pixel: unknown;
    const animation = target.animate(keyframes, {
      duration: 400,
      fill: 'both',
    });
    while (animation.playState !== 'finished') {
      await frame();
      frames++;
      if (frames === 12) pixel = px2d(context, 300, 5);
    }
    return { paints, frames, pixel };
  };
  const child = source.firstElementChild!;
  return {
    rootOpacity: await count([{ opacity: 0 }, { opacity: 1 }], source),
    rootTransform: await count([{ transform: 'translateY(200px)' }, { transform: 'none' }], source),
    childTransform: await count([{ transform: 'translateY(20px)' }, { transform: 'none' }], child),
    childOpacity: await count([{ opacity: 0 }, { opacity: 1 }], child),
  };
};

const spike = {
  async support() {
    const canvas = document.createElement('canvas') as any;
    canvas.setAttribute('content', 'drawable');
    return {
      content: canvas.content,
      draw: 'drawElementImage' in CanvasRenderingContext2D.prototype,
      tex: 'texElementSubImage2D' in WebGLRenderingContext.prototype,
      tex2: 'texElementSubImage2D' in WebGL2RenderingContext.prototype,
      methods: [
        'requestPaint',
        'updateElementGeometry',
        'clearElementGeometry',
        'getElementTransform',
        'getElementImageDefaultSize',
      ].filter((name) => name in canvas),
      moveBefore: 'moveBefore' in canvas,
    };
  },
  async drawOutsidePaint() {
    const { source, canvas, context } = build();
    adopt(canvas, source);
    const beforeAnyPaint = attempt(() => context.drawElementImage(source, 0, 0));
    const paint = await nextPaint(canvas);
    const inPaint = attempt(() => context.drawElementImage(source, 0, 0));
    const pixel = px2d(context, 300, 5);
    await frame();
    context.reset();
    source.style.background = 'rgb(0, 255, 0)';
    const inRaf = attempt(() => context.drawElementImage(source, 0, 0));
    const rafPixelAfterStyleChange = px2d(context, 300, 5);
    return {
      beforeAnyPaint,
      painted: !!paint,
      changed: paint?.changedElements?.length,
      inPaint,
      pixel,
      inRaf,
      rafPixelAfterStyleChange,
    };
  },
  async requestPaintTiming() {
    const { source, canvas } = build();
    adopt(canvas, source);
    await nextPaint(canvas);
    await wait(50);
    const log: string[] = [];
    canvas.addEventListener('paint', () => log.push('paint'));
    requestAnimationFrame(() => {
      log.push('raf1');
      canvas.requestPaint();
      requestAnimationFrame(() => log.push('raf2'));
    });
    await wait(100);
    return log;
  },
  async moveKeepsState() {
    const { source, canvas } = build(
      '2d',
      `<div class="src spin"><input id="i" value="abc"></div>`,
    );
    const input = source.querySelector('input')!;
    input.focus();
    input.setSelectionRange(1, 2);
    await wait(200);
    const events: string[] = [];
    for (const type of ['blur', 'focus']) {
      input.addEventListener(type, () => events.push(type));
    }
    const animation = source.getAnimations()[0];
    const read = () => ({
      focused: document.activeElement === input,
      selection: [input.selectionStart, input.selectionEnd],
      sameAnimation: source.getAnimations()[0] === animation,
      time: Math.round(Number(animation.currentTime)),
    });
    const before = read();
    adopt(canvas, source);
    await frame();
    await frame();
    const inside = read();
    await wait(100);
    const later = read();
    (host as any).moveBefore(source, canvas);
    source.removeAttribute('drawable');
    canvas.removeAttribute('content');
    await frame();
    await frame();
    return { before, inside, later, out: read(), events };
  },
  async animationPaints() {
    return { bare: await animate(false), wrapped: await animate(true) };
  },
  async pooled() {
    const { source, canvas, context } = build('webgl');
    const gl = context;
    gl.clearColor(0, 1, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    adopt(canvas, source);
    const first = !!(await nextPaint(canvas));
    canvas.before(source);
    source.removeAttribute('drawable');
    canvas.removeAttribute('content');
    canvas.remove();
    await frame();
    host.append(canvas);
    let plainPaints = 0;
    canvas.addEventListener('paint', () => plainPaints++);
    canvas.requestPaint();
    await wait(60);
    adopt(canvas, source);
    const again = !!(await nextPaint(canvas));
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 400, 100, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source);
    return { first, plainPaints, again, error: gl.getError() };
  },
  async webglUpload() {
    const {
      source,
      canvas,
      context: gl,
    } = build('webgl', `<div class="src" style="background:rgba(255,0,0,.5)"></div>`);
    adopt(canvas, source);
    const early = attempt(() => gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source));
    await nextPaint(canvas);
    const size = canvas.getElementImageDefaultSize(source);
    const read = (flip: boolean, premultiply: boolean, outside = false) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
      const [w, h] = [Math.ceil(size.width), Math.ceil(size.height)];
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source);
      const error = gl.getError();
      const buffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const row = (y: number) => {
        const out = new Uint8Array(4);
        gl.readPixels(w >> 1, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return [...out];
      };
      // The blue bar sits at 30..70 css px; row 5 is red in both; use 25% vs 75%.
      const result = {
        error,
        outside,
        first: row(2),
        q1: row(h * 0.4),
        last: row(h * 0.85),
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return result;
    };
    const plain = read(false, false);
    const flipped = read(true, false);
    const premultiplied = read(false, true);
    await frame();
    const inRaf = read(false, true, true);
    return { early, size, plain, flipped, premultiplied, inRaf };
  },
  async geometry() {
    const { source, canvas, context: gl } = build('webgl');
    adopt(canvas, source);
    await nextPaint(canvas);
    const button = source.querySelector('button')!;
    const rect = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height].map(Math.round);
    };
    const hit = () => {
      const [x, y] = rect(button);
      return document.elementFromPoint(x + 4, y + 4)?.tagName;
    };
    const before = { rect: rect(button), hit: hit() };
    canvas.updateElementGeometry(source, {
      canvasTransform: new DOMMatrix([1, 0, 0, 1, 50, 10]),
    });
    await frame();
    const moved = { rect: rect(button), canvas: rect(canvas), hit: hit() };
    canvas.updateElementGeometry(source, { canvasTransform: { a: 2, d: 2 } });
    const init = rect(button);
    canvas.clearElementGeometry(source);
    const cleared = { rect: rect(button), hit: hit() };
    return { before, moved, init, cleared, error: gl.getError() };
  },
  async geometryPaintLoop() {
    const { source, canvas, context } = build();
    adopt(canvas, source);
    let paints = 0;
    canvas.addEventListener('paint', () => {
      paints++;
      context.reset();
      context.drawElementImage(source, 0, 0);
    });
    await wait(300);
    const in2d = paints;
    const gl = build('webgl');
    adopt(gl.canvas, gl.source);
    paints = 0;
    gl.canvas.addEventListener('paint', () => {
      paints++;
      gl.canvas.updateElementGeometry(gl.source, {
        canvasTransform: new DOMMatrix(),
      });
    });
    await wait(300);
    return { in2d, inWebgl: paints };
  },
  async heightFollows() {
    const { source, canvas, context } = build(
      '2d',
      `<div class="src" style="height:auto;margin:30px 0">text</div>`,
    );
    const errors: string[] = [];
    addEventListener('error', (event) => errors.push(event.message));
    adopt(canvas, source);
    let callbacks = 0;
    let paints = 0;
    const observer = new ResizeObserver((entries) => {
      callbacks++;
      for (const entry of entries) {
        if (entry.target === source) {
          canvas.style.height = `${entry.borderBoxSize[0].blockSize}px`;
        } else {
          const box = entry.devicePixelContentBoxSize[0];
          canvas.width = box.inlineSize;
          canvas.height = box.blockSize;
          canvas.requestPaint();
        }
      }
    });
    observer.observe(source, { box: 'border-box' });
    observer.observe(canvas, { box: 'device-pixel-content-box' } as any);
    canvas.addEventListener('paint', () => {
      paints++;
      context.reset();
      context.drawElementImage(source, 0, 0);
    });
    await wait(200);
    const first = {
      callbacks,
      paints,
      css: canvas.style.height,
      grid: canvas.height,
      width: source.offsetWidth,
    };
    source.append(document.createElement('p'), 'more text');
    source.style.paddingBottom = '80px';
    await wait(200);
    host.style.width = '300px';
    await wait(200);
    return {
      first,
      afterwards: {
        callbacks,
        paints,
        css: canvas.style.height,
        grid: [canvas.width, canvas.height],
        width: source.offsetWidth,
      },
      errors,
    };
  },
  async layoutInside() {
    const { source, canvas } = build(
      '2d',
      `<div class="src" style="margin:30px 10px;padding-right:40px">x</div>`,
    );
    const before = [source.offsetWidth, source.offsetHeight];
    adopt(canvas, source);
    await nextPaint(canvas);
    const style = getComputedStyle(source);
    return {
      before,
      inside: [source.offsetWidth, source.offsetHeight],
      display: style.display,
      position: style.position,
      margin: style.margin,
    };
  },
  async widths() {
    const result: Record<string, number> = {};
    for (const width of ['auto', '100%', 'stretch', '-webkit-fill-available']) {
      const { source, canvas } = build();
      adopt(canvas, source);
      source.style.width = width;
      await nextPaint(canvas);
      result[width] = source.offsetWidth;
    }
    return result;
  },
  async wrapperSizing() {
    const { source, canvas, context } = build(
      '2d',
      `<div class="src" style="height:auto;margin:30px 10px">text</div>`,
    );
    const errors: string[] = [];
    addEventListener('error', (event) => errors.push(event.message));
    const wrapper = wrap(canvas, source);
    let callbacks = 0;
    let paints = 0;
    // Only the wrapper is observed: its width follows the canvas, and the canvas follows its height.
    new ResizeObserver(([entry]) => {
      callbacks++;
      const box = (entry as any).devicePixelContentBoxSize[0];
      canvas.style.height = `${entry.borderBoxSize[0].blockSize}px`;
      canvas.width = box.inlineSize;
      canvas.height = box.blockSize;
      canvas.requestPaint();
    }).observe(wrapper, { box: 'device-pixel-content-box' } as any);
    const blank: number[] = [];
    canvas.addEventListener('paint', () => {
      paints++;
      context.reset();
      context.drawElementImage(wrapper, 0, 0);
    });
    const read = () => ({
      callbacks,
      paints,
      css: canvas.style.height,
      grid: [canvas.width, canvas.height],
      source: [source.offsetWidth, source.offsetHeight],
      pixel: px2d(context, 200, 35),
    });
    await wait(100);
    const first = read();
    source.style.paddingBottom = '80px';
    await wait(100);
    const taller = read();
    host.style.width = '300px';
    await wait(100);
    return { first, taller, narrower: read(), blank, errors };
  },
  async overflow() {
    const { source, canvas, context } = build();
    source.style.cssText += 'margin:20px;height:60px;box-shadow:0 0 0 30px rgb(0,255,0)';
    const wrapper = wrap(canvas, source);
    await nextPaint(canvas);
    context.reset();
    context.drawElementImage(wrapper, 40, 0, 320, 100);
    return {
      insideWrapper: px2d(context, 50, 50),
      outsideWrapper: px2d(context, 35, 50),
    };
  },
  async offscreenPaint() {
    const { source, canvas } = build();
    host.style.marginTop = '3000px';
    adopt(canvas, source);
    const first = !!(await nextPaint(canvas));
    canvas.requestPaint();
    return { first, requested: !!(await nextPaint(canvas)) };
  },
  async sameFrameStyle() {
    const { source, canvas, context } = build();
    adopt(canvas, source);
    await nextPaint(canvas);
    await wait(50);
    await frame();
    source.style.background = 'rgb(0, 255, 0)';
    await nextPaint(canvas);
    context.reset();
    context.drawElementImage(source, 0, 0);
    return px2d(context, 300, 5);
  },
  async detachedReturn() {
    const { source, canvas } = build();
    const marker = document.createComment('');
    source.before(marker);
    const wrapper = wrap(canvas, source);
    host.remove();
    const result = attempt(() => (marker.parentNode as any).moveBefore(source, marker));
    canvas.remove();
    const other = attempt(() => (marker.parentNode as any).moveBefore(source, marker));
    document.body.append(host);
    return { result, other, left: wrapper.childNodes.length };
  },
  async inert() {
    const { source, canvas, context } = build();
    const wrapper = wrap(canvas, source);
    wrapper.inert = true;
    await nextPaint(canvas);
    context.drawElementImage(wrapper, 0, 0);
    await frame();
    const { x, y } = source.querySelector('button')!.getBoundingClientRect();
    return {
      pixel: px2d(context, 300, 5),
      hit: document.elementFromPoint(x + 4, y + 4)?.tagName,
    };
  },
  async filter() {
    const { source, canvas, context } = build();
    adopt(canvas, source);
    await nextPaint(canvas);
    context.reset();
    context.filter = 'brightness(0.5)';
    context.globalAlpha = 0.5;
    const result = attempt(() => context.drawElementImage(source, 0, 0));
    return { result, pixel: px2d(context, 300, 5) };
  },
  async sourceRectGeometry() {
    const { source, canvas, context } = build();
    adopt(canvas, source);
    await nextPaint(canvas);
    context.reset();
    context.drawElementImage(source, 0, 0, 400, 50, 0, 0, 400, 50);
    context.drawElementImage(source, 0, 50, 400, 50, 100, 50, 400, 50);
    return canvas.getElementTransform(source).toString();
  },
  async kamposDirect() {
    const { source, canvas, context: gl } = build('webgl');
    adopt(canvas, source);
    await nextPaint(canvas);
    const hue = (kamposEffects as any).hueSaturation();
    const instance = new (Kampos as any)({ target: canvas, effects: [hue] });
    const texture = instance.data.source.texture;
    const { width, height } = canvas.getElementImageDefaultSize(source);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    instance.draw();
    const top = pxGl(gl, 300, 5);
    const bar = pxGl(gl, 300, 60);
    hue.hue = 120;
    instance.draw();
    return { top, bar, hued: pxGl(gl, 300, 5), error: gl.getError() };
  },
};
Object.assign(window, { spike });
