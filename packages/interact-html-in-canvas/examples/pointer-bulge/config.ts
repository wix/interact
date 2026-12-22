import type { InteractConfig } from '@wix/interact';

export const config: InteractConfig = {
  effects: {},
  interactions: [
    {
      key: 'index',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $htmlInCanvas: { sceneId: 'index', effect: 'bulge', source: '.card' },
      effects: [
        {
          sceneId: 'index',
          fill: 'both',
          customEffect: { x: { x: [0, 1] }, y: { y: [0, 1] } },
        },
      ],
    },
    {
      key: 'index',
      trigger: 'hover',
      effects: [
        {
          sceneId: 'index',
          duration: 300,
          easing: 'ease-out',
          fill: 'both',
          triggerType: 'alternate',
          customEffect: { strength: [0, 0.45] },
        },
      ],
    },
  ],
};
