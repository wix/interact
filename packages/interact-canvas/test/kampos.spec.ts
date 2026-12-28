import { describe, expect, it, vi } from 'vitest';
import { createKamposEffects, type KamposModule } from '../src/kampos';

const createFakeKampos = () => {
  const instances: {
    config: Record<string, unknown>;
    setSource: unknown;
    draw: unknown;
    destroy: unknown;
  }[] = [];
  const turbulence = Object.assign(
    vi.fn((params) => ({ name: 'turbulence', params, time: 0 })),
    { COLOR: 'color-output' },
  );
  const displacement = Object.assign(
    vi.fn((params) => {
      const scale = { x: 0, y: 0 };
      return {
        name: 'displacement',
        params,
        get scale() {
          return scale;
        },
        set scale(value: { x?: number; y?: number }) {
          Object.assign(scale, value);
        },
      };
    }),
    { TURBULENCE: 'turbulence-input' },
  );
  const kampos = {
    Kampos: vi.fn(function (this: Record<string, unknown>, config: Record<string, unknown>) {
      Object.assign(this, { config, setSource: vi.fn(), draw: vi.fn(), destroy: vi.fn() });
      instances.push(this as never);
    }),
    effects: { turbulence, displacement },
    noise: { simplex: 'simplex-glsl' },
  } as unknown as KamposModule;
  return { kampos, instances, turbulence, displacement };
};

const createContext = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 200;
  return { canvas } as unknown as WebGLRenderingContext;
};

describe('kampos effects', () => {
  const definition = {
    effects: [
      {
        name: 'turbulence',
        params: { noise: 'simplex', output: '', frequency: { x: 0.01, y: 0.01 } },
      },
      { name: 'displacement', params: { input: 'turbulence' } },
    ],
    bindings: {
      time: 'turbulence.time',
      dispX: 'displacement.scale.x',
    },
  };

  it('creates the kampos effects with their named params resolved', async () => {
    const { kampos, turbulence, displacement, instances } = createFakeKampos();
    const { ripple } = createKamposEffects(kampos, { ripple: definition });

    await ripple.setup(createContext(), { params: {}, root: document.body });

    expect(turbulence).toHaveBeenCalledWith({
      noise: 'simplex-glsl',
      output: '',
      frequency: { x: 0.01, y: 0.01 },
    });
    expect(displacement).toHaveBeenCalledWith({ input: 'turbulence-input' });
    expect(instances[0].config).toMatchObject({ noSource: true });
    expect(ripple.attributes).toMatchObject({ preserveDrawingBuffer: false, antialias: false });
  });

  it('applies bound scene values before every draw', async () => {
    const { kampos, instances } = createFakeKampos();
    const { ripple } = createKamposEffects(kampos, { ripple: definition });
    const renderer = await ripple.setup(createContext(), { params: {}, root: document.body });
    const [turbulence, displacement] = instances[0].config.effects as Record<string, any>[];

    renderer.render({ time: 4, dispX: 0.2, unbound: 1 });

    expect(turbulence.time).toBe(4);
    expect(displacement.scale).toEqual({ x: 0.2, y: 0 });
    expect(instances[0].draw).toHaveBeenCalledTimes(1);
  });

  it('waits for its media source and sizes it to the canvas', async () => {
    const { kampos, instances } = createFakeKampos();
    const { ripple } = createKamposEffects(kampos, { ripple: definition });
    const root = document.createElement('div');
    const image = root.appendChild(document.createElement('img'));
    let decoded = () => {};
    image.decode = () => new Promise<void>((resolve) => (decoded = resolve));

    const setup = ripple.setup(createContext(), { params: { source: 'img' }, root });
    await Promise.resolve();
    expect(instances).toHaveLength(0);

    decoded();
    await setup;
    expect(instances[0].config).toMatchObject({ noSource: false });
    expect(instances[0].setSource).toHaveBeenCalledWith({ media: image, width: 300, height: 200 });
  });

  it('destroys the kampos instance with the renderer', async () => {
    const { kampos, instances } = createFakeKampos();
    const { ripple } = createKamposEffects(kampos, { ripple: definition });
    const renderer = await ripple.setup(createContext(), { params: {}, root: document.body });

    renderer.destroy?.();

    expect(instances[0].destroy).toHaveBeenCalledTimes(1);
  });
});
