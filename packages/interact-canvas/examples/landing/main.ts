import { Interact, add } from '@wix/interact';
import { CustomMouse } from '@wix/motion-presets';
import * as kamposModule from 'kampos';
import { canvasPlugin, contextManager, registerCanvasEffects } from '../../src';
import type { CanvasEffect, CanvasEffectSetupOptions, ContextType, SceneValues } from '../../src';
import { createKamposEffects, type KamposModule } from '../../src/kampos';
import { RACK_SIZE, landingConfig, landingScenes } from './configs';
import { landingEffects } from './effects';
import { voxels } from './voxels';

const values: Record<string, SceneValues> = {};

const instrument = <T extends ContextType>(effect: CanvasEffect<T>): CanvasEffect<T> => ({
  ...effect,
  async setup(context, options: CanvasEffectSetupOptions) {
    const renderer = await effect.setup(context, options);
    const sceneId = options.root.dataset.scene!;
    return {
      render(next) {
        values[sceneId] = { ...next };
        renderer.render(next);
      },
      destroy: () => renderer.destroy?.(),
    };
  },
});

const rack = document.querySelector('#rack')!;
for (let index = 0; index < RACK_SIZE; index++) {
  const tile = rack.appendChild(document.createElement('figure'));
  tile.className = 'tile';
  tile.dataset.key = `tile-${index}`;
  tile.dataset.scene = `tile-${index}`;
  tile.innerHTML = `<div class="media"></div><figcaption><span>tile-${index}</span><b data-state="tile-${index}"></b></figcaption>`;
}

document.querySelectorAll<HTMLVideoElement>('video[data-src]').forEach((video) => {
  video.src = `./${video.dataset.src}`;
});

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
const kampos = kamposModule as KamposModule;
const effects = createKamposEffects(
  { ...kampos, effects: { ...kampos.effects, ...landingEffects } },
  landingScenes,
);
registerCanvasEffects(
  Object.fromEntries([
    ...Object.entries(effects).map(([name, effect]) => [name, instrument(effect)]),
    ['voxels', instrument(voxels)],
  ]),
);
Interact.use('canvas', canvasPlugin);
Interact.create(landingConfig);
document.querySelectorAll<HTMLElement>('[data-key]').forEach((element) => {
  add(element, element.dataset.key);
});

const sceneIds = [
  'hero',
  'scrub',
  'prism',
  'grade',
  'trail',
  'ascii',
  'mosaic',
  'voxels',
  'spin',
  'intro',
  ...Array.from({ length: RACK_SIZE }, (_, index) => `tile-${index}`),
];

const format = (value: number | undefined, digits = 2) =>
  value === undefined ? '—' : value.toFixed(digits);

const readouts: Record<string, (scene: SceneValues) => string> = {
  scrub: (scene) => `displacement ${format(scene.dispX, 3)}`,
  prism: (scene) => `red ${format(scene.redX, 3)}, ${format(scene.redY, 3)}`,
  grade: (scene) => `hue ${format(scene.hue, 0)}°`,
  trail: (scene) => `pointer ${format(scene.trailX)}, ${format(scene.trailY)}`,
  ascii: (scene) =>
    `${format(scene.columns, 0)} columns · wipe ${format(scene.split === undefined ? undefined : scene.split * 100, 0)}%`,
  voxels: (scene) =>
    `scatter ${format(scene.explode)} · tilt ${format(scene.tiltY)}, ${format(scene.tiltX)}`,
  mosaic: (scene) =>
    `${format(scene.tiles)} tiles · hue ${format(scene.hue === undefined ? undefined : scene.hue % 360, 0)}°`,
  spin: (scene) =>
    `rotation ${format(scene.rotation === undefined ? undefined : scene.rotation % 360, 0)}°`,
  intro: (scene) => `saturation ${format(scene.saturation)}`,
};

const slots = document.querySelector('#slots')!;
const slotCount = document.querySelector('#slot-count')!;
const slotPool = document.querySelector('#slot-pool')!;

const update = () => {
  const live = sceneIds.filter((sceneId) =>
    ['created', 'ready', 'running'].includes(contextManager.getCurrentState(sceneId) ?? ''),
  );
  const pooled = contextManager.heldContexts - live.length;
  const limit = contextManager.contextLimit;
  slotCount.textContent = `${live.length} / ${limit}`;
  slotPool.textContent = pooled ? `${pooled} pooled` : 'none pooled';
  slots.innerHTML = Array.from({ length: limit }, (_, index) => {
    if (index < live.length) {
      return `<li class="slot is-live" title="${live[index]}"><span>${live[index]}</span></li>`;
    }
    if (index < live.length + pooled) {
      return '<li class="slot is-pooled" title="pooled context"><span>pool</span></li>';
    }
    return '<li class="slot" title="free"><span></span></li>';
  }).join('');

  Object.entries(readouts).forEach(([sceneId, read]) => {
    const element = document.querySelector(`[data-readout="${sceneId}"]`);
    if (element) {
      element.textContent = read(values[sceneId] ?? {});
    }
  });

  document.querySelectorAll<HTMLElement>('[data-state]').forEach((element) => {
    const sceneId = element.dataset.state!;
    const current = contextManager.getCurrentState(sceneId) ?? 'idle';
    element.textContent = current;
    element.dataset.current = current;
  });
};

setInterval(update, 250);
update();

document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const text = document.querySelector(button.dataset.copy!)?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(button.dataset.copy!)!);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
      button.textContent = 'Selected';
    }
    setTimeout(() => (button.textContent = 'Copy'), 1600);
  });
});
