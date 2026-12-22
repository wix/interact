import type { InteractConfig } from '@wix/interact';
import type { KamposSceneDefinition } from '../../src/kampos';

export const landingScenes: Record<string, KamposSceneDefinition> = {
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
  heroTrail: {
    effects: [
      { name: 'trail', params: { radius: 0.09, life: 0.9 } },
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
      seconds: 'trail.time',
      trailX: 'trail.x',
      trailY: 'trail.y',
      time: 'turbulence.time',
      dispX: 'displacement.scale.x',
      dispY: 'displacement.scale.y',
    },
  },
  trail: {
    effects: [{ name: 'trail' }],
    bindings: { seconds: 'trail.time', trailX: 'trail.x', trailY: 'trail.y' },
  },
  ascii: {
    effects: [{ name: 'ascii', params: { columns: 110, aspect: 1.6 } }],
    bindings: { columns: 'ascii.columns', split: 'ascii.split' },
  },
  mosaic: {
    effects: [{ name: 'tiles' }, { name: 'channelSplit' }, { name: 'hueSaturation' }],
    bindings: {
      tiles: 'tiles.count',
      shift: 'tiles.shift',
      hue: 'hueSaturation.hue',
      redX: 'channelSplit.red.x',
      redY: 'channelSplit.red.y',
      blueX: 'channelSplit.blue.x',
      blueY: 'channelSplit.blue.y',
    },
  },
  prism: {
    effects: [{ name: 'channelSplit' }],
    bindings: {
      redX: 'channelSplit.red.x',
      redY: 'channelSplit.red.y',
      blueX: 'channelSplit.blue.x',
      blueY: 'channelSplit.blue.y',
    },
  },
  grade: {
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
        params: {
          noise: 'simplex',
          frequency: { x: 0.012, y: 0.012 },
          octaves: 3,
          isFractal: true,
        },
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

export const RACK_SIZE = 12;

export const landingConfig: InteractConfig = {
  effects: {
    'hero-clock': clock('hero', { time: [0, 1200000], seconds: [0, 600] }),
    'hero-calm': {
      sceneId: 'hero',
      rangeStart: { name: 'exit', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'exit', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { dispX: [0.06, 0.2], dispY: [-0.06, -0.2] },
    },
    'scrub-clock': clock('scrub', { time: [0, 1200000] }),
    'scrub-ripples': {
      sceneId: 'scrub',
      rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { dispX: [0, 0.14, 0], dispY: [0, -0.14, 0] },
    },
    'prism-frames': clock('prism', { frame: [0, 600] }),
    'grade-frames': clock('grade', { frame: [0, 600] }),
    'spin-clock': clock('spin', { rotation: [0, 36000] }),
    'intro-frames': clock('intro', { frame: [0, 600] }),
    'trail-clock': clock('trail', { seconds: [0, 600] }),
    'ascii-frames': clock('ascii', { frame: [0, 600] }),
    'ascii-density': {
      sceneId: 'ascii',
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { columns: [170, 36] },
    },
    'mosaic-clock': clock('mosaic', { shift: [0, 150], hue: [0, 36000] }),
    'voxel-clock': clock('voxels', { time: [0, 600] }),
    'voxel-scatter': {
      sceneId: 'voxels',
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { explode: [1, 0, 0, 1] },
    },
    'mosaic-zoom': {
      sceneId: 'mosaic',
      rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
      fill: 'both',
      customEffect: { tiles: [1, 6] },
    },
  },
  interactions: [
    {
      key: 'hero',
      trigger: 'viewEnter',
      $canvas: {
        sceneId: 'hero',
        effect: 'heroTrail',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ effectId: 'hero-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'hero',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      effects: [
        { sceneId: 'hero', customEffect: { x: { trailX: [0, 1] }, y: { trailY: [0, 1] } } },
      ],
    },
    {
      key: 'hero',
      trigger: 'viewProgress',
      effects: [{ effectId: 'hero-calm' }],
    },
    {
      key: 'scrub-stage',
      trigger: 'viewEnter',
      $canvas: {
        sceneId: 'scrub',
        effect: 'ripples',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ effectId: 'scrub-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'scrub-runway',
      trigger: 'viewProgress',
      effects: [{ effectId: 'scrub-ripples' }],
    },
    {
      key: 'prism-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: {
        sceneId: 'prism',
        effect: 'prism',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [
        {
          sceneId: 'prism',
          customEffect: {
            x: { redX: [-0.03, 0.03], blueX: [0.03, -0.03] },
            y: { redY: [-0.03, 0.03], blueY: [0.03, -0.03] },
          },
        },
      ],
    },
    {
      key: 'prism-stage',
      trigger: 'viewEnter',
      effects: [{ effectId: 'prism-frames', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'grade-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      $canvas: {
        sceneId: 'grade',
        effect: 'grade',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ sceneId: 'grade', customEffect: { hue: [-180, 180] } }],
    },
    {
      key: 'grade-stage',
      trigger: 'viewEnter',
      effects: [{ effectId: 'grade-frames', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'trail-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      $canvas: {
        sceneId: 'trail',
        effect: 'trail',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [
        { sceneId: 'trail', customEffect: { x: { trailX: [0, 1] }, y: { trailY: [0, 1] } } },
      ],
    },
    {
      key: 'trail-stage',
      trigger: 'viewEnter',
      effects: [{ effectId: 'trail-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'ascii-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      $canvas: {
        sceneId: 'ascii',
        effect: 'ascii',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ sceneId: 'ascii', customEffect: { split: [0, 1] } }],
    },
    {
      key: 'ascii-stage',
      trigger: 'viewEnter',
      effects: [{ effectId: 'ascii-frames', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'ascii-stage',
      trigger: 'viewProgress',
      effects: [{ effectId: 'ascii-density' }],
    },
    {
      key: 'mosaic-stage',
      trigger: 'viewEnter',
      $canvas: {
        sceneId: 'mosaic',
        effect: 'mosaic',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [{ effectId: 'mosaic-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'mosaic-stage',
      trigger: 'viewProgress',
      effects: [{ effectId: 'mosaic-zoom' }],
    },
    {
      key: 'mosaic-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      effects: [
        {
          sceneId: 'mosaic',
          customEffect: {
            x: { redX: [-0.02, 0.02], blueX: [0.02, -0.02] },
            y: { redY: [-0.02, 0.02], blueY: [0.02, -0.02] },
          },
        },
      ],
    },
    {
      key: 'voxel-stage',
      trigger: 'viewEnter',
      $canvas: {
        sceneId: 'voxels',
        effect: 'voxels',
        container: '.media',
        params: { source: 'video', columns: 64 },
      },
      effects: [{ effectId: 'voxel-clock', selector: '.media', triggerType: 'state' }],
    },
    {
      key: 'voxel-stage',
      trigger: 'viewProgress',
      effects: [{ effectId: 'voxel-scatter' }],
    },
    {
      key: 'voxel-stage',
      trigger: 'pointerMove',
      params: { hitArea: 'self' },
      effects: [
        {
          sceneId: 'voxels',
          customEffect: { x: { tiltY: [-0.55, 0.55] }, y: { tiltX: [-0.4, 0.4] } },
        },
      ],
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
        effect: 'grade',
        container: '.media',
        params: { source: 'video' },
      },
      effects: [
        {
          sceneId: 'intro',
          duration: 2400,
          easing: 'ease-in-out',
          fill: 'both',
          customEffect: { saturation: [0, 1], hue: [140, 0] },
          $canvas: { sceneId: 'intro' },
        },
        { effectId: 'intro-frames', selector: '.media', triggerType: 'state' },
      ],
    },
    ...Array.from({ length: RACK_SIZE }, (_, index) => ({
      key: `tile-${index}`,
      trigger: 'viewEnter' as const,
      $canvas: { sceneId: `tile-${index}`, effect: 'noise', container: '.media' },
      effects: [
        {
          ...clock(`tile-${index}`, { time: [index * 90000, index * 90000 + 1200000] }),
          selector: '.media',
          triggerType: 'state' as const,
        },
      ],
    })),
  ],
};
