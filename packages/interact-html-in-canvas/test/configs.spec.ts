import { Interact, type InteractConfig } from '@wix/interact';
import { canvasPlugin } from '@wix/interact-canvas';
import { validateInteractConfig } from '@wix/interact-validate';
import { CustomMouse } from '@wix/motion-presets';
import { describe, expect, it } from 'vitest';
import { config as compose } from '../examples/compose/config';
import { config as hello } from '../examples/hello/config';
import { config as kamposHero } from '../examples/kampos-hero/config';
import { config as pointerBulge } from '../examples/pointer-bulge/config';
import { config as scrollCurl } from '../examples/scroll-curl/config';
import { config as shaderCard } from '../examples/shader-card/config';
import { createHtmlInCanvasPlugin } from '../src/plugin';

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
Interact.use('canvas', canvasPlugin);
Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin));

const demos = {
  compose,
  hello,
  kamposHero,
  pointerBulge,
  scrollCurl,
  shaderCard,
};

describe('demo configs', () => {
  it.each(Object.entries(demos))('%s has no errors or warnings', (_, config) => {
    const { valid, errors } = validateInteractConfig(config);
    expect(errors.filter(({ severity }) => severity !== 'info')).toEqual([]);
    expect(valid).toBe(true);
  });
});

describe('the $htmlInCanvas schema', () => {
  const issues = (value: object) =>
    validateInteractConfig({
      effects: {},
      interactions: [
        {
          key: 'card',
          trigger: 'click',
          $htmlInCanvas: value,
          effects: [
            {
              sceneId: 'card',
              duration: 100,
              fill: 'both',
              customEffect: { blur: [0, 1] },
            },
          ],
        },
      ],
    } as unknown as InteractConfig)
      .errors.filter(({ code }) => code.startsWith('PLUGIN_'))
      .map(({ code, path }) => `${code} ${path.at(-1)}`)
      .sort();

  it('accepts every field', () => {
    expect(
      issues({
        sceneId: 'card',
        effect: 'frost',
        source: '.card',
        container: '.media',
        params: { radius: 1 },
        prepareMargin: '50%',
        interactive: false,
        fit: 'container',
        fallback: 'hide',
      }),
    ).toEqual([]);
  });

  it('reports missing, unknown and invalid fields', () => {
    expect(issues({ effect: 'frost', sauce: '.card', fallback: 'none' })).toEqual([
      'PLUGIN_INVALID_VALUE fallback',
      'PLUGIN_INVALID_VALUE sceneId',
      'PLUGIN_UNKNOWN_PROPERTY sauce',
    ]);
  });
});
