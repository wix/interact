import type { InteractConfig } from '@wix/interact';

const percentage = (name: 'contain' | 'exit' | 'cover', value: number) => ({
  name,
  offset: { value, unit: 'percentage' as const },
});

export const config: InteractConfig = {
  effects: {},
  interactions: [
    {
      key: 'book',
      trigger: 'viewProgress',
      $htmlInCanvas: {
        sceneId: 'sheet',
        effect: 'curl',
        source: '.top .sheet',
      },
      effects: [
        {
          sceneId: 'sheet',
          rangeStart: percentage('contain', 10),
          rangeEnd: percentage('contain', 90),
          fill: 'both',
          customEffect: { progress: [0, 1] },
        },
      ],
    },
    {
      key: 'strips',
      trigger: 'viewProgress',
      $htmlInCanvas: { sceneId: 'strips', effect: 'slices', source: '.card' },
      effects: [
        {
          sceneId: 'strips',
          rangeStart: percentage('cover', 50),
          rangeEnd: percentage('cover', 90),
          fill: 'both',
          customEffect: { progress: [0, 1] },
        },
      ],
    },
  ],
};
