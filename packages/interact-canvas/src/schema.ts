/**
 * JSON Schema of the `$canvas` value ({@link CanvasSceneConfig}), carried by the plugins
 * `createCanvasPlugin()` returns (as `schema`), so `@wix/interact-validate` validates `$canvas`
 * fields once the plugin is registered with `Interact.use('canvas', canvasPlugin)`.
 *
 * Plain data, no validator dependency, limited to the keywords `zod`'s `z.fromJSONSchema` converts.
 * It checks the shape only: whether `effect` is a registered canvas effect, whether `container`
 * matches an element and what `params` an effect reads are not described here.
 */

import type { CanvasSceneConfig } from './types';

type JSONSchema = { [keyword: string]: unknown };

/** One to four `<number>px` / `<number>%` values, as `IntersectionObserver`'s `rootMargin` takes. */
const ROOT_MARGIN_PATTERN =
  '^\\s*-?(\\d+\\.?\\d*|\\.\\d+)(px|%)(\\s+-?(\\d+\\.?\\d*|\\.\\d+)(px|%)){0,3}\\s*$';

const properties: Record<keyof CanvasSceneConfig, JSONSchema> = {
  sceneId: {
    type: 'string',
    minLength: 1,
    description:
      'Unique per page. Names the scene; alone (no `effect`), the field waits for that scene to be ready. Value effects drive a scene by targeting its element or `container`.',
  },
  effect: {
    type: 'string',
    minLength: 1,
    description:
      'A canvas effect registered with `registerCanvasEffects()`. With it, the field declares the scene; without it, it waits for the scene.',
  },
  container: {
    type: 'string',
    minLength: 1,
    description:
      "Selector, inside the keyed element, of the canvas' parent. Defaults to the keyed element.",
  },
  params: {
    type: 'object',
    description: "Passed to the effect's `setup` as `options.params` (kampos reads `source`).",
  },
  prepareMargin: {
    type: 'string',
    pattern: ROOT_MARGIN_PATTERN,
    description:
      "Root margin (1-4 px or % values, e.g. '50%' or '200px 0px') within which the scene is prepared before it is visible. Default '50%'.",
  },
};

export const canvasPluginSchema: JSONSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: '$canvas',
  description:
    'Declares a canvas scene (`{ sceneId, effect, container?, params?, prepareMargin? }`), or waits for one (`{ sceneId }`).',
  type: 'object',
  required: ['sceneId'],
  additionalProperties: false,
  properties,
};
