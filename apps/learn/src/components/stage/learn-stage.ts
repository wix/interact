import {
  address,
  getComponent,
  resolveElements,
  targetsForSource,
  type ComponentKey,
  type ElementAddress,
} from '@wix/interact-scenes';
import { store, type ChangeDetail, type LearnStore, type PickRole } from '../../store/LearnStore';
import {
  effectSlots,
  interactionAt,
  resolvedEffect,
  sceneKeyFor,
  setSource,
  setTarget,
  targetRef,
} from '../../model/draft';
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
    position: relative;
    min-height: 0;
    /* Sizes the scroll run-up below to the visible height of the example. */
    container-type: size;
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
  /* A viewport-height run-up before and after the scene, so it really enters and leaves view. */
  :host(.scroll-mode) .stage-canvas { padding-block: 100cqh; }
  .scroll-hint {
    position: sticky;
    top: 0;
    z-index: 1;
    height: 0;
    display: none;
    justify-content: center;
    pointer-events: none;
  }
  :host(.scroll-mode) .scroll-hint { display: flex; }
  .scroll-hint span {
    height: max-content;
    margin-top: 10px;
    padding: 4px 10px;
    border: 1px solid #34322e;
    border-radius: 999px;
    background: #1c1b19;
    color: #c9c3b8;
    font: 12px/1.3 'Inter', system-ui, sans-serif;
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
  /* Inside the element, so a photo in a clipping frame still shows it, as in the playground. */
  [data-learn-mark='target'],
  .picking [data-learn-pick] { outline-offset: -3px; }

  /* Pick: every element the step can choose is outlined thinly, the one under the pointer fully. */
  .picking { cursor: crosshair; }
  .picking [data-learn-pick] { outline: 1px dashed #ffd882; }
  .picking [data-learn-pick='current'] { outline: 2px solid #ffd882; }
  .picking [data-learn-pick='hover'] {
    outline: 2px solid #ffe6ab;
    background-color: rgb(255 216 130 / 0.12);
  }
  .viewport:focus-visible { outline: 2px solid #ffd882; outline-offset: -2px; }

  /* Pick's instructions stay with the example, where touch users have no Escape key. */
  .pick-bar {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 8px 12px 0;
    font: 13px/1.3 'Inter', system-ui, sans-serif;
    color: #ffd882;
  }
  .pick-bar[hidden] { display: none; }
  .pick-bar button {
    min-height: 28px;
    padding: 0 12px;
    border: 1px solid #ffd882;
    border-radius: 999px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .pick-bar button:focus-visible { outline: 2px solid #ffd882; outline-offset: 2px; }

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
const SCROLL_TRIGGERS = new Set(['viewEnter', 'viewProgress']);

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
  /** The role Pick is choosing for, while the preview is paused for it. */
  private picking: PickRole | null = null;
  /** The scene key under the pointer while picking. */
  private hovered?: string;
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
      <div class="viewport" tabindex="0" role="region" aria-label="Live example">
        <div class="scroll-hint"><span>Scroll down inside the example to play it</span></div>
        <div class="stage-canvas"><div class="stage-content"></div></div>
      </div>
      <div class="pick-bar" hidden>
        <span></span>
        <button type="button" id="stop-pick">Stop</button>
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
    root.getElementById('stop-pick')!.addEventListener('click', () => this.store.setPicking(null));
    this.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.classList.contains('fullscreen')) {
        event.stopPropagation();
        this.toggleFullscreen();
      }
    });
    const content = root.querySelector('.stage-content')!;
    // Captured, so while picking the scene never sees the click.
    content.addEventListener(
      'click',
      (event) => {
        if (this.picking) {
          event.preventDefault();
          event.stopPropagation();
          this.pickAt(event.composedPath());
          return;
        }
        // Scene links are placeholders; following them would change the app's URL.
        if ((event.target as Element).closest?.('a[href^="#"]')) event.preventDefault();
      },
      true,
    );
    content.addEventListener('pointerover', (event) => {
      if (this.picking) this.hoverAt(event.composedPath());
    });
    content.addEventListener('pointerleave', () => this.hoverAt([]));
  }

  private onPickKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.picking) return;
    // Escape ends Pick before it leaves the fallback full screen.
    event.stopPropagation();
    this.store.setPicking(null);
  };

  private get content(): HTMLElement {
    return this.shadowRoot!.querySelector<HTMLElement>('.stage-content')!;
  }

  connectedCallback(): void {
    this.store.addEventListener('change', this.onChange);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('keydown', this.onPickKey, true);
    this.update('lesson');
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('keydown', this.onPickKey, true);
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
    if (state.picking !== this.picking) {
      const wasPicking = !!this.picking;
      this.picking = state.picking;
      this.syncPickBar();
      if (!this.picking) this.resume();
      else if (!wasPicking) this.pause();
    }
    if (kind === 'config' || kind === 'runtime' || kind === 'lesson') {
      clearTimeout(this.debounce);
      this.debounce = setTimeout(() => this.run(), 100);
    }
    this.shadowRoot!.getElementById('code')!.setAttribute('aria-expanded', String(state.codeOpen));
    this.syncScrollMode();
    this.mark();
  }

  /**
   * Scroll triggers get room to scroll: the scene starts below the fold and can scroll out of
   * view again. A list inside a scene that scrolls itself, like the carousel track, needs none.
   */
  private syncScrollMode(): void {
    const { draft, lessonId } = this.store.getState();
    const scroller = getComponent(lessonId)?.innerScroller;
    const on = draft.config.interactions.some(
      (i) => SCROLL_TRIGGERS.has(i.trigger) && !(scroller && i.listContainer === scroller),
    );
    if (on === this.classList.contains('scroll-mode')) return;
    this.classList.toggle('scroll-mode', on);
    this.viewport.scrollTo?.({ top: 0 });
  }

  private get viewport(): HTMLElement {
    return this.shadowRoot!.querySelector<HTMLElement>('.viewport')!;
  }

  /** Runs the draft now. A config identical to the running one is left playing. */
  run(force = false): void {
    clearTimeout(this.debounce);
    // Pick shows the scene at rest; the preview comes back when it ends.
    if (this.picking) return;
    const { draft, forceReducedMotion, allowA11yTriggers } = this.store.getState();
    this.preview.run(draft.config, { forceReducedMotion, allowA11yTriggers }, force);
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
    // While picking, the scene shows its best state, e.g. a disclosure open, as in the gallery.
    if (definition && this.picking) definition.still?.(this.content);
  }

  /**
   * Stops the preview so hovering to pick plays nothing, and outlines what can be picked. Brings
   * the example into view, since on narrow screens the Pick button sits below it.
   */
  private pause(): void {
    clearTimeout(this.debounce);
    this.replayTimers.forEach(clearTimeout);
    this.preview.stop();
    // stop() only remounts a scene the preview touched; Pick wants the still state either way.
    this.mountScene();
    this.content.classList.add('picking');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  private syncPickBar(): void {
    const bar = this.shadowRoot!.querySelector<HTMLElement>('.pick-bar')!;
    // Stopping from the bar hands focus back to the button that started Pick.
    const fromBar = this.shadowRoot!.activeElement?.id === 'stop-pick';
    bar.hidden = !this.picking;
    bar.querySelector('span')!.textContent = this.picking
      ? `Picking the ${this.picking}: click or tap an element.`
      : '';
    if (!this.picking && fromBar) document.getElementById('pick')?.focus();
  }

  private resume(): void {
    this.content.classList.remove('picking');
    this.mountScene();
    this.run(true);
  }

  /** The scene keys the current step can pick, in the lesson's order of preference. */
  private candidates(): ComponentKey[] {
    const { lesson, lessonId } = this.store.getState();
    const keys = getComponent(lessonId)?.keys ?? [];
    const ids = (this.picking === 'source' ? lesson?.sources : lesson?.targets) ?? [];
    if (!ids.length) return keys;
    return ids.flatMap((id) => keys.filter((key) => key.key === id));
  }

  /** The candidate key an event path lands on: the innermost element that is a candidate. */
  private keyAt(path: EventTarget[]): ComponentKey | undefined {
    const candidates = this.candidates().map((key) => ({
      key,
      elements: resolveElements(this.shadowRoot!, address(key)),
    }));
    for (const node of path) {
      if (node === this.content) break;
      if (!(node instanceof Element)) continue;
      const hit = candidates.find(({ elements }) => elements.includes(node));
      if (hit) return hit.key;
    }
    return undefined;
  }

  private hoverAt(path: EventTarget[]): void {
    const id = this.picking ? this.keyAt(path)?.key : undefined;
    if (id !== this.hovered) {
      this.hovered = id;
      this.mark();
    }
  }

  /** Sets the picked element as the source or target, then ends Pick and plays the result. */
  private pickAt(path: EventTarget[]): void {
    const key = this.keyAt(path);
    if (!key || !this.picking) return;
    const { draft, lessonId } = this.store.getState();
    const role = this.picking;
    const edit =
      role === 'source'
        ? setSource(draft.config, draft.focus, lessonId, key.key)
        : setTarget(draft.config, draft.focus, lessonId, key.key);
    this.store.apply(edit);
    this.store.setPicking(null);
    // Back to the list that makes the same choice, now showing what was picked.
    document.getElementById(role === 'source' ? 'trigger-source' : 'target-element')?.focus();
  }

  /** The elements the focused interaction listens on. */
  private sources(): Element[] {
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    return interaction ? resolveElements(this.shadowRoot!, interaction as ElementAddress) : [];
  }

  /** Outlines the source on the Trigger step and the target on the Target step. */
  private mark(): void {
    this.content.querySelectorAll('[data-learn-mark], [data-learn-pick]').forEach((el) => {
      el.removeAttribute('data-learn-mark');
      el.removeAttribute('data-learn-pick');
    });
    if (this.picking) return this.markCandidates();
    this.hovered = undefined;
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    if (!interaction) return;
    if (draft.step === 'trigger') {
      this.sources().forEach((el) => el.setAttribute('data-learn-mark', 'source'));
    } else if (draft.step === 'target') {
      const target = targetRef(draft.config, draft.focus);
      if (!target) return;
      targetsForSource(
        this.shadowRoot!,
        interaction as ElementAddress,
        target as ElementAddress,
        0,
      ).forEach((el) => el.setAttribute('data-learn-mark', 'target'));
    }
  }

  /** Outlines what Pick can choose, the current choice and the one under the pointer. */
  private markCandidates(): void {
    const { draft, lessonId } = this.store.getState();
    const ref =
      this.picking === 'source'
        ? interactionAt(draft.config, draft.focus)
        : targetRef(draft.config, draft.focus);
    const current = sceneKeyFor(lessonId, ref);
    for (const key of this.candidates()) {
      const state =
        key.key === this.hovered ? 'hover' : key.key === current?.key ? 'current' : 'candidate';
      for (const el of resolveElements(this.shadowRoot!, address(key))) {
        // An element two keys share keeps the stronger mark.
        const had = el.getAttribute('data-learn-pick');
        if (had !== 'hover' && had !== 'current') el.setAttribute('data-learn-pick', state);
      }
    }
  }

  /**
   * Plays the focused interaction again without the gesture: enter then leave for hover and
   * interest, a click there and back for click and activate, a fresh run scrolled back into view
   * for scroll triggers. Never required to move on.
   */
  replay(): void {
    // Replay wants the preview, so it ends Pick, which runs the draft again.
    if (this.picking) this.store.setPicking(null);
    this.replayTimers.forEach(clearTimeout);
    this.replayTimers = [];
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    const trigger = String(interaction?.trigger ?? '');
    if (!POINTER_TRIGGERS.has(trigger) && !PRESS_TRIGGERS.has(trigger)) {
      // A view trigger plays once per entry and a chain from its start: run everything afresh.
      this.run(true);
      if (this.classList.contains('scroll-mode')) this.replayScroll(trigger === 'viewProgress');
      return;
    }
    this.run();
    const source = this.sources()[0];
    if (!interaction || !source) return;
    const longest = Math.max(
      0,
      ...effectSlots(draft.config, draft.focus.interaction).map((slot) => {
        const resolved = resolvedEffect(draft.config, slot) as Obj;
        return Number(resolved?.duration ?? 0) + Number(resolved?.delay ?? 0);
      }),
    );
    const later = (fn: () => void) => this.replayTimers.push(setTimeout(fn, longest + 250));
    if (POINTER_TRIGGERS.has(trigger)) {
      source.dispatchEvent(new MouseEvent('mouseenter'));
      later(() => {
        if (!source.matches(':hover')) source.dispatchEvent(new MouseEvent('mouseleave'));
      });
    } else {
      // Interact skips clicks without a click count as keyboard-made; it handles keys itself.
      const click = () =>
        source.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
        );
      click();
      later(click);
    }
  }

  /**
   * Back above the scene, then scrolls it into view, or for a scroll-linked effect right
   * through it, so the whole range plays.
   */
  private replayScroll(through: boolean): void {
    const viewport = this.viewport;
    viewport.scrollTo?.({ top: 0 });
    this.replayTimers.push(
      setTimeout(() => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';
        const content = this.content;
        const top = through
          ? viewport.scrollHeight - viewport.clientHeight
          : content.offsetTop + content.offsetHeight / 2 - viewport.clientHeight / 2;
        viewport.scrollTo?.({ top: Math.max(0, top), behavior });
      }, 300),
    );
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
