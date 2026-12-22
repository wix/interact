import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextManager } from '../src';
import type { ContextType, Scene } from '../src';

class FakeWebGLContext {
  lost = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly type: string,
  ) {}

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

const heldWebGLContexts = () =>
  [...contexts.values()].filter((c) => c instanceof FakeWebGLContext && !c.lost);

const createScene = <T extends ContextType = 'webgl'>(overrides: Partial<Scene<T>> = {}) => {
  const host = document.body.appendChild(document.createElement('div'));
  const mounted: HTMLCanvasElement[] = [];
  const cleanup = vi.fn();
  const setup = vi.fn(() => cleanup);
  const mountCanvas = vi.fn((canvas: HTMLCanvasElement) => {
    mounted.push(canvas);
    host.appendChild(canvas);
  });
  const scene = { type: 'webgl', mountCanvas, setup, ...overrides } as Scene<T>;
  const context = (index = mounted.length - 1) => contexts.get(mounted[index]) as FakeWebGLContext;
  return { scene, host, mounted, setup, cleanup, context };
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
        contexts.set(
          this,
          type === '2d' ? new Fake2DContext(this) : new FakeWebGLContext(this, type),
        );
      }
      return contexts.get(this) as never;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    contexts.clear();
    document.body.innerHTML = '';
  });

  it('mounts a canvas and sets up the scene once it should be ready', async () => {
    const manager = new ContextManager();
    const { scene, host, setup, context } = createScene();
    manager.register('a', scene);

    expect(manager.getCurrentState('a')).toBeUndefined();

    manager.setShouldState('a', 'ready');
    expect(manager.getCurrentState('a')).toBe('created');

    await flush();
    expect(host.querySelector('canvas')).not.toBeNull();
    expect(setup).toHaveBeenCalledWith(context());
    expect(manager.getCurrentState('a')).toBe('ready');
  });

  it('sets up 2d scenes with a 2d context', async () => {
    const manager = new ContextManager();
    const { scene, setup, mounted } = createScene<'2d'>({ type: '2d' });
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    expect(setup).toHaveBeenCalledWith(contexts.get(mounted[0]));
    expect(contexts.get(mounted[0])).toBeInstanceOf(Fake2DContext);
  });

  it('unmounts the canvas as soon as the scene should be inactive and keeps its context', async () => {
    const manager = new ContextManager();
    const { scene, host, cleanup, context } = createScene();
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    manager.setShouldState('a', 'inactive');

    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(host.querySelector('canvas')).toBeNull();
    expect(context().lost).toBe(false);
    expect(manager.getCurrentState('a')).toBe('inactive');
    expect(manager.heldContexts).toBe(1);
  });

  it('reuses a released context for the next scene of the same kind', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    const a = createScene();
    const b = createScene();
    manager.register('a', a.scene);
    manager.register('b', b.scene);
    manager.setShouldState('a', 'ready');
    await flush();

    manager.setShouldState('a', 'inactive');
    manager.setShouldState('b', 'ready');
    await flush();

    expect(b.mounted[0]).toBe(a.mounted[0]);
    expect(b.host.querySelector('canvas')).toBe(a.mounted[0]);
    expect(b.setup).toHaveBeenCalledWith(a.context());
    expect(contexts.size).toBe(1);
  });

  it('replaces a pooled context of another kind when it needs the slot', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    const webgl = createScene();
    const webgl2 = createScene<'webgl2'>({ type: 'webgl2' });
    manager.register('webgl', webgl.scene);
    manager.register('webgl2', webgl2.scene);
    manager.setShouldState('webgl', 'ready');
    await flush();

    manager.setShouldState('webgl', 'inactive');
    manager.setShouldState('webgl2', 'ready');
    await flush();

    expect(webgl.context().lost).toBe(true);
    expect(webgl2.mounted[0]).not.toBe(webgl.mounted[0]);
    expect(heldWebGLContexts()).toHaveLength(1);
    expect(manager.getCurrentState('webgl2')).toBe('ready');
  });

  it('never holds more than maxContexts contexts', async () => {
    const manager = new ContextManager({ maxContexts: 2 });
    const ids = ['a', 'b', 'c', 'd'];
    ids.forEach((id) => manager.register(id, createScene().scene));

    for (const visible of [['a', 'b'], ['c', 'd'], ['a', 'd'], ['b']]) {
      ids.forEach((id) => manager.setShouldState(id, visible.includes(id) ? 'ready' : 'inactive'));
      await flush();
      expect(heldWebGLContexts().length).toBeLessThanOrEqual(2);
      expect(visible.map((id) => manager.getCurrentState(id))).toEqual(visible.map(() => 'ready'));
    }
    expect(contexts.size).toBe(2);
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

  it('hands the context of an unregistered scene to the next scene in line', async () => {
    const manager = new ContextManager({ maxContexts: 1 });
    const a = createScene();
    const b = createScene();
    manager.register('a', a.scene);
    manager.register('b', b.scene);
    manager.setShouldState('a', 'ready');
    manager.setShouldState('b', 'ready');
    await flush();

    manager.unregister('a');
    await flush();

    expect(a.cleanup).toHaveBeenCalledTimes(1);
    expect(a.host.querySelector('canvas')).toBeNull();
    expect(manager.getCurrentState('a')).toBeUndefined();
    expect(manager.getCurrentState('b')).toBe('ready');
    expect(b.mounted[0]).toBe(a.mounted[0]);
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
  });

  it('cleans up a setup that finished after its context was released', async () => {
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

  it('retries failed setups and gives up after maxFailures', async () => {
    const manager = new ContextManager({ maxContexts: 1, maxFailures: 2 });
    const failing = createScene({
      setup: vi.fn(() => {
        throw new Error('shader failed');
      }),
    });
    const next = createScene();
    manager.register('failing', failing.scene);
    manager.register('next', next.scene);
    manager.setShouldState('failing', 'ready');
    manager.setShouldState('next', 'ready');
    await flush();

    expect(failing.scene.setup).toHaveBeenCalledTimes(2);
    expect(manager.getCurrentState('failing')).toBe('lost');
    expect(manager.getCurrentState('next')).toBe('ready');
    expect(next.mounted[0]).toBe(failing.mounted[0]);
  });

  it('counts missing contexts as failures', async () => {
    const manager = new ContextManager({ maxFailures: 1 });
    const { scene, setup } = createScene();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    manager.register('a', scene);
    manager.setShouldState('a', 'ready');
    await flush();

    expect(setup).not.toHaveBeenCalled();
    expect(manager.getCurrentState('a')).toBe('lost');
  });

  it('does not count browser evictions as failures', async () => {
    const manager = new ContextManager({ maxContexts: 3, maxFailures: 1 });
    const a = createScene();
    manager.register('a', a.scene);
    manager.setShouldState('a', 'running');
    await flush();

    for (let i = 0; i < 3; i++) {
      a.context().lose();
      await flush();
    }

    expect(manager.getCurrentState('a')).toBe('ready');
    expect(a.setup).toHaveBeenCalledTimes(4);
    expect(new Set(a.mounted).size).toBe(4);
  });

  it('lowers its context limit when the browser evicts a context it holds', async () => {
    const manager = new ContextManager({ maxContexts: 3 });
    const scenes = ['a', 'b', 'c'].map((id) => {
      const scene = createScene();
      manager.register(id, scene.scene);
      manager.setShouldState(id, id === 'c' ? 'running' : 'ready');
      return scene;
    });
    await flush();

    scenes[0].context().lose();
    await flush();

    expect(manager.contextLimit).toBe(2);
    expect(heldWebGLContexts()).toHaveLength(2);
    expect(manager.getCurrentState('c')).toBe('ready');
    expect(['a', 'b'].map((id) => manager.getCurrentState(id)).sort()).toEqual(['lost', 'ready']);
  });
});
