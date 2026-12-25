import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState, Action } from '../../types';
import {
  address,
  getComponent,
  matchesKey,
  resolveElements,
  type ComponentKey,
} from '@wix/interact-scenes';
import {
  isPreviewPaused,
  pauseInteract,
  refreshPreview,
  resumeInteract,
} from '../../interact/InteractManager';
import { patch, select, setBottomPanel, setRuntime } from '../../store/actions';
import { nodeKind, ownerInteraction, resolveNode, type Obj } from '../../model/entities';
import { HIGHLIGHT_EVENT, type HighlightDetail } from '../inspector/match-note';

const SCROLL_TRIGGERS = ['viewEnter', 'viewProgress'];

/**
 * Scroll triggers need a tall stage: the selected interaction's trigger decides, or any when none
 * is selected. Items of a list that scrolls inside the scene (a carousel track) need none.
 */
function scrollMode(state: PlaygroundState): boolean {
  const scroller = getComponent(state.activeComponentId)?.innerScroller;
  const needsRoom = (i: PlaygroundState['config']['interactions'][number] | undefined) =>
    !!i && SCROLL_TRIGGERS.includes(i.trigger) && !(scroller && i.listContainer === scroller);
  const owner = ownerInteraction(state.selection);
  if (owner != null) return needsRoom(state.config.interactions[owner]);
  return state.config.interactions.some(needsRoom);
}

function selectedEffectPath(state: PlaygroundState) {
  const path = state.selection?.path;
  return path && nodeKind(path) === 'effect' && path[0] !== 'effects' ? path : null;
}

/** The docs' example-control glyphs (apps/docs/design-system/docs/docs-example-controls.js). */
const ICONS = {
  full: '<svg viewBox="0 0 10.344 10.344" width="10.344" height="10.344" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M0 2.586V0H2.586M0 7.758V10.344H2.586M7.758 10.344H10.344V7.758M10.344 2.586V0H7.758"/></svg>',
  code: '<svg viewBox="0.674 0.335 10.383 7.624" width="10.383" height="7.624" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.61032 0.335333L11.0569 4.14725L7.61032 7.95917"/><path d="M4.12063 0.335333L0.674072 4.14725L4.12063 7.95917"/></svg>',
  replay:
    '<svg viewBox="0 0 12.912 10.974" width="12.912" height="10.974" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.087 3.025L12.087 0L6.042 0L0 0L0 1.316L0 7.947L4.029 7.903L12.912 7.816M9.798 4.658L12.912 7.816L9.798 10.974"/></svg>',
};

export class PgStage extends BaseComponent {
  private _activeComponentId: string | null = null;
  private _librarySheet: CSSStyleSheet | null = null;
  private _sceneCleanup?: () => void;
  private _sizeObserver?: ResizeObserver;
  private picking = false;
  private picked?: ComponentKey;
  private pickedIndex = 0;
  private replayTimer?: ReturnType<typeof setTimeout>;
  private onFullscreenChange = () => this._syncFullscreen();

  /** The list item the preview acts on: picked on the stage, or the first one. */
  get activeItem(): number {
    return this.pickedIndex;
  }

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: flex;
        flex-direction: column;
        background: var(--pg-color-bg-primary);
        position: relative;
      }
      /* Fallback where the element Fullscreen API is missing, e.g. iPhone Safari. */
      :host(.fullscreen) {
        position: fixed;
        inset: 0;
        z-index: var(--pg-z-modal);
      }
      :host([data-mode='try']) .controls,
      :host([data-mode='try']) .selection { display: none; }

      /* Full screen · Code · Replay, styled as on the docs' visual examples, in a row below the
         scene so they never cover it. Fixed px keeps them legible and pressable at any size. */
      .vx-controls {
        --u: 1px;
        flex-shrink: 0;
        align-self: center;
        display: flex;
        flex-direction: column;
        gap: calc(3 * var(--u));
        padding-block: 10px 12px;
      }
      .vx-labels {
        display: flex;
        gap: calc(3 * var(--u));
        align-items: center;
        height: calc(20.87 * var(--u));
        background: var(--pg-color-bg-primary);
        border-radius: calc(3 * var(--u));
      }
      .vx-labels span {
        width: calc(81.9 * var(--u));
        text-align: center;
        font-family: var(--pg-font-example);
        font-size: calc(9.85 * var(--u));
        line-height: 1.08;
        letter-spacing: 0.02em;
        color: var(--pg-color-accent);
        white-space: nowrap;
      }
      .vx-buttons {
        display: flex;
        gap: calc(3 * var(--u));
        pointer-events: auto;
      }
      .vx-buttons button {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: calc(81.9 * var(--u));
        height: calc(20.87 * var(--u));
        padding: 0;
        border: none;
        border-radius: calc(3 * var(--u));
        background: var(--pg-color-accent-fill);
        color: var(--pg-color-accent);
        cursor: pointer;
      }
      .vx-buttons button:hover { background: var(--pg-color-accent-fill-hover); color: var(--pg-color-accent-hover); }
      .vx-buttons button:active { background: #453b26; }
      .vx-buttons button[aria-pressed='true'],
      .vx-buttons button[aria-expanded='true'] { box-shadow: inset 0 0 0 1px var(--pg-color-accent); }
      .vx-buttons button:focus-visible { outline: 2px solid var(--pg-color-accent); outline-offset: 2px; }
      .vx-buttons svg { display: block; overflow: visible; width: calc(var(--w) * var(--u)); height: auto; }
      .vx-buttons svg path { vector-effect: non-scaling-stroke; }
      @media (pointer: coarse) {
        /* A 44px target without widening the buttons, as in the docs. */
        .vx-buttons button::after {
          content: '';
          position: absolute;
          inset: calc((20.87 * var(--u) - 44px) / 2) 0;
        }
      }
      @media (pointer: coarse) and (min-width: 360px) {
        .vx-controls { --u: 1.2px; }
      }

      .controls, .selection {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 8px;
        background: var(--pg-color-bg-secondary);
        border-block-end: 1px solid var(--pg-color-border);
        font-size: var(--pg-font-size-sm);
      }
      .controls button, .selection button { padding-inline: 8px; }
      /* On a phone the stage is pinned at a fixed height: keep its tools to one scrolling row. */
      @media (max-width: 900px) {
        .controls { flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; scrollbar-width: none; }
        .controls > * { flex-shrink: 0; }
        #size { display: none; }
      }
      .controls label { display: flex; align-items: center; gap: 4px; }
      input { accent-color: var(--pg-color-accent); }
      .pg-select { width: auto; }
      .selection[hidden] { display: none; }
      output { color: var(--pg-color-accent); overflow-wrap: anywhere; }
      #size {
        color: var(--pg-color-text-muted);
        font-family: var(--pg-font-mono);
        font-size: var(--pg-font-size-xs);
        cursor: help;
      }
      .viewport {
        container-type: size;
        overflow: auto;
        flex: 1;
        overscroll-behavior: contain;
        background: radial-gradient(#ffffff14 1px, transparent 1px) center / 20px 20px;
      }
      .picking { cursor: crosshair; }
      .picking [data-picked] {
        outline: 2px solid var(--pg-color-accent);
        outline-offset: -3px;
      }
      .picking [data-picked="match"] {
        outline-style: dashed;
        outline-width: 1px;
      }

      .stage-canvas {
        min-height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: clamp(12px, 2vw, 32px);
      }

      /* A viewport-height run-up before and after the scene, so it really enters and leaves view. */
      :host(.scroll-mode) .stage-canvas {
        padding-block: calc((var(--stage-height-multiplier, 3) - 1) * 50cqh);
      }

      .scroll-hint {
        position: sticky;
        top: 0;
        height: 0;
        z-index: 1;
        display: none;
        justify-content: center;
        pointer-events: none;
      }
      :host(.scroll-mode) .scroll-hint { display: flex; }
      .scroll-hint span {
        margin: 10px 12px 0;
        padding: 4px 10px;
        border-radius: 999px;
        background: var(--pg-color-bg-tertiary);
        border: 1px solid var(--pg-color-border);
        color: var(--pg-color-text-secondary);
        font-size: var(--pg-font-size-xs);
        text-align: center;
        overflow-wrap: anywhere;
        height: max-content;
      }

      .stage-content {
        container: stage / inline-size;
        width: 100%;
        max-width: var(--preview-width, 800px);
      }

      interact-element {
        display: contents;
      }

      .stage-content.sticky {
        position: sticky;
      }

      .empty-state {
        color: var(--pg-color-text-muted);
        font-size: var(--pg-font-size-lg);
        text-align: center;
      }

      .empty-state p {
        margin-top: var(--pg-space-2);
        font-size: var(--pg-font-size-sm);
      }
    `;
  }

  protected render(state: PlaygroundState): void {
    if (!this.shadowRoot!.querySelector('.stage-canvas')) {
      this.shadowRoot!.innerHTML = `
        <div class="controls">
          <button class="pg-button pg-button--secondary" id="pick" aria-pressed="false">Pick</button>
          <button class="pg-button pg-button--secondary" id="play" aria-pressed="true">Play</button>
          <button class="pg-button pg-button--secondary" id="reset" title="Reset preview">Reset</button>
          <label>Stage width <select class="pg-select" id="width" aria-label="Stage width">
            <option value="800px">Auto</option><option value="100%">Fill</option><option>1024px</option><option>768px</option><option>600px</option><option>375px</option>
          </select></label>
          <output id="size" title="Scenes respond to the stage width through container queries. Media queries and media conditions in the config use the browser window."></output>
          <label><input type="checkbox" id="reduce">Reduced motion</label>
          <label title="Instance default for reducedMotionPolicy, passed to Interact.create() and generate()">Default policy
            <select class="pg-select" id="policy" aria-label="Default reduced-motion policy">
              <option value="collapse">collapse</option><option value="ignore">ignore</option><option value="cancel">cancel</option>
            </select></label>
        </div>
        <div class="selection" hidden>
          <select class="pg-select" id="element" aria-label="Pick element"></select>
          <output></output>
          <button class="pg-button pg-button--secondary" id="source">Set source</button>
          <button class="pg-button" id="target">Set target</button>
          <button class="pg-button" id="hover">Apply hover</button>
        </div>
        <div class="viewport">
          <div class="scroll-hint"><span>Scroll the stage to move the scene through view · Replay runs the entry</span></div>
          <div class="stage-canvas">
            <div class="stage-content"></div>
          </div>
        </div>
        <div class="vx-controls">
          <div class="vx-labels" aria-hidden="true"><span>Full screen</span><span>Code</span><span>Replay</span></div>
          <div class="vx-buttons">
            <button type="button" id="fullscreen" aria-label="Full screen preview" aria-pressed="false" style="--w:10.344">${ICONS.full}</button>
            <button type="button" id="code" aria-label="Code" aria-expanded="false" style="--w:10.383">${ICONS.code}</button>
            <button type="button" id="replay" aria-label="Replay" style="--w:12.912">${ICONS.replay}</button>
          </div>
        </div>
      `;
      this._bindControls();
      this._observeSize();
    }

    this._renderComponent(state.activeComponentId);
    this._syncRuntime(state);
    this._syncScrollPreview(state);
  }

  connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener(HIGHLIGHT_EVENT, this.onHighlightAddress);
  }

  /** Outlines what an inspector address matches, in Pick mode, whether or not it is a library choice. */
  private onHighlightAddress = (event: Event): void => {
    const ref = (event as CustomEvent<HighlightDetail>).detail;
    const key: ComponentKey = this.keys.find((k) => matchesKey(k, ref)) ?? {
      key: '',
      label: 'Custom',
      parentKey: ref.key,
      listContainer: ref.listContainer,
      listItemSelector: ref.listItemSelector,
      selector: ref.selector,
    };
    if (!this.picking) this._setPicking(true);
    this._highlight(key);
  };

  disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener(HIGHLIGHT_EVENT, this.onHighlightAddress);
    this._sizeObserver?.disconnect();
    this._sceneCleanup?.();
  }

  /** Plays the selected interaction again from a fresh preview, e.g. after opening the editor. */
  replay(): void {
    this._exitTimeline();
    if (this.picking) this._setPicking(false);
    else refreshPreview();
    this._replay();
  }

  private _exitTimeline(): void {
    if (this.store.getState().bottomPanel === 'timeline')
      this.store.dispatch(setBottomPanel('none'));
  }

  get isFullscreen(): boolean {
    return document.fullscreenElement === this || this.classList.contains('fullscreen');
  }

  toggleFullscreen(): void {
    if (document.fullscreenElement === this) {
      void document.exitFullscreen();
    } else if (this.classList.contains('fullscreen')) {
      this.classList.remove('fullscreen');
      this._syncFullscreen();
    } else if (document.fullscreenEnabled && this.requestFullscreen) {
      this.requestFullscreen().catch(() => this._fallbackFullscreen());
    } else {
      this._fallbackFullscreen();
    }
  }

  private _fallbackFullscreen(): void {
    this.classList.add('fullscreen');
    this._syncFullscreen();
  }

  private _syncFullscreen(): void {
    const button = this.shadowRoot?.getElementById('fullscreen');
    if (!button) return;
    const wasOn = button.getAttribute('aria-pressed') === 'true';
    const on = this.isFullscreen;
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen preview');
    // Leaving full screen returns focus to the control that entered it.
    if (wasOn && !on) button.focus({ preventScroll: true });
  }

  private _syncRuntime(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    root
      .getElementById('code')!
      .setAttribute('aria-expanded', String(state.bottomPanel === 'json'));
    root.querySelector<HTMLInputElement>('#reduce')!.checked = state.runtime.forceReducedMotion;
    root.querySelector<HTMLSelectElement>('#policy')!.value = state.runtime.reducedMotionPolicy;
  }

  protected onStateChange(state: PlaygroundState, action: Action): void {
    if (this._activeComponentId !== state.activeComponentId) {
      this._renderComponent(state.activeComponentId);
    }
    // Selecting a node leaves the preview running; in Pick it moves the highlight (last branch).
    if (state.bottomPanel === 'timeline') {
      this._setPicking(false);
    } else if (!this.picking && action.type === 'SET_BOTTOM_PANEL') {
      this._setPicking(false);
    } else if (
      this.picking &&
      action.type !== 'SET_FIELD' &&
      action.type !== 'PATCH' &&
      action.type !== 'SET_BOTTOM_PANEL'
    ) {
      this._showSelection(state);
    }
    this._syncRuntime(state);
    this._syncScrollPreview(state);
  }

  private _observeSize(): void {
    const content = this.shadowRoot!.querySelector<HTMLElement>('.stage-content')!;
    const output = this.shadowRoot!.getElementById('size')!;
    const update = () => {
      output.textContent = `stage ${Math.round(content.clientWidth)} · window ${window.innerWidth} px`;
    };
    this._sizeObserver = new ResizeObserver(update);
    this._sizeObserver.observe(content);
    update();
  }

  private _bindControls(): void {
    const root = this.shadowRoot!;
    const width = root.querySelector<HTMLSelectElement>('#width')!;
    const reduced = root.querySelector<HTMLInputElement>('#reduce')!;
    const policy = root.querySelector<HTMLSelectElement>('#policy')!;
    const element = root.querySelector<HTMLSelectElement>('#element')!;
    const content = root.querySelector<HTMLElement>('.stage-content')!;
    const exitTimeline = () => this._exitTimeline();
    root.getElementById('pick')!.onclick = () => {
      exitTimeline();
      this._setPicking(true);
    };
    root.getElementById('play')!.onclick = () => {
      exitTimeline();
      this._setPicking(false);
    };
    root.getElementById('replay')!.onclick = () => this.replay();
    root.getElementById('fullscreen')!.onclick = () => this.toggleFullscreen();
    root.getElementById('code')!.onclick = () => {
      // The code panel sits beside the stage, so full screen would hide it.
      if (this.isFullscreen) this.toggleFullscreen();
      const open = this.store.getState().bottomPanel === 'json';
      this.store.dispatch(setBottomPanel(open ? 'none' : 'json'));
    };
    this.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.classList.contains('fullscreen')) {
        event.stopPropagation();
        this.toggleFullscreen();
      }
    });
    root.getElementById('reset')!.onclick = () => {
      clearTimeout(this.replayTimer);
      this.pickedIndex = 0;
      exitTimeline();
      this._setPicking(false);
      width.selectedIndex = 0;
      this.style.removeProperty('--preview-width');
      root.querySelector('.viewport')!.scrollTo(0, 0);
      this.store.dispatch(
        setRuntime({ forceReducedMotion: false, reducedMotionPolicy: 'collapse' }),
      );
      refreshPreview();
    };
    reduced.onchange = () => {
      exitTimeline();
      this._setPicking(false);
      this.store.dispatch(setRuntime({ forceReducedMotion: reduced.checked }));
    };
    policy.onchange = () => this.store.dispatch(setRuntime({ reducedMotionPolicy: policy.value }));
    width.onchange = () => this.style.setProperty('--preview-width', width.value);
    element.onchange = () => this._highlight(this.keys[element.selectedIndex]);
    root.getElementById('source')!.onclick = () => this._assign(false);
    root.getElementById('target')!.onclick = () => this._assign(true);
    root.getElementById('hover')!.onclick = () => {
      this.store.dispatch({ type: 'ADD_CARD_HOVER' });
      this._setPicking(false);
      root.getElementById('play')!.focus({ preventScroll: true });
      this._replay();
    };
    content.addEventListener(
      'click',
      (event) => {
        if (!this.picking) {
          // Scene links are placeholders; following them would change the playground URL.
          const link = (event.target as Element).closest?.('a[href^="#"]');
          if (link) event.preventDefault();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        for (const node of event.composedPath()) {
          if (node === content) break;
          if (!(node instanceof Element)) continue;
          for (const key of this.keys) {
            const index = this._matches(key).indexOf(node);
            if (index !== -1) {
              this._highlight(key, index);
              return;
            }
          }
        }
      },
      true,
    );
  }

  private get keys() {
    return getComponent(this._activeComponentId ?? '')?.keys ?? [];
  }

  private _matches(key: ComponentKey): Element[] {
    return resolveElements(this.shadowRoot!, address(key));
  }

  private _setPicking(picking: boolean): void {
    const root = this.shadowRoot!;
    if (this.picking !== picking) {
      this.picking = picking;
      if (picking) pauseInteract();
      else if (this.store.getState().bottomPanel !== 'timeline') resumeInteract();
    }
    root.getElementById('pick')!.setAttribute('aria-pressed', String(picking));
    root
      .getElementById('play')!
      .setAttribute(
        'aria-pressed',
        String(!picking && this.store.getState().bottomPanel !== 'timeline'),
      );
    root.querySelector<HTMLElement>('.selection')!.hidden = !picking;
    root.querySelector('.stage-content')!.classList.toggle('picking', picking);
    if (picking) this._showSelection(this.store.getState());
    else this._clearHighlights();
  }

  private _showSelection(state: PlaygroundState): void {
    const owner = ownerInteraction(state.selection);
    const interaction = owner != null ? state.config.interactions[owner] : undefined;
    const effectPath = selectedEffectPath(state);
    const effect = effectPath ? resolveNode(state.config, effectPath)?.local : undefined;
    const key = this.keys.find((k) =>
      matchesKey(k, (effect?.key || effect?.selector ? effect : interaction) ?? {}),
    );
    this._highlight(key ?? this.keys[0], this.pickedIndex);
    this.shadowRoot!.getElementById('source')!.hidden = !interaction;
  }

  private _clearHighlights(): void {
    this.shadowRoot!.querySelectorAll('[data-picked]').forEach((node) =>
      node.removeAttribute('data-picked'),
    );
  }

  private _highlight(key: ComponentKey, index = 0): void {
    if (!key) return;
    this._clearHighlights();
    this.picked = key;
    const matches = this._matches(key);
    this.pickedIndex = matches[index] ? index : 0;
    matches.forEach((node, i) =>
      node.setAttribute('data-picked', i === this.pickedIndex ? 'selected' : 'match'),
    );
    this.shadowRoot!.querySelector<HTMLSelectElement>('#element')!.value = key.key;
    const hasTarget = !!selectedEffectPath(this.store.getState());
    const offerHover = key.key === 'card-grid-image';
    this.shadowRoot!.getElementById('hover')!.hidden = !offerHover;
    this.shadowRoot!.getElementById('target')!.hidden = !hasTarget;
    const selector = key.selector ?? key.listItemSelector ?? ':first-child';
    this.shadowRoot!.querySelector('.selection output')!.textContent =
      `${address(key).key} · ${selector} · ${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
  }

  private _assign(target: boolean): void {
    const state = this.store.getState();
    const owner = ownerInteraction(state.selection);
    if (owner == null || !this.picked) return;
    const data = address(this.picked);
    const effectPath = selectedEffectPath(state);
    if (target && effectPath) {
      this.store.dispatch(patch(effectPath, data));
    } else {
      this.store.dispatch(patch(['interactions', owner], data));
      this.store.dispatch(select({ path: ['interactions', owner] }));
    }
  }

  private _replay(): void {
    clearTimeout(this.replayTimer);
    const state = this.store.getState();
    const config = state.previewConfig;
    const interaction = config.interactions[ownerInteraction(state.selection) ?? 0];
    if (!interaction) return;
    if (SCROLL_TRIGGERS.includes(interaction.trigger)) {
      // Without scroll space the rebuilt preview replays whatever is in view on its own.
      if (this.classList.contains('scroll-mode')) this._replayScroll();
      return;
    }
    if (!['hover', 'interest', 'click', 'activate'].includes(interaction.trigger)) return;
    const key = this.keys.find((k) => matchesKey(k, interaction));
    if (!key) return;
    const sources = this._matches(key);
    const source = sources[this.pickedIndex] ?? sources[0];
    if (!source) return;
    if (interaction.trigger === 'click' || interaction.trigger === 'activate') {
      // Interact skips clicks without a click count as keyboard-made; it handles keys itself.
      source.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      return;
    }
    source.dispatchEvent(new MouseEvent('mouseenter'));
    const index = config.interactions.indexOf(interaction);
    const durations =
      interaction.effects?.map((_, j) => {
        const effect = resolveNode(config, ['interactions', index, 'effects', j])?.merged as
          | Obj
          | undefined;
        return effect && 'duration' in effect
          ? Number(effect.duration) + Number(effect.delay ?? 0)
          : 0;
      }) ?? [];
    this.replayTimer = setTimeout(
      () => {
        if (!source.matches(':hover')) source.dispatchEvent(new MouseEvent('mouseleave'));
      },
      Math.max(0, ...durations) + 250,
    );
  }

  /** Scrolls the scene out of view and back to the middle, so scroll triggers run from the start. */
  private _replayScroll(): void {
    this.shadowRoot!.querySelector('.viewport')!.scrollTo({ top: 0 });
    this.replayTimer = setTimeout(() => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.revealScene(smooth ? 'smooth' : 'instant');
    }, 300);
  }

  /** Scrolls the stage so the scene sits in the middle of it, or starts at its top if taller. */
  revealScene(behavior: ScrollBehavior = 'instant'): void {
    const viewport = this.shadowRoot!.querySelector<HTMLElement>('.viewport')!;
    const content = this.shadowRoot!.querySelector<HTMLElement>('.stage-content')!;
    const box = content.getBoundingClientRect();
    const view = viewport.getBoundingClientRect();
    const slack = Math.max(0, viewport.clientHeight - box.height) / 2;
    const top = viewport.scrollTop + box.top - view.top - slack;
    viewport.scrollTo({ top: Math.max(0, top), behavior });
  }

  private _renderComponent(componentId: string): void {
    if (this._activeComponentId === componentId) return;
    this._activeComponentId = componentId;

    const content = this.shadowRoot!.querySelector('.stage-content') as HTMLElement;
    if (!content) return;

    const definition = getComponent(componentId);
    if (!definition) {
      this._sceneCleanup?.();
      this._sceneCleanup = undefined;
      content.innerHTML = `
        <div class="empty-state">
          Select a component to start
          <p>Use the dropdown in the toolbar</p>
        </div>
      `;
      this._removeComponentStyles();
      return;
    }

    this._mountScene();
    this.pickedIndex = 0;
    this.shadowRoot!.querySelector('#element')!.replaceChildren(
      ...definition.keys.map((k) => new Option(k.label, k.key)),
    );
    this._applyComponentStyles(definition.css);
  }

  private _mountScene(): void {
    const content = this.shadowRoot!.querySelector<HTMLElement>('.stage-content')!;
    const definition = getComponent(this._activeComponentId ?? '');
    this._sceneCleanup?.();
    this._sceneCleanup = undefined;
    if (!definition) return;
    content.innerHTML = definition.html;
    this._sceneCleanup = definition.setup?.(content);
    // Timeline and Pick show the scene without Interact, in the state that shows it best.
    if (isPreviewPaused()) definition.still?.(content);
  }

  /**
   * Replaces the scene with fresh markup, dropping whatever a previous Interact instance left on
   * it: states, inline styles, split text and fill-forwards animations. Keeps focus and the
   * scroll offsets inside the scene.
   */
  resetScene(): void {
    const content = this.shadowRoot!.querySelector<HTMLElement>('.stage-content');
    if (!content || !getComponent(this._activeComponentId ?? '')) return;
    const before = Array.from(content.querySelectorAll('*'));
    const focused = before.indexOf(this.shadowRoot!.activeElement as Element);
    const scrolled = before.flatMap((el, i) =>
      el.scrollLeft || el.scrollTop ? [[i, el.scrollLeft, el.scrollTop] as const] : [],
    );
    this._mountScene();
    const after = content.querySelectorAll('*');
    for (const [i, left, top] of scrolled) after[i]?.scrollTo({ left, top, behavior: 'instant' });
    if (focused !== -1) (after[focused] as HTMLElement | undefined)?.focus({ preventScroll: true });
    if (this.picking) this._showSelection(this.store.getState());
  }

  private _applyComponentStyles(css: string): void {
    this._removeComponentStyles();
    if (css) {
      this._librarySheet = new CSSStyleSheet();
      this._librarySheet.replaceSync(css);
      this.shadowRoot!.adoptedStyleSheets = [
        ...this.shadowRoot!.adoptedStyleSheets,
        this._librarySheet,
      ];
    }
  }

  private _removeComponentStyles(): void {
    if (this._librarySheet) {
      this.shadowRoot!.adoptedStyleSheets = this.shadowRoot!.adoptedStyleSheets.filter(
        (s) => s !== this._librarySheet,
      );
      this._librarySheet = null;
    }
  }

  private _syncScrollPreview(state: PlaygroundState): void {
    this.setScrollMode(scrollMode(state), state.scrollPreview.stageHeight);

    const { stickyTop, stickyBottom } = state.scrollPreview;
    if (stickyTop != null) {
      this.setStickyPosition(stickyTop, undefined);
    } else if (stickyBottom != null) {
      this.setStickyPosition(undefined, stickyBottom);
    } else {
      this.setStickyPosition(undefined, undefined);
    }
  }

  setScrollMode(enabled: boolean, heightMultiplier = 3): void {
    this.classList.toggle('scroll-mode', enabled);
    this.style.setProperty('--stage-height-multiplier', String(heightMultiplier));
  }

  setStickyPosition(top?: number, bottom?: number): void {
    const content = this.shadowRoot!.querySelector('.stage-content') as HTMLElement;
    if (!content) return;

    if (top != null) {
      content.classList.add('sticky');
      content.style.top = `${top}px`;
      content.style.bottom = '';
    } else if (bottom != null) {
      content.classList.add('sticky');
      content.style.top = '';
      content.style.bottom = `${bottom}px`;
    } else {
      content.classList.remove('sticky');
      content.style.top = '';
      content.style.bottom = '';
    }
  }
}

customElements.define('pg-stage', PgStage);
