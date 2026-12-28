import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CUSTOM_EFFECT_EVENT } from '@wix/interact';
import { ContextManager, createCanvasPlugin, registerCanvasEffects } from '../src';
import type { CanvasEffect, CanvasEffectRenderer } from '../src';

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets = new Set<Element>();

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {},
  ) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
  }

  static set(target: Element, { near, visible }: { near: boolean; visible: boolean }) {
    FakeIntersectionObserver.instances
      .filter((observer) => observer.targets.has(target))
      .forEach((observer) => {
        const isIntersecting = observer.options.rootMargin ? near : visible;
        observer.callback(
          [{ target, isIntersecting } as IntersectionObserverEntry],
          observer as unknown as IntersectionObserver,
        );
      });
  }
}

class FakeWebGLContext {
  lost = false;

  constructor(readonly canvas: HTMLCanvasElement) {}

  isContextLost() {
    return this.lost;
  }

  getExtension() {
    return { loseContext: () => (this.lost = true) };
  }
}

const NEAR = { near: true, visible: false };
const VISIBLE = { near: true, visible: true };
const FAR = { near: false, visible: false };

const flush = () => vi.runAllTimersAsync();

const sendValues = (target: Element, values: Record<string, number>) =>
  target.dispatchEvent(new CustomEvent(CUSTOM_EFFECT_EVENT, { bubbles: true, detail: { values } }));

describe('canvas plugin', () => {
  let manager: ContextManager;
  let plugin: ReturnType<typeof createCanvasPlugin>;
  let root: HTMLElement;
  let container: HTMLElement;
  let renderer: { render: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let setup: Mock<CanvasEffect['setup']>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now()), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return new FakeWebGLContext(this) as never;
    });

    renderer = { render: vi.fn(), destroy: vi.fn() };
    setup = vi.fn<CanvasEffect['setup']>(async () => renderer as CanvasEffectRenderer);
    registerCanvasEffects({ ripple: { type: 'webgl', setup } });

    manager = new ContextManager();
    plugin = createCanvasPlugin(manager);
    root = document.body.appendChild(document.createElement('div'));
    container = root.appendChild(document.createElement('div'));
    container.className = 'media-container';
  });

  afterEach(() => {
    FakeIntersectionObserver.instances = [];
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const declare = (extra: Record<string, unknown> = {}) =>
    plugin(
      { sceneId: 'swirl', effect: 'ripple', container: '.media-container', ...extra },
      { root },
    ) as () => void;

  it('renders nothing until the container is near the viewport', async () => {
    declare();
    await flush();

    expect(container.querySelector('canvas')).toBeNull();
    expect(setup).not.toHaveBeenCalled();
    expect(manager.getShouldState('swirl')).toBe('inactive');
  });

  it('creates a canvas in the container and sets the effect up once it is near', async () => {
    declare({ params: { frequency: 1.3 } });

    FakeIntersectionObserver.set(container, NEAR);
    await flush();

    const canvas = container.querySelector('canvas')!;
    expect(canvas).not.toBeNull();
    expect(setup).toHaveBeenCalledWith(expect.any(FakeWebGLContext), {
      params: { frequency: 1.3 },
      root,
    });
    expect(setup.mock.calls[0][0].canvas).toBe(canvas);
    expect(manager.getCurrentState('swirl')).toBe('ready');
  });

  it('uses the interaction root when no container is given', async () => {
    declare({ container: undefined });

    FakeIntersectionObserver.set(root, NEAR);
    await flush();

    expect(root.lastElementChild?.tagName).toBe('CANVAS');
  });

  it('sizes the canvas to its container in device pixels', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    Object.defineProperties(container, {
      clientWidth: { value: 100 },
      clientHeight: { value: 50 },
    });
    declare();

    FakeIntersectionObserver.set(container, NEAR);
    await flush();

    const canvas = container.querySelector('canvas')!;
    expect([canvas.width, canvas.height]).toEqual([200, 100]);
  });

  it('follows proximity and visibility with the should state', () => {
    declare();

    FakeIntersectionObserver.set(container, NEAR);
    expect(manager.getShouldState('swirl')).toBe('ready');

    FakeIntersectionObserver.set(container, VISIBLE);
    expect(manager.getShouldState('swirl')).toBe('running');

    FakeIntersectionObserver.set(container, FAR);
    expect(manager.getShouldState('swirl')).toBe('inactive');
  });

  it('renders the latest values of its scene once per frame', async () => {
    declare();
    FakeIntersectionObserver.set(container, VISIBLE);
    await flush();
    renderer.render.mockClear();

    sendValues(container, { time: 1 });
    sendValues(root, { strength: 0.5 });
    await flush();

    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(renderer.render).toHaveBeenCalledWith({ time: 1, strength: 0.5 });
  });

  it('ignores values sent from elements that do not contain its container', async () => {
    declare();
    FakeIntersectionObserver.set(container, VISIBLE);
    await flush();
    renderer.render.mockClear();

    sendValues(root.appendChild(document.createElement('div')), { time: 1 });
    sendValues(container.appendChild(document.createElement('div')), { time: 2 });
    sendValues(document.body.appendChild(document.createElement('div')), { time: 3 });
    sendValues(document.body, { time: 4 });
    await flush();

    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('renders values sent before the scene was set up right after its setup', async () => {
    declare();
    sendValues(container, { time: 2 });

    FakeIntersectionObserver.set(container, NEAR);
    await flush();

    expect(renderer.render).toHaveBeenCalledWith({ time: 2 });
  });

  it('unmounts the scene when it leaves the proximity and sets it up again on return', async () => {
    declare();
    FakeIntersectionObserver.set(container, NEAR);
    await flush();
    const first = container.querySelector('canvas')!;

    FakeIntersectionObserver.set(container, FAR);
    await flush();

    expect(renderer.destroy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('canvas')).toBeNull();
    expect(manager.getCurrentState('swirl')).toBe('inactive');

    FakeIntersectionObserver.set(container, NEAR);
    await flush();

    const canvases = container.querySelectorAll('canvas');
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toBe(first);
    expect(setup).toHaveBeenCalledTimes(2);
    expect(manager.getCurrentState('swirl')).toBe('ready');
  });

  it('holds scene references until the scene is set up', async () => {
    const reference = plugin({ sceneId: 'swirl' }, { root }) as Promise<void>;
    const settled = vi.fn();
    void reference.then(settled);

    declare();
    await flush();
    expect(settled).not.toHaveBeenCalled();

    FakeIntersectionObserver.set(container, NEAR);
    await flush();
    expect(settled).toHaveBeenCalledTimes(1);

    const later = vi.fn();
    void (plugin({ sceneId: 'swirl' }, { root }) as Promise<void>).then(later);
    await flush();
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('removes the canvas and hands its context back to the manager on cleanup', async () => {
    const cleanup = declare();
    FakeIntersectionObserver.set(container, VISIBLE);
    await flush();
    const context = setup.mock.calls[0][0] as unknown as FakeWebGLContext;
    renderer.render.mockClear();

    cleanup();
    sendValues(container, { time: 3 });
    FakeIntersectionObserver.set(container, VISIBLE);
    await flush();

    expect(container.querySelector('canvas')).toBeNull();
    expect(context.lost).toBe(false);
    expect(manager.heldContexts).toBe(1);
    expect(renderer.destroy).toHaveBeenCalledTimes(1);
    expect(renderer.render).not.toHaveBeenCalled();
    expect(manager.getCurrentState('swirl')).toBeUndefined();
  });

  it('waits again for a scene that was cleaned up and declared anew', async () => {
    const cleanup = declare();
    FakeIntersectionObserver.set(container, NEAR);
    await flush();
    cleanup();

    const reference = vi.fn();
    void (plugin({ sceneId: 'swirl' }, { root }) as Promise<void>).then(reference);
    declare();
    await flush();
    expect(reference).not.toHaveBeenCalled();

    FakeIntersectionObserver.set(container, NEAR);
    await flush();
    expect(reference).toHaveBeenCalledTimes(1);
  });

  it('ignores scenes of unregistered effects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const cleanup = plugin({ sceneId: 'unknown', effect: 'missing' }, { root });
    FakeIntersectionObserver.set(root, NEAR);
    await flush();

    expect(cleanup).toBeUndefined();
    expect(root.querySelector('canvas')).toBeNull();
    expect(error).toHaveBeenCalled();
  });
});
