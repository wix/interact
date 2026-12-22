import type { InteractConfig } from '@wix/interact';
import type { KamposSceneDefinition } from '../../src/kampos';

export const kamposScenes: Record<string, KamposSceneDefinition> = {
  ripples: {
    effects: [
      {
        name: 'turbulence',
        params: {
          noise: 'simplex',
          frequency: { x: 0.004, y: 0.004 },
          octaves: 4,
          isFractal: true,
          output: '',
        },
      },
      { name: 'displacement', params: { input: 'turbulence' } },
    ],
    bindings: {
      time: 'turbulence.time',
      dispX: 'displacement.scale.x',
      dispY: 'displacement.scale.y',
    },
  },
  hue: {
    effects: [{ name: 'hueSaturation' }],
    bindings: { hue: 'hueSaturation.hue', saturation: 'hueSaturation.saturation' },
  },
  kaleidoscope: {
    effects: [{ name: 'kaleidoscope', params: { segments: 8 } }],
    bindings: { rotation: 'kaleidoscope.rotation' },
  },
  noise: {
    effects: [
      {
        name: 'turbulence',
        params: { noise: 'simplex', frequency: { x: 0.01, y: 0.01 }, octaves: 3, isFractal: true },
      },
    ],
    bindings: { time: 'turbulence.time' },
  },
};

const clock = (sceneId: string, values: Record<string, number[]>) => ({
  sceneId,
  duration: 600000,
  easing: 'linear',
  fill: 'both' as const,
  customEffect: values,
});

export const GALLERY_SIZE = 16;

export const showcaseConfig: InteractConfig = {
  effects: {
    'ripples-clock': clock('ripples', { time: [0, 1200000] }),
    'ripples-scrub': {
      sceneId: 'ripples',
      rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { dispX: [0, 0.12, 0], dispY: [0, -0.12, 0] },
    },
    'hue-clock': clock('hue', { time: [0, 600] }),
    'hue-scrub': {
      sceneId: 'hue',
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { hue: [-180, 180] },
    },
    'spin-clock': clock('spin', { rotation: [0, 36000] }),
    'intro-clock': clock('intro', { time: [0, 600] }),
  },
  interactions: [
    {
      key: 'ripples-stage',
      trigger: 'viewEnter',
      $canvas: {
        sceneId: 'ripples',
        effect: 'ripples',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ effectId: 'ripples-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'ripples-runway',
      trigger: 'viewProgress',
      effects: [{ effectId: 'ripples-scrub' }],
    },
    {
      key: 'hue-stage',
      trigger: 'viewEnter',
      $canvas: { sceneId: 'hue', effect: 'hue', container: '.media', params: { source: 'video' } },
      effects: [{ effectId: 'hue-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'hue-stage',
      trigger: 'viewProgress',
      effects: [{ effectId: 'hue-scrub' }],
    },
    {
      key: 'spin-stage',
      trigger: 'click',
      $canvas: {
        sceneId: 'spin',
        effect: 'kaleidoscope',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ effectId: 'spin-clock', triggerType: 'state' }],
    },
    {
      key: 'intro-stage',
      trigger: 'viewEnter',
      params: { threshold: 0.6 },
      $canvas: {
        sceneId: 'intro',
        effect: 'hue',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [
        {
          sceneId: 'intro',
          duration: 2000,
          easing: 'ease-in-out',
          fill: 'both',
          customEffect: { saturation: [0, 1], hue: [120, 0] },
          $canvas: { sceneId: 'intro' },
        },
        { effectId: 'intro-clock', selector: '.media', triggerType: 'state' },
      ],
    },
    ...Array.from({ length: GALLERY_SIZE }, (_, index) => ({
      key: `tile-${index}`,
      trigger: 'viewEnter' as const,
      $canvas: { sceneId: `tile-${index}`, effect: 'noise', container: '.media' },
      effects: [
        {
          ...clock(`tile-${index}`, { time: [index * 50000, index * 50000 + 1200000] }),
          selector: '.media',
          triggerType: 'state' as const,
        },
      ],
    })),
  ],
};
