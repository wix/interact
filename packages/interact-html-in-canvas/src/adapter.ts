import type {
  CanvasEffect,
  CanvasEffectSetupOptions,
  ContextType,
  SceneValues,
} from '@wix/interact-canvas';
import { IDENTITY } from './geometry';
import { supportsHtmlInCanvas } from './support';
import type {
  HtmlCanvasEffect,
  HtmlCanvasRenderer,
  HtmlScene,
  HtmlSceneParams,
  TextureOptions,
} from './types';

type WebGLContext = WebGLRenderingContext | WebGL2RenderingContext;

type LiveTexture = Required<Omit<TextureOptions, 'target'>> & {
  texture: WebGLTexture;
  owned: boolean;
  width: number;
  height: number;
};

/** Canvases are pooled by interact-canvas, so one may come back before its last scene let go. */
const teardowns = new WeakMap<HTMLCanvasElement, () => void>();

export const findSource = (root: HTMLElement, selector?: string): HTMLElement | null =>
  selector
    ? root.querySelector<HTMLElement>(selector)
    : (root.firstElementChild as HTMLElement | null);

const ancestors = (node: Node | null): Element[] =>
  node ? [...(node instanceof Element ? [node] : []), ...ancestors(node.parentNode)] : [];

/** Moves without resetting focus, media or CSS animations, where the browser can. */
const move = (parent: Node, node: Node, before: Node | null) => {
  // Chrome scrolls to a focused element when it moves it. Scenes come and go off screen, so that
  // would pull the page back to a form the user has scrolled away from.
  const focused = document.activeElement;
  const offsets = node.contains(focused)
    ? [...new Set([...ancestors(focused), ...ancestors(parent)])].map(
        (element) => [element, element.scrollLeft, element.scrollTop] as const,
      )
    : [];
  try {
    (parent as Element).moveBefore(node, before);
  } catch {
    // One side is out of the document, or the parent has no moveBefore.
    parent.insertBefore(node, before);
  }
  for (const [element, left, top] of offsets) {
    if (element.scrollLeft !== left || element.scrollTop !== top) {
      element.scrollTo({ left, top, behavior: 'instant' });
    }
  }
};

/**
 * Moves the source into the canvas. It goes inside a wrapper, and the wrapper is what gets drawn:
 * a drawable shrinks to fit its content, loses its margins, and is painted without its own
 * opacity and transform. As a child of the wrapper, the source keeps all of that.
 *
 * In the page, a spacer with the source's height and margins takes its place, and the canvas lies
 * over the spacer and its margins. A canvas in the flow would move the source's neighbours,
 * because margins do not collapse through it.
 */
const mount = (
  canvas: HTMLCanvasElement,
  source: HTMLElement,
  { interactive = true, fit = 'content' }: HtmlSceneParams,
) => {
  const marker = document.createComment('html-in-canvas');
  const element = document.createElement('div');
  element.setAttribute('drawable', '');
  element.style.cssText = `position: relative; display: flow-root; width: 100%; ${fit === 'container' ? 'height: 100%;' : ''}`;
  element.inert = !interactive;
  // The margins around the source are inside the canvas, and lie over its neighbours. Only the
  // source itself takes the pointer.
  const inlinePointerEvents = [
    source.style.getPropertyValue('pointer-events'),
    source.style.getPropertyPriority('pointer-events'),
  ] as const;
  const ownPointerEvents = getComputedStyle(source).pointerEvents;
  // Important, so that no rule of the page wins over it while the source is drawn.
  const setPointerEvents = (value: string) =>
    source.style.setProperty('pointer-events', value, 'important');
  setPointerEvents(ownPointerEvents);
  element.style.pointerEvents = 'none';
  canvas.style.pointerEvents = 'none';

  const { marginTop, marginBottom } = getComputedStyle(source);
  const size = `height: ${source.offsetHeight}px; margin: ${marginTop} 0 ${marginBottom}`;

  source.before(marker);
  // With a container of its own, the canvas stays there.
  const inPlace = canvas.parentNode === marker.parentNode;
  let spacer: HTMLElement | undefined;
  if (inPlace && fit === 'container') {
    marker.after(canvas);
  } else {
    spacer = document.createElement('div');
    spacer.style.position = 'relative';
    marker.after(spacer);
  }
  if (inPlace && spacer) {
    spacer.append(canvas);
    canvas.style.position = 'absolute';
    canvas.style.left = '0';
  }
  canvas.setAttribute('content', 'drawable');
  canvas.style.display = 'block';
  canvas.append(element);
  move(element, source, null);
  if (spacer) {
    // Not sooner: with both in the page for a moment, scroll anchoring would move it.
    spacer.style.cssText += size;
  }

  return {
    element,
    /** Chrome keeps hit-testing the old place after `clearElementGeometry()`, for a while. */
    setPointer(on: boolean) {
      const value = on ? ownPointerEvents : 'none';
      if (source.style.pointerEvents !== value) {
        setPointerEvents(value);
      }
    },
    /** Gives the canvas the height of the wrapper. */
    follow(height: number) {
      if (fit === 'container') {
        return;
      }
      canvas.style.height = `${height}px`;
      if (spacer) {
        const top = source.offsetTop;
        const bottom = Math.round(height - top - source.offsetHeight);
        if (inPlace) {
          canvas.style.top = `${-top}px`;
        }
        spacer.style.marginTop = `${top}px`;
        spacer.style.marginBottom = `${bottom}px`;
        spacer.style.height = `${height - top - bottom}px`;
      }
    },
    restore() {
      source.style.setProperty('pointer-events', ...inlinePointerEvents);
      if (!source.getAttribute('style')) {
        source.removeAttribute('style');
      }
      // Without a parent, the page has dropped the place the source came from.
      if (marker.parentNode) {
        move(marker.parentNode, source, marker);
        marker.remove();
      }
      element.remove();
      spacer?.remove();
      canvas.removeAttribute('content');
      for (const name of ['display', 'position', 'left', 'top', 'pointer-events']) {
        canvas.style.removeProperty(name);
      }
      canvas.style.height = '100%';
    },
  };
};

/**
 * Turns HTML-drawing code into an ordinary canvas effect, for `registerCanvasEffects()`. The
 * effect's `params` may carry `source`, `interactive` and `fit`, as in `$htmlInCanvas`.
 */
export const htmlCanvasEffect = <T extends ContextType>(
  effect: HtmlCanvasEffect<T>,
): CanvasEffect<T> => ({
  type: effect.type,
  attributes: effect.attributes,
  setup(context, options) {
    const canvas = context.canvas as HTMLCanvasElement;
    if (!supportsHtmlInCanvas()) {
      canvas.remove();
      return { render() {} };
    }
    teardowns.get(canvas)?.();
    try {
      return setupScene(effect, context, canvas, options);
    } catch (error) {
      // interact-canvas retries a failed setup and drops the error.
      console.error('HTML canvas effect failed to set up', error);
      teardowns.get(canvas)?.();
      throw error;
    }
  },
});

const setupScene = <T extends ContextType>(
  effect: HtmlCanvasEffect<T>,
  context: Parameters<CanvasEffect<T>['setup']>[0],
  canvas: HTMLCanvasElement,
  options: CanvasEffectSetupOptions,
) => {
  const params = options.params as HtmlSceneParams;
  const interactive = params.interactive !== false;
  const source = findSource(options.root, params.source);
  if (!source) {
    throw new Error(`No element matches source "${params.source ?? ''}"`);
  }

  const { element, follow, restore, setPointer } = mount(canvas, source, params);
  const context2d = effect.type === '2d' ? (context as CanvasRenderingContext2D) : null;
  const gl = context2d ? null : (context as WebGLContext);
  const textures: LiveTexture[] = [];
  let renderer: HtmlCanvasRenderer | undefined;
  let values: SceneValues = {};
  let stale = true;
  let placed = false;
  let painting = false;

  const upload = (live: LiveTexture) => {
    if (!gl) {
      return;
    }
    const natural = canvas.getElementImageDefaultSize(element);
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const width = Math.min(limit, Math.ceil(natural.width));
    const height = Math.min(limit, Math.ceil(natural.height));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, live.texture);
    // Set every time: this state outlives the scene that changed it.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, live.flipY);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, live.premultiply);
    if (live.width !== width || live.height !== height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      Object.assign(live, { width, height });
    }
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, element, { width, height });
  };

  const html: HtmlScene = {
    canvas,
    element,
    source,
    size: () => ({
      width: canvas.width,
      height: canvas.height,
      scale: canvas.width / element.offsetWidth || 1,
    }),
    draw(...rect) {
      if (!context2d) {
        throw new Error('draw() needs a 2d effect');
      }
      // A part says nothing about where the whole is, so it leaves the geometry alone.
      const whole = rect.length < 8;
      placed ||= whole;
      context2d.drawElementImage(element, ...(rect.length ? rect : [0, 0]), {
        preserveElementGeometry: !interactive || !whole,
      });
    },
    texture({ target, premultiply = true, flipY = false } = {}) {
      if (!gl) {
        throw new Error('texture() needs a webgl effect');
      }
      const texture = target ?? gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const [name, value] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      ]) {
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      }
      const live = {
        texture,
        premultiply,
        flipY,
        owned: !target,
        width: 0,
        height: 0,
      };
      textures.push(live);
      if (painting) {
        upload(live);
      }
      return texture;
    },
    place(transform) {
      placed = true;
      setPointer(transform !== null);
      if (transform && interactive) {
        canvas.updateElementGeometry(element, { canvasTransform: transform });
      } else {
        canvas.clearElementGeometry(element);
      }
    },
    requestPaint: () => canvas.requestPaint(),
  };

  // Everything is drawn here. `requestPaint()` from an animation frame, which is when a value
  // arrives, fires `paint` in that same frame.
  const paint = (event: CanvasPaintEvent) => {
    if (!renderer || !element.offsetWidth || !element.offsetHeight) {
      return;
    }
    const changed = stale || event.changedElements.includes(element);
    stale = false;
    placed = false;
    painting = true;
    try {
      if (context2d) {
        context2d.reset();
      } else if (gl) {
        if (changed) {
          textures.forEach(upload);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }
      renderer.render(values, { changed });
      if (renderer.geometry) {
        html.place(renderer.geometry(values));
      } else if (!placed) {
        html.place(IDENTITY);
      }
    } finally {
      painting = false;
    }
  };

  // Only the wrapper is observed. Its width follows the canvas and the canvas follows its height;
  // observing the canvas too would make every height change a "ResizeObserver loop" error.
  const observer = new ResizeObserver(([entry]) => {
    if (!canvas.isConnected) {
      // Given up while the effect was loading, so interact-canvas has no cleanup to call yet.
      destroy();
      return;
    }
    const { inlineSize, blockSize } = entry.devicePixelContentBoxSize[0];
    follow(entry.borderBoxSize[0].blockSize);
    canvas.width = inlineSize;
    canvas.height = blockSize;
    stale = true;
    canvas.requestPaint();
  });

  const destroy = () => {
    teardowns.delete(canvas);
    observer.disconnect();
    canvas.removeEventListener('paint', paint);
    try {
      renderer?.destroy?.();
    } finally {
      renderer = undefined;
      for (const { texture, owned } of textures) {
        if (owned) {
          gl?.deleteTexture(texture);
        }
      }
      // The next scene on this context may upload without setting these.
      gl?.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl?.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try {
        canvas.clearElementGeometry(element);
      } catch {
        // Chrome 159 throws once the canvas is out of the document, which is how a scene given up
        // while its effect was loading ends. Its geometry went with it; the HTML still goes back.
      }
      restore();
    }
  };
  teardowns.set(canvas, destroy);

  follow(element.getBoundingClientRect().height);
  observer.observe(element, { box: 'device-pixel-content-box' });
  canvas.addEventListener('paint', paint);

  const start = (ready: HtmlCanvasRenderer) => {
    if (teardowns.get(canvas) !== destroy) {
      // The scene was given up while its effect was loading.
      ready.destroy?.();
      return { render() {} };
    }
    renderer = ready;
    canvas.requestPaint();
    return {
      render(next: SceneValues) {
        values = next;
        canvas.requestPaint();
      },
      destroy() {
        if (teardowns.get(canvas) === destroy) {
          destroy();
        }
      },
    };
  };

  const ready = effect.setup(context, html, options);
  if (!(ready instanceof Promise)) {
    return start(ready);
  }
  return ready.then(start, (error) => {
    console.error('HTML canvas effect failed to set up', error);
    if (teardowns.get(canvas) === destroy) {
      destroy();
    }
    throw error;
  });
};
