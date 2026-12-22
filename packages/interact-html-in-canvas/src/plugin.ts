import { type CanvasEffect, canvasPlugin, registerCanvasEffects } from '@wix/interact-canvas';
import { findSource, htmlCanvasEffect } from './adapter';
import { htmlInCanvasPluginSchema } from './schema';
import { supportsHtmlInCanvas } from './support';
import type { HtmlCanvasEffect, HtmlInCanvasConfig } from './types';

type CanvasPlugin = typeof canvasPlugin;
type Cleanup = () => void;

const CONTAINER_ATTRIBUTE = 'data-html-in-canvas-container';

// biome-ignore lint/suspicious/noExplicitAny: each effect has its own context type.
type AnyHtmlCanvasEffect = HtmlCanvasEffect<any>;

/** Registers effects for `$htmlInCanvas` (and, by the same names, for `$canvas`). */
export const registerHtmlCanvasEffects = (definitions: Record<string, AnyHtmlCanvasEffect>): void =>
  registerCanvasEffects(
    Object.fromEntries(
      Object.entries(definitions).map(([name, effect]) => [
        name,
        htmlCanvasEffect(effect) as CanvasEffect,
      ]),
    ),
  );

const hide = (source: HTMLElement): Cleanup => {
  const value = source.style.getPropertyValue('display');
  const priority = source.style.getPropertyPriority('display');
  source.style.setProperty('display', 'none', 'important');
  return () => source.style.setProperty('display', value, priority);
};

/**
 * The `$htmlInCanvas` plugin, on top of a canvas plugin. Pass the one registered as `canvas`, so
 * that both share scenes and the context budget.
 */
export const createHtmlInCanvasPlugin = (
  canvas: CanvasPlugin = canvasPlugin,
  { supported = supportsHtmlInCanvas }: { supported?: () => boolean } = {},
) => {
  const declare = (
    {
      sceneId,
      effect,
      source: selector,
      container,
      params,
      prepareMargin,
      interactive,
      fit,
      fallback,
    }: HtmlInCanvasConfig,
    root: HTMLElement,
  ) => {
    const source = findSource(root, selector);
    if (!source) {
      console.error(`HTML canvas scene "${sceneId}" has no source "${selector ?? ''}"`);
      return;
    }
    if (!supported()) {
      return fallback === 'hide' ? hide(source) : undefined;
    }

    const scene = {
      sceneId,
      effect,
      prepareMargin,
      params: { ...params, source: selector, interactive, fit },
    };
    const parent = source.parentElement;
    if (container || !parent || parent === root) {
      return canvas({ ...scene, container }, { root });
    }
    // `$canvas` takes a selector and resolves it right away, so the mark can go at once.
    parent.setAttribute(CONTAINER_ATTRIBUTE, '');
    try {
      return canvas({ ...scene, container: `[${CONTAINER_ATTRIBUTE}]` }, { root });
    } finally {
      parent.removeAttribute(CONTAINER_ATTRIBUTE);
    }
  };

  const plugin = (
    value: unknown,
    { root }: { root: HTMLElement },
    // biome-ignore lint/suspicious/noConfusingVoidType: the plugin contract of @wix/interact.
  ): void | Cleanup | Promise<void> => {
    const config = value as HtmlInCanvasConfig;
    if (config.effect) {
      return declare(config, root);
    }
    // Without the API no scene will ever be ready, so waiting for one would never end.
    return supported() ? canvas({ sceneId: config.sceneId }, { root }) : undefined;
  };

  return Object.assign(plugin, { schema: htmlInCanvasPluginSchema });
};

export const htmlInCanvasPlugin = createHtmlInCanvasPlugin();
