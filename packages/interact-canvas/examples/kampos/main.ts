import { Interact, add } from '@wix/interact';
import * as kamposModule from 'kampos';
import cloudyNight from '@kampos-media/cloudy-night.mp4?url';
import shellBeach from '@kampos-media/shell-beach.mp4?url';
import starryNight from '@kampos-media/starry-night.mp4?url';
import wheatField from '@kampos-media/wheat-field.mp4?url';
import { canvasPlugin, contextManager, registerCanvasEffects } from '../../src';
import type { CanvasEffect, CanvasEffectSetupOptions, SceneValues } from '../../src';
import { createKamposEffects, type KamposModule } from '../../src/kampos';
import { GALLERY_SIZE, kamposScenes, showcaseConfig } from './configs';

type SceneLog = {
  setups: number;
  renders: number;
  first: SceneValues;
  last: SceneValues;
};

const logs: Record<string, SceneLog> = {};
const videos: Record<string, string> = { cloudyNight, shellBeach, starryNight, wheatField };

const instrument = (effect: CanvasEffect<'webgl'>): CanvasEffect<'webgl'> => ({
  ...effect,
  async setup(context, options: CanvasEffectSetupOptions) {
    const renderer = await effect.setup(context, options);
    const log = (logs[options.root.dataset.key!] ??= {
      setups: 0,
      renders: 0,
      first: {},
      last: {},
    });
    log.setups++;
    return {
      render(values) {
        log.renders++;
        Object.entries(values).forEach(([name, value]) => (log.first[name] ??= value));
        log.last = { ...values };
        renderer.render(values);
      },
      destroy: () => renderer.destroy?.(),
    };
  },
});

document.querySelectorAll<HTMLVideoElement>('video[data-src]').forEach((video) => {
  video.src = videos[video.dataset.src!];
});

const gallery = document.querySelector('.gallery')!;
for (let index = 0; index < GALLERY_SIZE; index++) {
  const stage = gallery.appendChild(document.createElement('div'));
  stage.className = 'stage';
  stage.dataset.key = `tile-${index}`;
  stage.innerHTML = `<span class="tile-label">tile-${index}</span><div class="media"></div>`;
}

const effects = createKamposEffects(kamposModule as KamposModule, kamposScenes);
registerCanvasEffects(
  Object.fromEntries(Object.entries(effects).map(([name, effect]) => [name, instrument(effect)])),
);
Interact.use('canvas', canvasPlugin);
Interact.create(showcaseConfig);
document.querySelectorAll<HTMLElement>('[data-key]').forEach((element) => {
  add(element, element.dataset.key);
});

const configParts: Record<string, (key: string) => boolean> = {
  ripples: (key) => key.startsWith('ripples'),
  hue: (key) => key === 'hue-stage',
  spin: (key) => key === 'spin-stage',
  intro: (key) => key === 'intro-stage',
  gallery: (key) => key === 'tile-0',
};

document.querySelectorAll<HTMLElement>('[data-config]').forEach((details) => {
  const matches = configParts[details.dataset.config!];
  const interactions = showcaseConfig.interactions.filter(({ key }) => matches(key));
  const effectIds = new Set(
    interactions.flatMap(({ effects = [] }) => effects.map((effect) => effect.effectId)),
  );
  const sceneEffects = new Set(
    interactions.map(({ $canvas }) => ($canvas as { effect?: string } | undefined)?.effect),
  );
  const config = {
    kampos: Object.fromEntries(
      Object.entries(kamposScenes).filter(([name]) => sceneEffects.has(name)),
    ),
    effects: Object.fromEntries(
      Object.entries(showcaseConfig.effects ?? {}).filter(([id]) => effectIds.has(id)),
    ),
    interactions,
  };
  details.querySelector('pre')!.textContent = JSON.stringify(config, null, 2);
});

const sceneIds = [
  'ripples',
  'hue',
  'spin',
  'intro',
  ...Array.from({ length: GALLERY_SIZE }, (_, i) => `tile-${i}`),
];
const sceneKeys: Record<string, string> = {
  ripples: 'ripples-stage',
  hue: 'hue-stage',
  spin: 'spin-stage',
  intro: 'intro-stage',
};

const isLive = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext('webgl');
  return !!gl && !gl.isContextLost();
};

let peak = 0;
const liveEl = document.querySelector('#live')!;
const peakEl = document.querySelector('#peak')!;
const scenesEl = document.querySelector('#scenes')!;
const factsEl = document.querySelector('#facts')!;
const format = (value: number | undefined) => (value === undefined ? '–' : value.toFixed(2));

const update = () => {
  const live = [...document.querySelectorAll('canvas')].filter(isLive).length;
  peak = Math.max(peak, live);
  liveEl.textContent = `${live} / ${contextManager.contextLimit}`;
  peakEl.textContent = `peak ${peak} · held ${contextManager.heldContexts} (live + pooled)`;
  scenesEl.innerHTML = sceneIds
    .map((sceneId) => {
      const should = contextManager.getShouldState(sceneId) ?? 'none';
      const current = contextManager.getCurrentState(sceneId) ?? 'none';
      return `<div class="scene-row"><span>${sceneId}</span><span class="state-${should}">${should}</span><span class="state-${current}">${current}</span></div>`;
    })
    .join('');
  const ripples = logs[sceneKeys.ripples];
  const intro = logs[sceneKeys.intro];
  const spin = logs[sceneKeys.spin];
  const hue = logs[sceneKeys.hue];
  factsEl.innerHTML = [
    `ripples · time ${format(ripples?.last.time)} · disp ${format(ripples?.last.dispX)}`,
    `hue · ${format(hue?.last.hue)}°`,
    `spin · rotation ${format(spin?.last.rotation)}°`,
    `intro · first saturation ${format(intro?.first.saturation)} · now ${format(intro?.last.saturation)}`,
  ].join('<br>');
};

setInterval(update, 200);
update();

Object.assign(window, { showcase: { logs, contextManager, peak: () => peak } });
