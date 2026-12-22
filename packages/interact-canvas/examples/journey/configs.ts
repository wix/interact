import type { InteractConfig } from '@wix/interact';
import type { KamposSceneDefinition } from '../../src/kampos';

export const STATIONS = 5;

const SEGMENTS = STATIONS * 2 - 1;

const runwayOffset = (segment: number) => ({
  name: 'contain' as const,
  offset: { value: (segment / SEGMENTS) * 100, unit: 'percentage' as const },
});

const LEGS = Array.from({ length: STATIONS - 1 }, (_, index) => `leg${index + 1}`);

const legEffects = Object.fromEntries(
  LEGS.map((leg, index) => [
    `world-${leg}`,
    {
      sceneId: 'world',
      rangeStart: runwayOffset(2 * index + 1),
      rangeEnd: runwayOffset(2 * index + 2),
      easing: 'ease-in-out',
      fill: 'both' as const,
      customEffect: { [leg]: [0, 1] },
    },
  ]),
);

const clock = (sceneId: string, values: Record<string, number[]>) => ({
  sceneId,
  duration: 600000,
  easing: 'linear',
  fill: 'both' as const,
  customEffect: values,
});

export const journeyScenes: Record<string, KamposSceneDefinition> = {
  prism: {
    effects: [{ name: 'channelSplit' }, { name: 'hueSaturation' }],
    bindings: {
      redX: 'channelSplit.red.x',
      redY: 'channelSplit.red.y',
      blueX: 'channelSplit.blue.x',
      blueY: 'channelSplit.blue.y',
      hue: 'hueSaturation.hue',
    },
  },
  trail: {
    effects: [{ name: 'trail', params: { radius: 0.16, life: 1.4 } }],
    bindings: { seconds: 'trail.time', trailX: 'trail.x', trailY: 'trail.y' },
  },
  ascii: {
    effects: [{ name: 'ascii', params: { columns: 96, aspect: 1.5 } }],
    bindings: { split: 'ascii.split', columns: 'ascii.columns' },
  },
};

const pointerValues = (sceneId: string, values: Record<string, Record<string, number[]>>) => ({
  sceneId,
  customEffect: values,
});

export const journeyConfig: InteractConfig = {
  effects: {
    'world-clock': clock('world', { time: [0, 600] }),
    ...legEffects,
    'world-dusk': {
      sceneId: 'world',
      rangeStart: runwayOffset(0),
      rangeEnd: runwayOffset(SEGMENTS),
      fill: 'both',
      customEffect: { dusk: [0, 0.15, 0.4, 0.7, 1] },
    },
    'world-arrival': {
      sceneId: 'world',
      duration: 2600,
      easing: 'ease-out',
      fill: 'both',
      customEffect: { reveal: [0, 1] },
      $canvas: { sceneId: 'world' },
    },
    'world-resonate': {
      sceneId: 'world',
      duration: 900,
      easing: 'ease-in-out',
      fill: 'both',
      customEffect: { glow: [0, 1] },
    },
    'world-lanterns': {
      sceneId: 'world',
      duration: 6000,
      easing: 'ease-out',
      fill: 'both',
      customEffect: { lanterns: [0, 1] },
    },
    'world-rings': {
      sceneId: 'world',
      duration: 1400,
      easing: 'ease-in-out',
      fill: 'both',
      customEffect: { rings: [0, 1] },
    },
    'world-aurora': {
      sceneId: 'world',
      duration: 3000,
      easing: 'ease-in-out',
      fill: 'both',
      customEffect: { aurora: [0, 1] },
    },
    'grove-frames': clock('grove', { hue: [0, 7200] }),
    'lake-clock': clock('lake', { seconds: [0, 600] }),
    'sky-clock': clock('sky', { time: [0, 600] }),
    'summit-frames': clock('summit', { frame: [0, 600] }),
    'summit-density': {
      sceneId: 'summit',
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { columns: [150, 48] },
    },
  },
  interactions: [
    {
      key: 'world',
      trigger: 'viewEnter',
      $canvas: { sceneId: 'world', effect: 'world', container: '.media' },
      effects: [{ effectId: 'world-clock', selector: '.media', triggerType: 'state' }],
    },
    ...['world-dusk', ...LEGS.map((leg) => `world-${leg}`)].map((effectId) => ({
      key: 'journey',
      trigger: 'viewProgress' as const,
      effects: [{ effectId }],
    })),
    {
      key: 'journey',
      trigger: 'pointerMove',
      params: { hitArea: 'root' },
      effects: [
        {
          ...pointerValues('world', { x: { lookX: [-1, 1] }, y: { lookY: [-1, 1] } }),
          transitionDuration: 600,
          transitionEasing: 'easeOut',
        },
      ],
    },
    {
      key: 'arrival',
      trigger: 'viewEnter',
      params: { threshold: 0.3 },
      effects: [{ effectId: 'world-arrival' }],
    },
    {
      key: 'resonate',
      trigger: 'click',
      effects: [{ effectId: 'world-resonate', triggerType: 'alternate' }],
    },
    {
      key: 'lake',
      trigger: 'viewEnter',
      params: { threshold: 0.4 },
      effects: [{ effectId: 'world-lanterns' }],
    },
    {
      key: 'observatory-card',
      trigger: 'hover',
      effects: [{ effectId: 'world-rings', triggerType: 'alternate' }],
    },
    {
      key: 'summit',
      trigger: 'viewEnter',
      params: { threshold: 0.3 },
      effects: [{ effectId: 'world-aurora', key: 'summit-panel', triggerType: 'alternate' }],
    },
    {
      key: 'grove-media',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: {
        sceneId: 'grove',
        effect: 'prism',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [
        pointerValues('grove', {
          x: { redX: [-0.025, 0.025], blueX: [0.025, -0.025] },
          y: { redY: [-0.025, 0.025], blueY: [0.025, -0.025] },
        }),
      ],
    },
    {
      key: 'grove-media',
      trigger: 'viewEnter',
      effects: [{ effectId: 'grove-frames', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'lake-media',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: {
        sceneId: 'lake',
        effect: 'trail',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [pointerValues('lake', { x: { trailX: [0, 1] }, y: { trailY: [0, 1] } })],
    },
    {
      key: 'lake-media',
      trigger: 'viewEnter',
      effects: [{ effectId: 'lake-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'sky-media',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: { sceneId: 'sky', effect: 'constellation', container: '.media' },
      effects: [pointerValues('sky', { x: { pointerX: [0, 1] }, y: { pointerY: [0, 1] } })],
    },
    {
      key: 'sky-media',
      trigger: 'viewEnter',
      effects: [{ effectId: 'sky-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'summit-media',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      $canvas: {
        sceneId: 'summit',
        effect: 'ascii',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ sceneId: 'summit', customEffect: { split: [0, 1] } }],
    },
    {
      key: 'summit-media',
      trigger: 'viewEnter',
      effects: [{ effectId: 'summit-frames', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'summit-media',
      trigger: 'viewProgress',
      effects: [{ effectId: 'summit-density' }],
    },
  ],
};
