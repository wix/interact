import { Interact, add } from '@wix/interact';
import { canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';
import { aurora } from './scene';

registerCanvasEffects({ aurora });
Interact.use('canvas', canvasPlugin);

Interact.create({
  interactions: [
    {
      key: 'sky',
      trigger: 'viewEnter',
      $canvas: { sceneId: 'sky', effect: 'aurora', container: '.media' },
      effects: [
        {
          sceneId: 'sky',
          selector: '.media',
          triggerType: 'state',
          duration: Infinity,
          easing: 'linear',
          fill: 'both',
          customEffect: { shimmer: [0, 1] },
        },
      ],
    },
    {
      key: 'runway',
      trigger: 'viewProgress',
      effects: [
        {
          sceneId: 'sky',
          rangeStart: { name: 'contain', offset: { value: 0, unit: 'percentage' } },
          rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
          fill: 'both',
          customEffect: { warp: [0, 1, 0] },
        },
        {
          sceneId: 'sky',
          rangeStart: { name: 'contain', offset: { value: 60, unit: 'percentage' } },
          rangeEnd: { name: 'contain', offset: { value: 100, unit: 'percentage' } },
          fill: 'both',
          customEffect: { fade: [1, 0] },
        },
      ],
    },
    {
      key: 'sky',
      trigger: 'pointerMove',
      params: { hitArea: 'root' },
      effects: [
        {
          sceneId: 'sky',
          fill: 'both',
          customEffect: { x: { lookX: [0, 1] }, y: { lookY: [0, 1] } },
        },
      ],
    },
  ],
});

document.querySelectorAll<HTMLElement>('[data-interact-key]').forEach((element) => {
  add(element, element.dataset.interactKey);
});
