import type { KamposModule, KamposSceneDefinition } from '@wix/interact-canvas/kampos';
import type { HtmlCanvasEffect } from './types';

type EffectInstance = Record<string, unknown>;

/** The public instance, with the scene data kampos keeps on it. */
type KamposInstance = InstanceType<KamposModule['Kampos']> & {
  data: { source: { texture: WebGLTexture } };
};

// The attributes kampos asks for, so that its scenes share pooled contexts with $canvas ones.
const ATTRIBUTES: WebGLContextAttributes = {
  preserveDrawingBuffer: false,
  antialias: false,
  depth: false,
  stencil: false,
};

const resolveParams = (
  kampos: KamposModule,
  factory: KamposModule['effects'][string],
  params: Record<string, unknown> = {},
) => {
  const constants = factory as unknown as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => {
      if (typeof value !== 'string') {
        return [name, value];
      }
      return [
        name,
        name === 'noise' ? kampos.noise[value] : (constants[value.toUpperCase()] ?? value),
      ];
    }),
  );
};

const createEffect = (
  kampos: KamposModule,
  { effects, bindings = {} }: KamposSceneDefinition,
): HtmlCanvasEffect<'webgl'> => ({
  type: 'webgl',
  attributes: ATTRIBUTES,
  setup(_gl, html) {
    const instances = new Map<string, EffectInstance>(
      effects.map(({ name, id = name, params }) => {
        const factory = kampos.effects[name] ?? kampos.utilities?.[name];
        if (!factory) {
          throw new Error(`kampos has no effect "${name}"`);
        }
        const create = factory as (params: unknown) => EffectInstance;
        return [id, create(resolveParams(kampos, factory, params))];
      }),
    );
    const scene = new kampos.Kampos({
      target: html.canvas,
      effects: [...instances.values()],
    }) as KamposInstance;
    // kampos samples its source texture whether or not it has a media to fill it from, so the
    // adapter fills it. `setSource()` is never called: it would resize the canvas.
    html.texture({
      target: scene.data.source.texture,
      premultiply: false,
      flipY: true,
    });

    const setters = Object.entries(bindings).map(([name, path]) => {
      const [id, property, component] = path.split('.');
      const instance = instances.get(id);
      if (!instance) {
        throw new Error(`Binding "${name}" names no effect "${id}"`);
      }
      return [
        name,
        (value: number) => {
          // The setters of kampos keep the components they are not given.
          instance[property] = component ? { [component]: value } : value;
        },
      ] as const;
    });

    return {
      render(values) {
        for (const [name, set] of setters) {
          if (name in values) {
            set(values[name]);
          }
        }
        scene.draw();
      },
      destroy: () => scene.destroy(),
    };
  },
});

/**
 * kampos effects over HTML, for `registerHtmlCanvasEffects()`. Takes the same definitions as
 * `createKamposEffects()` of `@wix/interact-canvas/kampos`.
 */
export const createHtmlKamposEffects = (
  kampos: KamposModule,
  definitions: Record<string, KamposSceneDefinition>,
): Record<string, HtmlCanvasEffect<'webgl'>> =>
  Object.fromEntries(
    Object.entries(definitions).map(([name, definition]) => [
      name,
      createEffect(kampos, definition),
    ]),
  );
