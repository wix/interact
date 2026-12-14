import { Interact, add } from '@wix/interact';
import { CustomMouse } from '@wix/motion-presets';
import * as kamposModule from 'kampos';
import { canvasPlugin, contextManager, registerCanvasEffects } from '../../src';
import { createKamposEffects, type KamposModule } from '../../src/kampos';
import { landingEffects } from '../landing/effects';
import { journeyConfig, journeyScenes } from './configs';
import { constellation } from './constellation';
import { world } from './world';

document.querySelectorAll<HTMLVideoElement>('video[data-src]').forEach((video) => {
  video.src = `./${video.dataset.src}`;
});

const kampos = kamposModule as KamposModule;

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
registerCanvasEffects({
  ...createKamposEffects(
    { ...kampos, effects: { ...kampos.effects, ...landingEffects } },
    journeyScenes,
  ),
  world,
  constellation,
});
Interact.use('canvas', canvasPlugin);
Interact.create(journeyConfig);
document.querySelectorAll<HTMLElement>('[data-key]').forEach((element) => {
  add(element, element.dataset.key);
});

const contexts = document.querySelector('#contexts')!;
setInterval(() => {
  contexts.textContent = `${contextManager.heldContexts} / ${contextManager.contextLimit} contexts`;
}, 500);

Object.assign(window, { journey: { contextManager } });
