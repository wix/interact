import type { InteractConfig } from '@wix/interact';
import type { KamposSceneDefinition } from '@wix/interact-canvas/kampos';

export const scenes: Record<string, KamposSceneDefinition> = {
  ripples: {
    effects: [{ name: 'trail', params: { radius: 0.18, life: 1.4, strength: 0.02 } }],
    bindings: { seconds: 'trail.time', trailX: 'trail.x', trailY: 'trail.y' },
  },
};

export const config: InteractConfig = {
  effects: {},
  interactions: [
    {
      key: 'hero',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $htmlInCanvas: {
        sceneId: 'hero',
        effect: 'ripples',
        source: '.panel',
        fit: 'container',
      },
      effects: [
        {
          sceneId: 'hero',
          fill: 'both',
          customEffect: { x: { trailX: [0, 1] }, y: { trailY: [0, 1] } },
        },
      ],
    },
    {
      key: 'hero',
      trigger: 'viewEnter',
      effects: [
        {
          sceneId: 'hero',
          selector: '.panel',
          triggerType: 'state',
          duration: 600000,
          easing: 'linear',
          fill: 'both',
          customEffect: { seconds: [0, 600] },
        },
      ],
    },
  ],
};
