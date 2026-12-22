import { add, Interact, type InteractConfig } from '@wix/interact';
import { canvasPlugin, contextManager } from '@wix/interact-canvas';
import { CustomMouse } from '@wix/motion-presets';
import {
  createHtmlInCanvasPlugin,
  type HtmlCanvasEffect,
  type HtmlInCanvasConfig,
  registerHtmlCanvasEffects,
  supportsHtmlInCanvas,
} from '../../src';
import './style.css';

declare module '@wix/interact' {
  interface InteractPluginConfigMap {
    htmlInCanvas: HtmlInCanvasConfig;
  }
}

/** Registers everything, in the order it has to happen, and connects the keyed elements. */
export const start = (
  config: InteractConfig,
  // biome-ignore lint/suspicious/noExplicitAny: each effect has its own context type.
  effects: Record<string, HtmlCanvasEffect<any>>,
) => {
  if (!supportsHtmlInCanvas()) {
    const note = document.createElement('p');
    note.className = 'unsupported';
    note.textContent =
      'This browser has no HTML-in-Canvas, so this is the plain page. Chrome 157 and newer have it.';
    document.querySelector('main')?.prepend(note);
  }
  Interact.registerEffects({ CustomMouse } as unknown as Parameters<
    typeof Interact.registerEffects
  >[0]);
  registerHtmlCanvasEffects(effects);
  Interact.use('canvas', canvasPlugin);
  Interact.use('htmlInCanvas', createHtmlInCanvasPlugin(canvasPlugin));
  Interact.create(config);
  for (const element of document.querySelectorAll<HTMLElement>('[data-interact-key]')) {
    add(element);
  }
  Object.assign(window, { demo: { Interact, contextManager } });
};
