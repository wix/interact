import { Interact, add, type InteractConfig } from '@wix/interact';
import { CustomMouse } from '@wix/motion-presets';
import { canvasPlugin, contextManager, registerCanvasEffects } from '../../src';
import type { CanvasEffect } from '../../src';
import { ripple, spot, tint } from '../../examples/effects';
import {
  clickToPlayConfig,
  galleryConfig,
  introConfig,
  pointerConfig,
  swirlConfig,
} from '../../examples/configs';

type SceneLog = {
  setups: number;
  renders: Record<string, number>[];
  setupAt: number[];
};

const params = new URLSearchParams(location.search);
const example = params.get('example') ?? 'swirl';
const setupDelay = Number(params.get('setupDelay') ?? 0);
const GALLERY_SIZE = 20;

const logs: Record<string, SceneLog> = {};

const logFor = (key: string) => (logs[key] ??= { setups: 0, renders: [], setupAt: [] });

const instrument = <T extends CanvasEffect>(effect: T): T => ({
  ...effect,
  async setup(context: never, options: { params: Record<string, unknown>; root: HTMLElement }) {
    const log = logFor(options.root.dataset.key!);
    await new Promise((resolve) => setTimeout(resolve, setupDelay));
    const renderer = await effect.setup(context, options);
    log.setups++;
    log.setupAt.push(performance.now());
    return {
      render(values: Record<string, number>) {
        log.renders.push({ ...values });
        renderer.render(values);
      },
      destroy: () => renderer.destroy?.(),
    };
  },
});

const withoutSceneReference = (config: InteractConfig): InteractConfig => ({
  ...config,
  interactions: config.interactions.map((interaction) => ({
    ...interaction,
    effects: interaction.effects?.map((effect) => {
      const { $canvas: _reference, ...rest } = effect as Record<string, unknown>;
      return rest as typeof effect;
    }),
  })),
});

const configs: Record<string, () => InteractConfig> = {
  swirl: () => swirlConfig,
  intro: () => introConfig,
  'intro-unheld': () => withoutSceneReference(introConfig),
  click: () => clickToPlayConfig,
  gallery: () => galleryConfig(GALLERY_SIZE),
  pointer: () => pointerConfig,
};

const template = document.querySelector<HTMLTemplateElement>(`#${example.replace('-unheld', '')}`)!;
const app = document.querySelector('#app')!;
app.appendChild(template.content.cloneNode(true));

if (example === 'gallery') {
  const gallery = app.querySelector('.gallery')!;
  for (let index = 0; index < GALLERY_SIZE; index++) {
    const tile = gallery.appendChild(document.createElement('div'));
    tile.className = 'scene';
    tile.dataset.key = `tile-${index}`;
    tile.appendChild(document.createElement('div')).className = 'media';
  }
}

Interact.registerEffects({ CustomMouse } as unknown as Parameters<
  typeof Interact.registerEffects
>[0]);
registerCanvasEffects({
  ripple: instrument(ripple),
  tint: instrument(tint),
  spot: instrument(spot),
});
Interact.use('canvas', canvasPlugin);
Interact.create(configs[example]());
app.querySelectorAll<HTMLElement>('[data-key]').forEach((element) => {
  add(element, element.dataset.key);
});

const canvasOf = (key: string) =>
  document.querySelector<HTMLCanvasElement>(`[data-key="${key}"] canvas`);

const isLiveWebGL = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext('webgl');
  return !!gl && !gl.isContextLost();
};

Object.assign(window, {
  canvasTest: {
    logs,
    state: (key: string) => ({
      should: contextManager.getShouldState(key),
      current: contextManager.getCurrentState(key),
    }),
    canvasCount: (key: string) => document.querySelectorAll(`[data-key="${key}"] canvas`).length,
    liveWebGLCount: () => [...document.querySelectorAll('canvas')].filter(isLiveWebGL).length,
    contextLimit: () => contextManager.contextLimit,
    setups: () => Object.values(logs).reduce((total, log) => total + log.setups, 0),
    pixel: (key: string) => {
      const canvas = canvasOf(key);
      if (!canvas) {
        return null;
      }
      const x = Math.floor(canvas.width / 3);
      const y = Math.floor(canvas.height / 3);
      const gl = canvas.getContext('webgl');
      if (gl) {
        const data = new Uint8Array(4);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return [...data];
      }
      return [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data];
    },
  },
});
