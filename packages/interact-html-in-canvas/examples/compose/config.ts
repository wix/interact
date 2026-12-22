import type { InteractConfig } from '@wix/interact';
import type { HtmlShader } from '../../src';

export const prism: HtmlShader = {
  uniforms: { split: 1 },
  fragment: `
    vec2 shift = vec2(0.03 * split, 0.0);
    vec4 left = html(uv - shift);
    vec4 right = html(uv + shift);
    color = vec4(left.r, color.g, right.b, max(color.a, max(left.a, right.a)));`,
};

export const config: InteractConfig = {
  effects: {
    'line-in': {
      keyframeEffect: {
        name: 'line-in',
        keyframes: [
          { opacity: 0, transform: 'translateX(-2rem)' },
          { opacity: 1, transform: 'translateX(0)' },
        ],
      },
      duration: 900,
      easing: 'cubicOut',
      fill: 'backwards',
    },
  },
  interactions: [
    {
      key: 'poem',
      trigger: 'viewEnter',
      $htmlInCanvas: { sceneId: 'poem', effect: 'prism', source: '.card' },
      sequences: [{ offset: 180, effects: [{ effectId: 'line-in', selector: '.line' }] }],
    },
    {
      key: 'poem',
      trigger: 'viewEnter',
      effects: [
        {
          sceneId: 'poem',
          selector: '.card',
          duration: 1800,
          easing: 'ease-out',
          fill: 'both',
          customEffect: { split: [1, 0] },
        },
      ],
    },
  ],
};
