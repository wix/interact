import type { InteractConfig } from '@wix/interact';
import type { HtmlShader } from '../../src';

export const CARDS = ['tide', 'moon', 'wind'];

export const water: HtmlShader = {
  uniforms: { time: 0, amount: 0 },
  fragment: `
    vec2 wave = vec2(
      sin(uv.y * 22.0 + time * 3.0),
      cos(uv.x * 18.0 + time * 2.4)
    ) * 0.012 * amount;
    color.r = html(uv + wave * 1.3).r;
    color.g = html(uv + wave).g;
    color.b = html(uv + wave * 0.7).b;
    color.a = html(uv + wave).a;
    color.rgb += 0.06 * amount * color.a * sin(uv.y * 40.0 + wave.x * 300.0);`,
};

export const config: InteractConfig = {
  effects: {},
  interactions: CARDS.flatMap((key) => [
    {
      key,
      trigger: 'hover' as const,
      $htmlInCanvas: { sceneId: key, effect: 'water', source: '.card' },
      effects: [
        {
          sceneId: key,
          duration: 500,
          easing: 'ease-out',
          fill: 'both' as const,
          triggerType: 'alternate' as const,
          customEffect: { amount: [0, 1] },
        },
      ],
    },
    {
      key,
      trigger: 'viewEnter' as const,
      effects: [
        {
          sceneId: key,
          selector: '.card',
          triggerType: 'state' as const,
          duration: 600000,
          easing: 'linear',
          fill: 'both' as const,
          customEffect: { time: [0, 600] },
        },
      ],
    },
  ]),
};
