import { Interact } from '@wix/interact/web';
import { generate } from '@wix/interact';
import type { InteractConfig, InteractPlugin, InteractPluginStyleGenerator } from '@wix/interact';
import { splitTextPlugin, splitTextStyle } from '@wix/splittext/plugin';
import { store } from '../store/PlaygroundStore';
import type { RuntimeOptions } from '../types';
import { toPlainConfig } from '../model/operations';
import { ensurePresetsRegistered } from './preset-registry';

interface IInteractElement extends HTMLElement {
  connect(): void;
}

let generatedSheet: CSSStyleSheet | null = null;

let pluginsRegistered = false;

/** SplitText is the one plugin the playground can run; other `$` fields are kept but ignored. */
function ensurePlugins(): void {
  if (pluginsRegistered) return;
  Interact.use('splitText', splitTextPlugin as InteractPlugin);
  pluginsRegistered = true;
}

let currentInstance: Interact | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let stageElement: HTMLElement | null = null;
let paused = false;

export function setStageElement(el: HTMLElement): void {
  stageElement = el;
}

export function getStageElement(): HTMLElement | null {
  return stageElement;
}

export function pauseInteract(): void {
  paused = true;
  if (debounceTimer) clearTimeout(debounceTimer);
  if (currentInstance) {
    currentInstance.destroy();
    currentInstance = null;
    cancelStaleAnimations();
  }
  removeGeneratedCSS();
}

export function resumeInteract(): void {
  paused = false;
  refreshPreview();
}

export function refreshPreview(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  const { previewConfig, runtime } = store.getState();
  apply(previewConfig, runtime);
}

function reconnectShadowElements(): void {
  if (!stageElement?.shadowRoot) return;
  stageElement.shadowRoot.querySelectorAll('interact-element').forEach((el) => {
    (el as IInteractElement).connect();
  });
}

function cancelStaleAnimations(): void {
  if (!stageElement?.shadowRoot) return;
  stageElement.shadowRoot.querySelectorAll('interact-element').forEach((el) => {
    el.getAnimations({ subtree: true }).forEach((anim) => anim.cancel());
  });
}

function removeGeneratedCSS(): void {
  const root = stageElement?.shadowRoot;
  if (!root || !generatedSheet) return;
  root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== generatedSheet);
  generatedSheet = null;
}

function injectGeneratedCSS(css: string): void {
  const root = stageElement?.shadowRoot;
  if (!root) return;

  if (!css) {
    removeGeneratedCSS();
    return;
  }

  if (generatedSheet) {
    generatedSheet.replaceSync(css);
  } else {
    generatedSheet = new CSSStyleSheet();
    generatedSheet.replaceSync(css);
    root.adoptedStyleSheets = [generatedSheet, ...root.adoptedStyleSheets];
  }
}

function apply(config: InteractConfig, runtime: RuntimeOptions): void {
  if (paused) return;

  if (currentInstance) {
    currentInstance.destroy();
    currentInstance = null;
    cancelStaleAnimations();
  }

  removeGeneratedCSS();
  if (config.interactions.length === 0) return;

  ensurePresetsRegistered();
  ensurePlugins();

  // Interact assigns runtime interaction IDs to refs. Keep them out of undo and export.
  const plain = toPlainConfig(config);
  const validConfig: InteractConfig = {
    ...plain,
    interactions: plain.interactions.filter((i) => i.key),
  };
  if (validConfig.interactions.length === 0) return;

  const options = {
    reducedMotionPolicy: runtime.reducedMotionPolicy,
    forceReducedMotion: runtime.forceReducedMotion,
  };
  injectGeneratedCSS(
    generate(validConfig, {
      useFirstChild: true,
      plugins: { splitText: splitTextStyle as InteractPluginStyleGenerator },
      ...options,
    }),
  );

  currentInstance = Interact.create(validConfig, options);

  reconnectShadowElements();
}

function debouncedApply(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    const { previewConfig, runtime } = store.getState();
    apply(previewConfig, runtime);
  }, 100);
}

export function initInteractManager(): void {
  let { previewConfig: previous, runtime: previousRuntime } = store.getState();
  store.addEventListener('state-change', () => {
    const { previewConfig, runtime } = store.getState();
    if (previewConfig === previous && runtime === previousRuntime) return;
    previous = previewConfig;
    previousRuntime = runtime;
    if (!paused) debouncedApply();
  });

  debouncedApply();
}

export function destroyInteractManager(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  if (currentInstance) {
    currentInstance.destroy();
    currentInstance = null;
  }
}
