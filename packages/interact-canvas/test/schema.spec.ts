import { describe, expect, it } from 'vitest';
import { Interact } from '@wix/interact';
import { validateInteractConfig } from '@wix/interact-validate';
import { canvasPlugin, canvasPluginSchema, createCanvasPlugin, ContextManager } from '../src';

Interact.use('canvas', canvasPlugin);

const configWith = ($canvas: unknown) => ({
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      $canvas,
      effects: [
        {
          selector: '.clock',
          sceneId: 'hero',
          duration: 1000,
          fill: 'both',
          customEffect: { time: [0, 1] },
        },
      ],
    },
  ],
});

const pluginIssues = ($canvas: unknown) =>
  validateInteractConfig(configWith($canvas)).errors.filter(({ code }) =>
    code.startsWith('PLUGIN_'),
  );

describe('$canvas schema', () => {
  it('is carried by every plugin createCanvasPlugin() returns', () => {
    expect(canvasPlugin.schema).toBe(canvasPluginSchema);
    expect(createCanvasPlugin(new ContextManager()).schema).toBe(canvasPluginSchema);
    expect(Interact.getPluginSchema('canvas')).toBe(canvasPluginSchema);
  });

  it.each([
    ['a scene declaration', { sceneId: 'hero', effect: 'ripples', container: '.media' }],
    ['params', { sceneId: 'hero', effect: 'ripples', params: { source: 'video' } }],
    ['a one-value margin', { sceneId: 'hero', effect: 'ripples', prepareMargin: '100%' }],
    [
      'a four-value margin',
      { sceneId: 'hero', effect: 'ripples', prepareMargin: '10px 0px -5% 0px' },
    ],
    ['a wait for a scene', { sceneId: 'hero' }],
  ])('accepts %s', (_, value) => {
    expect(pluginIssues(value)).toEqual([]);
  });

  it.each([
    ['a missing sceneId', { effect: 'ripples' }, ['sceneId']],
    ['an empty sceneId', { sceneId: '' }, ['sceneId']],
    ['a non-string effect', { sceneId: 'hero', effect: 3 }, ['effect']],
    ['non-object params', { sceneId: 'hero', effect: 'ripples', params: 'video' }, ['params']],
    [
      'a unitless margin',
      { sceneId: 'hero', effect: 'ripples', prepareMargin: '50' },
      ['prepareMargin'],
    ],
    ['a value that is not an object', 'hero', []],
  ])('errors on %s', (_, value, path) => {
    expect(pluginIssues(value)).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_INVALID_VALUE',
        severity: 'error',
        path: ['interactions', 0, '$canvas', ...path],
      }),
    ]);
  });

  it('warns on a misspelled field', () => {
    expect(pluginIssues({ sceneId: 'hero', effect: 'ripples', contianer: '.media' })).toEqual([
      expect.objectContaining({
        code: 'PLUGIN_UNKNOWN_PROPERTY',
        path: ['interactions', 0, '$canvas', 'contianer'],
      }),
    ]);
  });
});
