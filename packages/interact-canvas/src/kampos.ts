import type { CanvasEffect, SceneValues } from './types';

type KamposEffectInstance = Record<string, unknown>;

type KamposEffectFactory = (...params: never[]) => KamposEffectInstance;

type KamposEffectCall = (params: Record<string, unknown>) => KamposEffectInstance;

type KamposMedia = HTMLImageElement | HTMLVideoElement;

type KamposInstance = {
  setSource(source: { media: KamposMedia; width: number; height: number }): void;
  draw(): void;
  destroy(): void;
};

export type KamposModule = {
  Kampos: new (config: {
    target: HTMLCanvasElement;
    effects: KamposEffectInstance[];
    noSource?: boolean;
  }) => KamposInstance;
  effects: Record<string, KamposEffectFactory>;
  utilities?: Record<string, KamposEffectFactory>;
  noise: Record<string, string>;
};

export type KamposEffectStep = {
  name: string;
  id?: string;
  params?: Record<string, unknown>;
};

export type KamposSceneDefinition = {
  effects: KamposEffectStep[];
  bindings?: Record<string, string>;
};

const KAMPOS_CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  preserveDrawingBuffer: false,
  antialias: false,
  depth: false,
  stencil: false,
};

const resolveParams = (
  kampos: KamposModule,
  factory: KamposEffectFactory,
  params: Record<string, unknown> = {},
) =>
  Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      if (typeof value !== 'string') {
        return [key, value];
      }
      return [
        key,
        key === 'noise'
          ? kampos.noise[value]
          : ((factory as unknown as Record<string, unknown>)[value.toUpperCase()] ?? value),
      ];
    }),
  );

const loadMedia = async (media: KamposMedia) => {
  if (media instanceof HTMLVideoElement) {
    if (media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await new Promise((resolve) => media.addEventListener('loadeddata', resolve, { once: true }));
    }
    return;
  }
  await media.decode();
};

const createKamposEffect = (
  kampos: KamposModule,
  { effects, bindings = {} }: KamposSceneDefinition,
): CanvasEffect<'webgl'> => ({
  type: 'webgl',
  attributes: KAMPOS_CONTEXT_ATTRIBUTES,
  async setup(gl, { params, root }) {
    const canvas = gl.canvas as HTMLCanvasElement;
    const media = params.source ? root.querySelector<KamposMedia>(params.source as string) : null;
    if (media) {
      await loadMedia(media);
    }

    const instances = new Map(
      effects.map(({ name, id = name, params: effectParams }) => {
        const factory = kampos.effects[name] ?? kampos.utilities?.[name];
        return [id, (factory as KamposEffectCall)(resolveParams(kampos, factory, effectParams))];
      }),
    );
    const instance = new kampos.Kampos({
      target: canvas,
      effects: [...instances.values()],
      noSource: !media,
    });
    if (media) {
      instance.setSource({ media, width: canvas.width, height: canvas.height });
    }

    const setters = Object.entries(bindings).map(([name, path]) => {
      const [id, property, axis] = path.split('.');
      const target = instances.get(id)!;
      return [
        name,
        (value: number) => (target[property] = axis ? { [axis]: value } : value),
      ] as const;
    });

    return {
      render(values: SceneValues) {
        setters.forEach(([name, set]) => name in values && set(values[name]));
        instance.draw();
      },
      destroy() {
        instance.destroy();
      },
    };
  },
});

export const createKamposEffects = (
  kampos: KamposModule,
  definitions: Record<string, KamposSceneDefinition>,
): Record<string, CanvasEffect<'webgl'>> =>
  Object.fromEntries(
    Object.entries(definitions).map(([name, definition]) => [
      name,
      createKamposEffect(kampos, definition),
    ]),
  );
