import type { InteractConfig } from '@wix/interact';
import type { CanvasSceneConfig } from '../src';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    canvas: CanvasSceneConfig;
  }
}

export const swirlConfig: InteractConfig = {
  effects: {
    'swirl-clock': {
      sceneId: 'swirl',
      duration: 600000,
      easing: 'linear',
      fill: 'both',
      customEffect: { time: [0, 600] },
    },
    'swirl-ripples': {
      sceneId: 'swirl',
      rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { strength: [0, 1, 0] },
    },
  },
  interactions: [
    {
      key: 'swirl-media',
      trigger: 'viewEnter',
      params: { threshold: 0.2 },
      $canvas: { sceneId: 'swirl', effect: 'ripple', container: '.media' },
      effects: [{ effectId: 'swirl-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'swirl-runway',
      trigger: 'viewProgress',
      effects: [{ effectId: 'swirl-ripples' }],
    },
  ],
};

export const introConfig: InteractConfig = {
  interactions: [
    {
      key: 'intro',
      trigger: 'viewEnter',
      params: { threshold: 0.5 },
      $canvas: { sceneId: 'intro', effect: 'tint' },
      effects: [
        {
          sceneId: 'intro',
          duration: 1200,
          easing: 'linear',
          fill: 'forwards',
          customEffect: { reveal: [0, 1] },
          $canvas: { sceneId: 'intro' },
        },
      ],
    },
  ],
};

export const clickToPlayConfig: InteractConfig = {
  effects: {
    'orb-spin': {
      sceneId: 'orb',
      duration: 600000,
      easing: 'linear',
      fill: 'both',
      customEffect: { time: [0, 600] },
    },
  },
  interactions: [
    {
      key: 'orb',
      trigger: 'click',
      $canvas: { sceneId: 'orb', effect: 'ripple', params: { color: [1, 0.4, 0.2] } },
      effects: [{ effectId: 'orb-spin', triggerType: 'state' }],
    },
  ],
};

export const galleryConfig = (count: number): InteractConfig => ({
  interactions: Array.from({ length: count }, (_, index) => ({
    key: `tile-${index}`,
    trigger: 'viewEnter' as const,
    $canvas: { sceneId: `tile-${index}`, effect: 'ripple', container: '.media' },
    effects: [
      {
        sceneId: `tile-${index}`,
        selector: '.media',
        triggerType: 'state' as const,
        duration: 600000,
        easing: 'linear',
        fill: 'both' as const,
        customEffect: { time: [0, 600] },
      },
    ],
  })),
});

export const pointerConfig: InteractConfig = {
  interactions: [
    {
      key: 'pad',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: { sceneId: 'pad', effect: 'spot' },
      effects: [{ sceneId: 'pad', customEffect: { x: { spotX: [0, 1] }, y: { spotY: [0, 1] } } }],
    },
    {
      key: 'slider',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      $canvas: { sceneId: 'slider', effect: 'tint' },
      effects: [{ sceneId: 'slider', customEffect: { reveal: [0, 1] } }],
    },
  ],
};
