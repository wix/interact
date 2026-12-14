import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextManager } from '../src';
import type { ContextType, Scene } from '../src';

class FakeWebGLContext {
  lost = false;

  constructor(readonly canvas: HTMLCanvasElement) {}

  isContextLost() {
    return this.lost;
  }

  getExtension(name: string) {
    return name === 'WEBGL_lose_context' && !this.lost ? { loseContext: () => this.lose() } : null;
  }

  lose() {
    this.lost = true;
    setTimeout(() => this.canvas.dispatchEvent(new Event('webglcontextlost')));
  }
}

class Fake2DContext {
  constructor(readonly canvas: HTMLCanvasElement) {}
}

const contexts = new Map<HTMLCanvasElement, FakeWebGLContext | Fake2DContext>();

const liveWebGLCount = () =>
  [...contexts.values()].filter((c) => c instanceof FakeWebGLContext && !c.lost).length;

const createScene = <T extends ContextType = 'webgl'>(overrides: Partial<Scene<T>> = {}) => {
  const canvases: HTMLCanvasElement[] = [];
  const cleanup = vi.fn();
  const setup = vi.fn(() => cleanup);
  const createCanvas = vi.fn(() => {
    const canvas = document.createElement('canvas');
    canvases.push(canvas);
    return canvas;
  });
  const scene = { type: 'webgl', createCanvas, setup, ...overrides } as Scene<T>;
  const context = (index = canvases.length - 1) =>
    contexts.get(canvases[index]) as FakeWebGLContext;
  return { scene, canvases, setup, cleanup, context };
};

const flush = () => vi.runAllTimersAsync();

describe('ContextManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      type: string,
    ) {
      if (!contexts.has(this)) {
        contexts.set(this, type === '2d' ? new Fake2DContext(this) : new FakeWebGLContext(this));
      }
      return contexts.get(this) as never;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    contexts.clear();
  });

  it('creates a canvas context and sets up the scene once it should be ready', async () => {
    const manager = new ContextManager();
    const { scene, setup, context } = createScene();
    manager.register('a', scene);

    expect(manager.getCurrentState('a')).toBeUndefined();

    manager.setShouldState('a', 'ready');
    expect(manager.getCurrentState('a')).toBe('created');

    await flush();
    expect(setup).toHaveBeenCalledWith(context());
    expect(manager.getCurrentState('a')).toBe('ready');
  });

  it('sets up 2d scenes with a 2d context', async () => {
    const manager = new ContextManager();
    const { scene, setup, canvases } = createScene<'2d'>({ type: '2d' });
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    expect(setup).toHaveBeenCalledWith(contexts.get(canvases[0]));
    expect(contexts.get(canvases[0])).toBeInstanceOf(Fake2DContext);
    expect(manager.getCurrentState('a')).toBe('ready');
  });

  it('drops the context as soon as the scene should be inactive', async () => {
    const manager = new ContextManager();
    const { scene, cleanup, context } = createScene();
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    manager.setShouldState('a', 'inactive');

    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(context().lost).toBe(true);
    expect(manager.getCurrentState('a')).toBe('inactive');
  });

  it('sets the scene up on a new canvas whenever it gets a context again', async () => {
    const manager = new ContextManager({ maxFailures: 1 });
    const { scene, setup, canvases, context } = createScene();
    manager.register('a', scene);

    for (let i = 0; i < 3; i++) {
      manager.setShouldState('a', 'ready');
      await flush();
      manager.setShouldState('a', 'inactive');
    }
    manager.setShouldState('a', 'ready');
    await flush();

    expect(canvases).toHaveLength(4);
    expect(new Set(canvases).size).toBe(4);
    expect(setup).toHaveBeenCalledTimes(4);
    expect(setup).toHaveBeenLastCalledWith(context(3));
    expect([0, 1, 2].map((i) => context(i).lost)).toEqual([true, true, true]);
    expect(manager.getCurrentState('a')).toBe('ready');
  });

  it('never keeps more than maxContexts contexts alive', async () => {
    const manager = new ContextManager({ maxContexts: 2 });
    ['a', 'b', 'c', 'd'].forEach((id) => {
      manager.register(id, createScene().scene);
      manager.setShouldState(id, 'ready');
    });
    await flush();

    expect(liveWebGLCount()).toBe(2);
    expect(['a', 'b', 'c', 'd'].map((id) => manager.getCurrentState(id))).toEqual([
      'ready',
      'ready',
      undefined,
      undefined,
    ]);
  });

  it('gives the slot of a ready scene to a scene that should be running', async () => {
    const manager = new ContextManager({ maxContexts: 2 });
    const a = createScene();
    ['a', 'b', 'c'].forEach((id) => {
      manager.register(id, id === 'a' ? a.scene : createScene().scene);
      manager.setShouldState(id, 'ready');
    });
    manager.setShouldState('b', 'running');
    await flush();

    manager.setShouldState('c', 'running');
    await flush();

    expect(a.cleanup).toHaveBeenCalledTimes(1);
    expect(manager.getCurrentState('a')).toBe('inactive');
    expect(manager.getCurrentState('b')).toBe('ready');
    expect(manager.getCurrentState('c')).toBe('ready');
    expect(liveWebGLCount()).toBe(2);
  });

  it('keeps a live context over later scenes with the same should state', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    manager.register('later', createScene().scene);
    manager.register('background', createScene().scene);
    manager.setShouldState('background', 'running');
    await flush();
    manager.setCurrentState('background', 'running');

    manager.setShouldState('later', 'running');
    await flush();

    expect(manager.getCurrentState('background')).toBe('running');
    expect(manager.getCurrentState('later')).toBeUndefined();
  });

  it('serves waiting scenes with the same should state in registration order', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    manager.register('occupant', createScene().scene);
    manager.register('first', createScene().scene);
    manager.register('second', createScene().scene);
    manager.setShouldState('occupant', 'running');
    manager.setShouldState('second', 'ready');
    manager.setShouldState('first', 'ready');
    await flush();

    manager.setShouldState('occupant', 'inactive');
    await flush();

    expect(manager.getCurrentState('first')).toBe('ready');
    expect(manager.getCurrentState('second')).toBeUndefined();
  });

  it('hands the slot to the next scene in line when a scene is unregistered', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    const a = createScene();
    manager.register('a', a.scene);
    manager.register('b', createScene().scene);
    manager.setShouldState('a', 'ready');
    manager.setShouldState('b', 'ready');
    await flush();

    manager.unregister('a');
    await flush();

    expect(a.cleanup).toHaveBeenCalledTimes(1);
    expect(a.context().lost).toBe(true);
    expect(manager.getCurrentState('a')).toBeUndefined();
    expect(manager.getCurrentState('b')).toBe('ready');
  });

  it('accepts running reports only for scenes that finished setting up', async () => {
    const manager = new ContextManager();
    let finishSetup = () => {};
    const { scene } = createScene({
      setup: () => new Promise<void>((resolve) => (finishSetup = resolve)),
    });
    manager.register('a', scene);
    manager.setShouldState('a', 'running');
    await flush();

    manager.setCurrentState('a', 'running');
    expect(manager.getCurrentState('a')).toBe('created');

    finishSetup();
    await flush();
    manager.setCurrentState('a', 'running');
    expect(manager.getCurrentState('a')).toBe('running');

    manager.setCurrentState('a', 'ready');
    expect(manager.getCurrentState('a')).toBe('ready');
  });

  it('cleans up a setup that finished after its context was dropped', async () => {
    const manager = new ContextManager();
    const cleanup = vi.fn();
    let finishSetup = () => {};
    const { scene } = createScene({
      setup: () => new Promise((resolve) => (finishSetup = () => resolve(cleanup))),
    });
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    manager.setShouldState('a', 'inactive');
    finishSetup();
    await flush();

    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(manager.getCurrentState('a')).toBe('inactive');
  });

  it('retries failed setups on new canvases and gives up after maxFailures', async () => {
    const manager = new ContextManager({ maxContexts: 1, maxFailures: 2 });
    const failing = createScene({
      setup: vi.fn(() => {
        throw new Error('shader failed');
      }),
    });
    manager.register('failing', failing.scene);
    manager.register('next', createScene().scene);
    manager.setShouldState('failing', 'ready');
    manager.setShouldState('next', 'ready');
    await flush();

    expect(failing.scene.setup).toHaveBeenCalledTimes(2);
    expect(failing.canvases).toHaveLength(2);
    expect(failing.context(1).lost).toBe(true);
    expect(manager.getCurrentState('failing')).toBe('lost');
    expect(manager.getCurrentState('next')).toBe('ready');
  });

  it('marks scenes without an available context as lost', async () => {
    const manager = new ContextManager({ maxFailures: 1 });
    const { scene, setup } = createScene();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    expect(setup).not.toHaveBeenCalled();
    expect(manager.getCurrentState('a')).toBe('lost');
  });

  it('revives a context lost by the browser on a new canvas until maxFailures', async () => {
    const manager = new ContextManager({ maxContexts: 1, maxFailures: 2 });
    const a = createScene();
    manager.register('a', a.scene);
    manager.register('b', createScene().scene);
    manager.setShouldState('a', 'ready');
    manager.setShouldState('b', 'ready');
    await flush();

    a.context().lose();
    await flush();

    expect(a.cleanup).toHaveBeenCalledTimes(1);
    expect(a.canvases).toHaveLength(2);
    expect(manager.getCurrentState('a')).toBe('ready');

    a.context().lose();
    await flush();

    expect(manager.getCurrentState('a')).toBe('lost');
    expect(manager.getCurrentState('b')).toBe('ready');
  });
});
