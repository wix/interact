import { Interact } from '@wix/interact/web';
import { generate } from '@wix/interact';
import type { InteractConfig, InteractPlugin, InteractPluginStyleGenerator } from '@wix/interact';
import { splitTextPlugin, splitTextStyle } from '@wix/splittext/plugin';
import { store } from '../store/PlaygroundStore';
import { toPlainConfig } from '../model/operations';
import { ensurePresetsRegistered } from './preset-registry';

interface IInteractElement extends HTMLElement {
  connect(): void;
}

interface StageElement extends HTMLElement {
  resetScene?(): void;
}

/**
 * Plugins the preview can run, registered with `Interact.use()` and passed to `generate()` from
 * this one table so the runtime and the generated CSS agree. Other `$` fields are kept but ignored.
 */
const PLUGINS: Record<string, { runtime: InteractPlugin; style: InteractPluginStyleGenerator }> = {
  splitText: {
    runtime: splitTextPlugin as InteractPlugin,
    style: splitTextStyle as InteractPluginStyleGenerator,
  },
};

const pluginStyles = Object.fromEntries(
  Object.entries(PLUGINS).map(([name, { style }]) => [name, style]),
);

let setupDone = false;

function ensureSetup(): void {
  if (setupDone) return;
  for (const [name, { runtime }] of Object.entries(PLUGINS)) Interact.use(name, runtime);
  // Without ViewTimeline, scroll scenes fall back to a scroll listener; it must watch the stage.
  Interact.setup({
    scrollOptionsGetter: () => {
      const root = stageElement?.shadowRoot?.querySelector('.viewport');
      return root ? { root } : {};
    },
  });
  setupDone = true;
}

let generatedSheet: CSSStyleSheet | null = null;
let currentInstance: Interact | null = null;
/** What the preview currently runs; a change with the same signature needs no rebuild. */
let appliedSignature: string | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let stageElement: StageElement | null = null;
let paused = false;

export function setStageElement(el: HTMLElement): void {
  stageElement = el;
}

export function getStageElement(): HTMLElement | null {
  return stageElement;
}

/** Stops the live preview, e.g. while picking elements or scrubbing the timeline. */
export function pauseInteract(): void {
  paused = true;
  teardown();
}

export function resumeInteract(): void {
  paused = false;
  apply(true);
}

/** Rebuilds the preview now, even when the config has not changed. */
export function refreshPreview(): void {
  apply(true);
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
  if (!root || !css) return;
  generatedSheet = new CSSStyleSheet();
  generatedSheet.replaceSync(css);
  root.adoptedStyleSheets = [generatedSheet, ...root.adoptedStyleSheets];
}

/**
 * Removes everything the last preview put on the stage. Destroying the instance reverts plugins
 * such as SplitText, but states, `data-interact-*` attributes and inline styles written by
 * effects stay on the elements, so the scene is re-rendered from its template.
 */
function teardown(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  const applied = !!currentInstance || !!generatedSheet;
  currentInstance?.destroy();
  currentInstance = null;
  cancelStaleAnimations();
  removeGeneratedCSS();
  if (applied) stageElement?.resetScene?.();
  appliedSignature = null;
}

function previewInput() {
  const { previewConfig, runtime, activeComponentId } = store.getState();
  // Interact assigns runtime interaction IDs to refs. Keep them out of undo and export.
  const plain = toPlainConfig(previewConfig);
  const config: InteractConfig = {
    ...plain,
    interactions: plain.interactions.filter((i) => i.key),
  };
  const options = {
    reducedMotionPolicy: runtime.reducedMotionPolicy,
    forceReducedMotion: runtime.forceReducedMotion,
  };
  return { config, options, signature: JSON.stringify([activeComponentId, options, config]) };
}

function apply(force = false): void {
  if (paused) return;
  const { config, options, signature } = previewInput();
  if (!force && signature === appliedSignature) return;

  teardown();
  appliedSignature = signature;
  if (config.interactions.length === 0) return;

  ensurePresetsRegistered();
  ensureSetup();
  injectGeneratedCSS(generate(config, { useFirstChild: true, plugins: pluginStyles, ...options }));
  currentInstance = Interact.create(config, options);
  reconnectShadowElements();
}

function debouncedApply(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => apply(), 100);
}

export function initInteractManager(): void {
  let previous = store.getState();
  store.addEventListener('state-change', () => {
    const state = store.getState();
    const relevant =
      state.previewConfig !== previous.previewConfig ||
      state.runtime !== previous.runtime ||
      state.activeComponentId !== previous.activeComponentId;
    previous = state;
    if (relevant && !paused) debouncedApply();
  });

  debouncedApply();
}

export function destroyInteractManager(): void {
  teardown();
}
