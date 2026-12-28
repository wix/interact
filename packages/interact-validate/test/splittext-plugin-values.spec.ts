import { describe, expect, it } from 'vitest';
import { Interact } from '@wix/interact';
import { splitTextPlugin, splitTextPluginSchema } from '@wix/splittext/plugin';
import { validateInteractConfig } from '../src';

// `$splitText` values against the schema `@wix/splittext/plugin` ships with its plugin.
Interact.use('splitText', splitTextPlugin);

const configWith = ($splitText: unknown) => ({
  interactions: [
    {
      key: 'title',
      trigger: 'viewEnter',
      $splitText,
      effects: [
        {
          selector: '.word',
          keyframeEffect: { name: 'rise', keyframes: [{ opacity: 0 }] },
          duration: 400,
          fill: 'backwards',
        },
      ],
    },
  ],
});

const pluginIssues = ($splitText: unknown) =>
  validateInteractConfig(configWith($splitText)).errors.filter((e) => e.code.startsWith('PLUGIN_'));

describe('$splitText values', () => {
  it('is registered with the schema the plugin carries', () => {
    expect(Interact.getPluginSchema('splitText')).toBe(splitTextPluginSchema);
  });

  it.each([
    ['a single type', { container: 'h1', type: 'words' }],
    ['a nested split', { container: 'h1', type: ['words', 'chars'], nested: 'flatten' }],
    ['per-type classes', { container: 'h1', type: 'chars', wrapperClass: { chars: 'c' } }],
    ['global styles', { container: 'h1', wrapperStyle: { display: 'inline-block', opacity: 0 } }],
    ['per-type styles', { container: 'h1', wrapperStyle: { words: { display: 'inline-block' } } }],
    ['global attributes', { container: 'h1', wrapperAttrs: { 'data-x': '1' } }],
    ['a nested depth', { container: 'h1', nested: 2, ignore: 'sup, sub' }],
    [
      'every other option',
      {
        container: 'h1',
        hideUntilReady: true,
        contentAttribute: 'attribute-only',
        aria: 'none',
        preserveText: false,
        autoSplit: true,
        partIndexing: false,
        wordGlue: 'none',
        onSplit: () => {},
      },
    ],
  ])('accepts %s', (_, value) => {
    expect(pluginIssues(value)).toEqual([]);
  });

  it.each([
    ['a missing container', { type: 'words' }, ['container']],
    ['an unknown split type', { container: 'h1', type: 'letters' }, ['type']],
    ['an unknown type in a list', { container: 'h1', type: ['words', 'letters'] }, ['type', 1]],
    ['an empty type list', { container: 'h1', type: [] }, ['type']],
    ['a negative nested depth', { container: 'h1', nested: -1 }, ['nested']],
    [
      'a non-string class',
      { container: 'h1', wrapperClass: { chars: 1 } },
      ['wrapperClass', 'chars'],
    ],
    ['a bad enum', { container: 'h1', aria: 'hidden' }, ['aria']],
  ])('errors on %s', (_, value, path) => {
    expect(validateInteractConfig(configWith(value)).valid).toBe(false);
    expect(pluginIssues(value)).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_INVALID_VALUE',
        path: ['interactions', 0, '$splitText', ...path],
      }),
    ]);
  });

  it('warns on a misspelled option', () => {
    expect(pluginIssues({ container: 'h1', wrapperClas: 'x' })).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_UNKNOWN_PROPERTY',
        path: ['interactions', 0, '$splitText', 'wrapperClas'],
      }),
    ]);
  });
});
