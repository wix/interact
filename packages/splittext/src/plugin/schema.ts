/**
 * JSON Schema of the `$splitText` value ({@link SplitTextPluginConfig}), carried by
 * `splitTextPlugin.schema` so `@wix/interact-validate` can validate `$splitText` fields once the
 * plugin is registered with `Interact.use('splitText', splitTextPlugin)`.
 *
 * Plain data, no validator dependency. It sticks to the keywords `zod`'s `z.fromJSONSchema`
 * converts: no `if`/`then`, and `minItems`/`maxItems` only next to `items`.
 *
 * It does not encode that a multi-type split (an array of 2+ types) cannot use `nested` 'preserve'
 * or a depth: that rule spans two fields, and expressing it with `allOf` would make zod drop the
 * unknown-property check. `splitText()` throws a descriptive error for it at runtime.
 *
 * Function-valued options (`segmenter`, `bidiResolver`, `onSplit`, a predicate `ignore`) cannot be
 * described in JSON Schema; they are declared so they are not reported as unknown, but their
 * values are not checked.
 */

import type { SplitTextPluginConfig } from '../types';

type JSONSchema = { [keyword: string]: unknown };

const SPLIT_TYPES = ['chars', 'words', 'lines', 'sentences'] as const;

const splitType: JSONSchema = { enum: SPLIT_TYPES };

/** A per-type object (`{ chars?, words?, lines?, sentences? }`) of `value`s. */
const perType = (value: JSONSchema): JSONSchema => ({
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(SPLIT_TYPES.map((type) => [type, value])),
});

const cssStyleRecord: JSONSchema = {
  type: 'object',
  additionalProperties: { anyOf: [{ type: 'string' }, { type: 'number' }] },
};

const stringRecord: JSONSchema = {
  type: 'object',
  additionalProperties: { type: 'string' },
};

const notChecked = (description: string): JSONSchema => ({
  description: `${description} Not JSON-serializable; not checked.`,
});

const properties: Record<keyof SplitTextPluginConfig, JSONSchema> = {
  container: {
    type: 'string',
    minLength: 1,
    description: 'Selector, within the element carrying the field, of the element(s) to split.',
  },
  hideUntilReady: {
    type: 'boolean',
    description: 'Hide the container until it is split (pair with `splitTextStyle` in generate()).',
  },
  type: {
    anyOf: [splitType, { type: 'array', minItems: 1, items: splitType }],
    description:
      "A split type, or an array of them for a nested split. An array of two or more types needs `nested` 'flatten' (or no `nested`).",
  },
  wrapperClass: {
    anyOf: [{ type: 'string' }, perType({ type: 'string' })],
    description: 'Class for every wrapper span, or a per-type object of classes.',
  },
  wrapperStyle: {
    anyOf: [perType(cssStyleRecord), cssStyleRecord],
    description:
      'Inline styles (property → string | number) for every wrapper span, or a per-type object of them.',
  },
  wrapperAttrs: {
    anyOf: [perType(stringRecord), stringRecord],
    description: 'Attributes (name → string) for every wrapper span, or a per-type object of them.',
  },
  contentAttribute: { enum: ['none', 'both', 'attribute-only'] },
  aria: { enum: ['auto', 'none'] },
  preserveText: { type: 'boolean' },
  autoSplit: { type: 'boolean' },
  partIndexing: { type: 'boolean' },
  wordGlue: { enum: ['adjacent', 'none'] },
  nested: {
    anyOf: [{ enum: ['flatten', 'preserve'] }, { type: 'integer', minimum: 0 }],
    description:
      "'preserve' (default), 'flatten', or a depth of inline elements to keep. A multi-type split cannot use 'preserve' or a depth.",
  },
  ignore: notChecked('A CSS selector string, or a predicate (node) => boolean, of nodes to skip.'),
  segmenter: notChecked('An Intl.Segmenter instance or constructor.'),
  bidiResolver: notChecked('A function (text) => runs with explicit direction.'),
  onSplit: notChecked('A callback (result) => void run after every split.'),
};

export const splitTextPluginSchema: JSONSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: '$splitText',
  description: 'Config of the `$splitText` Interact plugin (`@wix/splittext/plugin`).',
  type: 'object',
  required: ['container'],
  additionalProperties: false,
  properties,
};
