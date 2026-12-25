import {
  getComponent,
  resolveElements,
  targetsForSource,
  type ElementAddress,
} from '@wix/interact-scenes';
import { store, type ChangeDetail, type LearnStore } from '../../store/LearnStore';
import { effectEntry, interactionAt, resolvedEffect } from '../../model/draft';
import type { Obj } from '../../model/paths';
import { Preview } from '../../preview/Preview';

/** The docs' example-control glyphs, as in the playground's stage. */
const ICONS = {
  full: '<svg viewBox="0 0 10.344 10.344" width="10.344" height="10.344" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M0 2.586V0H2.586M0 7.758V10.344H2.586M7.758 10.344H10.344V7.758M10.344 2.586V0H7.758"/></svg>',
  code: '<svg viewBox="0.674 0.335 10.383 7.624" width="10.383" height="7.624" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.61032 0.335333L11.0569 4.14725L7.61032 7.95917"/><path d="M4.12063 0.335333L0.674072 4.14725L4.12063 7.95917"/></svg>',
  replay:
    '<svg viewBox="0 0 12.912 10.974" width="12.912" height="10.974" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.087 3.025L12.087 0L6.042 0L0 0L0 1.316L0 7.947L4.029 7.903L12.912 7.816M9.798 4.658L12.912 7.816L9.798 10.974"/></svg>',
};

const STYLES = /* css */ `
  :host {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: #111111;
    border: 1px solid #34322e;
    border-radius: 12px;
    overflow: hidden;
  }
  /* Fallback where the element Fullscreen API is missing, e.g. iPhone Safari. */
  :host(.fullscreen) {
    position: fixed;
    inset: 0;
    z-index: 40;
    border-radius: 0;
  }
  .viewport {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    background: radial-gradient(#ffffff14 1px, transparent 1px) center / 20px 20px;
  }
  .stage-canvas {
    min-height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: clamp(16px, 3vw, 40px);
  }
  .stage-content {
    container: stage / inline-size;
    width: 100%;
    max-width: 800px;
  }
  interact-element { display: contents; }
  /* What the current step is about: the source while choosing a trigger, the target after. */
  [data-learn-mark] {
    outline: 2px solid #ffd882;
    outline-offset: 3px;
  }
  [data-learn-mark='source'] { outline-style: dashed; }

  .controls {
    flex-shrink: 0;
    align-self: center;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-block: 10px 12px;
  }
  .labels {
    display: flex;
    gap: 3px;
  }
  .labels span {
    width: 82px;
    text-align: center;
    font: 10px/1.1 'Geist', 'Inter', system-ui, sans-serif;
    letter-spacing: 0.02em;
    color: #ffd882;
  }
  .buttons { display: flex; gap: 3px; }
  .buttons button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 82px;
    height: 21px;
    padding: 0;
    border: none;
    border-radius: 3px;
    background: #584d33;
    color: #ffd882;
    cursor: pointer;
  }
  .buttons button:hover { background: #6d5f40; color: #ffe6ab; }
  .buttons button[aria-pressed='true'],
  .buttons button[aria-expanded='true'] { box-shadow: inset 0 0 0 1px #ffd882; }
  .buttons button:focus-visible { outline: 2px solid #ffd882; outline-offset: 2px; }
  @media (pointer: coarse) {
    /* A 44px target without widening the buttons, as in the docs. */
    .buttons button::after { content: ''; position: absolute; inset: -12px 0; }
  }
`;

const POINTER_TRIGGERS = new Set(['hover', 'interest']);
const PRESS_TRIGGERS = new Set(['click', 'activate']);

/**
 * The live example: the lesson's scene in a shadow root, running the draft through Interact, with
 * Full screen, Code and Replay below it so they never cover the scene.
 */
export class LearnStage extends HTMLElement {
  store: LearnStore = store;
  private preview: Preview;
  private sceneCleanup?: () => void;
  private sceneId: string | null = null;
  private debounce?: ReturnType<typeof setTimeout>;
  private replayTimers: ReturnType<typeof setTimeout>[] = [];
  private onChange = (event: Event) =>
    this.update((event as CustomEvent<ChangeDetail>).detail.kind);
  private onFullscreenChange = () => this.syncFullscreen();

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${STYLES}</style>
      <style id="generated-css"></style>
      <style id="scene-css"></style>
      <div class="viewport">
        <div class="stage-canvas"><div class="stage-content"></div></div>
      </div>
      <div class="controls">
        <div class="labels" aria-hidden="true"><span>Full screen</span><span>Code</span><span>Replay</span></div>
        <div class="buttons">
          <button type="button" id="fullscreen" aria-label="Full screen preview" aria-pressed="false">${ICONS.full}</button>
          <button type="button" id="code" aria-label="Code" aria-expanded="true">${ICONS.code}</button>
          <button type="button" id="replay" aria-label="Replay">${ICONS.replay}</button>
        </div>
      </div>
    `;
    this.preview = new Preview({
      root,
      get viewport() {
        return root.querySelector('.viewport');
      },
      remount: () => this.mountScene(),
      setGeneratedCss: (css) => {
        root.getElementById('generated-css')!.textContent = css;
      },
    });
    root.getElementById('fullscreen')!.addEventListener('click', () => this.toggleFullscreen());
    root.getElementById('code')!.addEventListener('click', () => {
      if (this.isFullscreen) this.toggleFullscreen();
      this.store.toggleCode();
    });
    root.getElementById('replay')!.addEventListener('click', () => this.replay());
    this.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.classList.contains('fullscreen')) {
        event.stopPropagation();
        this.toggleFullscreen();
      }
    });
    // Scene links are placeholders; following them would change the app's URL.
    root.querySelector('.stage-content')!.addEventListener('click', (event) => {
      if ((event.target as Element).closest?.('a[href^="#"]')) event.preventDefault();
    });
  }

  private get content(): HTMLElement {
    return this.shadowRoot!.querySelector<HTMLElement>('.stage-content')!;
  }

  connectedCallback(): void {
    this.store.addEventListener('change', this.onChange);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    this.update('lesson');
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    clearTimeout(this.debounce);
    this.replayTimers.forEach(clearTimeout);
    this.preview.stop();
    this.sceneCleanup?.();
  }

  private update(kind: ChangeDetail['kind']): void {
    const state = this.store.getState();
    if (this.sceneId !== state.lessonId) {
      this.preview.stop();
      this.showScene(state.lessonId);
    }
    if (kind === 'config' || kind === 'runtime' || kind === 'lesson') {
      clearTimeout(this.debounce);
      this.debounce = setTimeout(() => this.run(), 100);
    }
    this.shadowRoot!.getElementById('code')!.setAttribute('aria-expanded', String(state.codeOpen));
    this.mark();
  }

  /** Runs the draft now. A config identical to the running one is left playing. */
  run(force = false): void {
    clearTimeout(this.debounce);
    const { draft, forceReducedMotion } = this.store.getState();
    this.preview.run(draft.config, { forceReducedMotion }, force);
    this.mark();
  }

  private showScene(id: string): void {
    this.sceneId = id;
    const definition = getComponent(id);
    // The scene's own CSS comes after the generated CSS, as in the playground.
    this.shadowRoot!.getElementById('scene-css')!.textContent = definition?.css ?? '';
    this.mountScene();
  }

  private mountScene(): void {
    this.sceneCleanup?.();
    this.sceneCleanup = undefined;
    const definition = getComponent(this.sceneId ?? '');
    this.content.innerHTML = definition?.html ?? '';
    if (definition) this.sceneCleanup = definition.setup?.(this.content);
  }

  /** The elements the focused interaction listens on. */
  private sources(): Element[] {
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    return interaction ? resolveElements(this.shadowRoot!, interaction as ElementAddress) : [];
  }

  /** Outlines the source on the Trigger step and the target on the Target step. */
  private mark(): void {
    this.content
      .querySelectorAll('[data-learn-mark]')
      .forEach((el) => el.removeAttribute('data-learn-mark'));
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    if (!interaction) return;
    if (draft.step === 'trigger') {
      this.sources().forEach((el) => el.setAttribute('data-learn-mark', 'source'));
    } else if (draft.step === 'target') {
      const target = effectEntry(draft.config, draft.focus);
      if (!target) return;
      targetsForSource(
        this.shadowRoot!,
        interaction as ElementAddress,
        target as ElementAddress,
        0,
      ).forEach((el) => el.setAttribute('data-learn-mark', 'target'));
    }
  }

  /**
   * Plays the focused interaction again without the gesture: enter then leave for hover and
   * interest, a click there and back for click and activate. Never required to move on.
   */
  replay(): void {
    this.replayTimers.forEach(clearTimeout);
    this.replayTimers = [];
    this.run();
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    const source = this.sources()[0];
    if (!interaction || !source) return;
    const trigger = String(interaction.trigger);
    const effects = Array.isArray(interaction.effects) ? interaction.effects : [];
    const longest = Math.max(
      0,
      ...effects.map((_, effect) => {
        const resolved = resolvedEffect(draft.config, {
          interaction: draft.focus.interaction,
          effect,
        }) as Obj;
        return Number(resolved?.duration ?? 0) + Number(resolved?.delay ?? 0);
      }),
    );
    const later = (fn: () => void) => this.replayTimers.push(setTimeout(fn, longest + 250));
    if (POINTER_TRIGGERS.has(trigger)) {
      source.dispatchEvent(new MouseEvent('mouseenter'));
      later(() => {
        if (!source.matches(':hover')) source.dispatchEvent(new MouseEvent('mouseleave'));
      });
    } else if (PRESS_TRIGGERS.has(trigger)) {
      // Interact skips clicks without a click count as keyboard-made; it handles keys itself.
      const click = () =>
        source.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
        );
      click();
      later(click);
    }
  }

  get isFullscreen(): boolean {
    return document.fullscreenElement === this || this.classList.contains('fullscreen');
  }

  toggleFullscreen(): void {
    if (document.fullscreenElement === this) {
      void document.exitFullscreen();
    } else if (this.classList.contains('fullscreen')) {
      this.classList.remove('fullscreen');
      this.syncFullscreen();
    } else if (document.fullscreenEnabled && this.requestFullscreen) {
      this.requestFullscreen().catch(() => this.fallbackFullscreen());
    } else {
      this.fallbackFullscreen();
    }
  }

  private fallbackFullscreen(): void {
    this.classList.add('fullscreen');
    this.syncFullscreen();
  }

  private syncFullscreen(): void {
    const button = this.shadowRoot!.getElementById('fullscreen')!;
    const wasOn = button.getAttribute('aria-pressed') === 'true';
    const on = this.isFullscreen;
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen preview');
    if (wasOn && !on) button.focus({ preventScroll: true });
  }
}

if (!customElements.get('learn-stage')) customElements.define('learn-stage', LearnStage);
