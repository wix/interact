import type { InteractConfig } from '@wix/interact';

export const config: InteractConfig = {
  effects: {},
  interactions: [
    {
      key: 'card',
      trigger: 'viewEnter',
      $htmlInCanvas: { sceneId: 'card', effect: 'filter', source: '.card' },
      effects: [
        {
          sceneId: 'card',
          duration: 900,
          easing: 'ease-out',
          fill: 'both',
          customEffect: { opacity: [0, 1], hue: [-90, 0] },
          $htmlInCanvas: { sceneId: 'card' },
        },
      ],
    },
    {
      key: 'frost',
      trigger: 'click',
      effects: [
        {
          sceneId: 'card',
          duration: 500,
          easing: 'ease-in-out',
          fill: 'both',
          triggerType: 'alternate',
          customEffect: { blur: [0, 8], saturate: [1, 0.3] },
        },
      ],
    },
  ],
};
