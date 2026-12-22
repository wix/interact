import { canvasPluginSchema } from '@wix/interact-canvas';

type JSONSchema = { [keyword: string]: unknown };

const canvasProperties = canvasPluginSchema.properties as Record<string, JSONSchema>;

/** JSON Schema of the `$htmlInCanvas` value, read by `@wix/interact-validate`. */
export const htmlInCanvasPluginSchema: JSONSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: '$htmlInCanvas',
  description:
    'Draws an element of the page through a canvas effect (`{ sceneId, effect, source?, … }`), or waits for such a scene (`{ sceneId }`).',
  type: 'object',
  required: ['sceneId'],
  additionalProperties: false,
  properties: {
    sceneId: canvasProperties.sceneId,
    effect: {
      type: 'string',
      minLength: 1,
      description:
        'An effect registered with `registerHtmlCanvasEffects()`. With it, the field declares the scene; without it, it waits for the scene.',
    },
    source: {
      type: 'string',
      minLength: 1,
      description:
        "Selector, inside the keyed element, of the HTML to draw. Defaults to the keyed element's first child.",
    },
    container: {
      type: 'string',
      minLength: 1,
      description:
        "Selector, inside the keyed element, of the canvas' parent. Defaults to the parent of `source`.",
    },
    params: {
      type: 'object',
      description: "Passed to the effect's `setup` as `options.params`.",
    },
    prepareMargin: canvasProperties.prepareMargin,
    interactive: {
      type: 'boolean',
      description:
        '`false` makes the drawn HTML inert, for effects that scramble it. Default true.',
    },
    fit: {
      enum: ['content', 'container'],
      description:
        "Where the canvas' height comes from: the HTML ('content', the default) or the canvas' parent ('container').",
    },
    fallback: {
      enum: ['html', 'hide'],
      description:
        "In browsers without HTML-in-Canvas: leave the HTML as it is ('html', the default) or hide it ('hide').",
    },
  },
};
