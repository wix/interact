import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState, Action } from '../../types';
import { address, getComponent, matchesKey, type ComponentKey } from '../../library';
import { pauseInteract, refreshPreview, resumeInteract } from '../../interact/InteractManager';
import { patch, select, setBottomPanel, setRuntime } from '../../store/actions';
import { nodeKind, ownerInteraction, resolveNode, type Obj } from '../../model/entities';

const SCROLL_TRIGGERS = ['viewEnter', 'viewProgress'];

/** Scroll triggers need a tall stage: the selected interaction's trigger decides, or any when none is selected. */
function scrollMode(state: PlaygroundState): boolean {
  const owner = ownerInteraction(state.selection);
  if (owner != null) return SCROLL_TRIGGERS.includes(state.config.interactions[owner]?.trigger);
  return state.config.interactions.some((i) => SCROLL_TRIGGERS.includes(i.trigger));
}

function selectedEffectPath(state: PlaygroundState) {
  const path = state.selection?.path;
  return path && nodeKind(path) === 'effect' && path[0] !== 'effects' ? path : null;
}

export class PgStage extends BaseComponent {
  private _activeComponentId: string | null = null;
  private _librarySheet: CSSStyleSheet | null = null;
  private picking = false;
  private picked?: ComponentKey;
  private pickedIndex = 0;
  private replayTimer?: ReturnType<typeof setTimeout>;

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: flex;
        flex-direction: column;
        background: var(--pg-color-bg-primary);
        position: relative;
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
      .controls label { display: flex; align-items: center; gap: 4px; }
      input { accent-color: var(--pg-color-accent); }
      .pg-select { width: auto; }
      .selection[hidden] { display: none; }
      output { color: var(--pg-color-accent); overflow-wrap: anywhere; }
      .viewport {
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

      :host(.scroll-mode) .stage-canvas {
        min-height: calc(var(--stage-height-multiplier, 3) * 100%);
      }

      .stage-content {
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
          <button class="pg-button pg-button--secondary" id="replay">Replay</button>
          <button class="pg-button pg-button--secondary" id="reset" title="Reset preview">Reset</button>
          <label>Width <select class="pg-select" id="width" aria-label="Preview maximum width">
            <option value="800px">Auto</option><option>375px</option><option>600px</option>
          </select></label>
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
          <div class="stage-canvas">
            <div class="stage-content"></div>
          </div>
        </div>
      `;
      this._bindControls();
    }

    this._renderComponent(state.activeComponentId);
    this._syncRuntime(state);
    this._syncScrollPreview(state);
  }

  private _syncRuntime(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    root.querySelector<HTMLInputElement>('#reduce')!.checked = state.runtime.forceReducedMotion;
    root.querySelector<HTMLSelectElement>('#policy')!.value = state.runtime.reducedMotionPolicy;
  }

  protected onStateChange(state: PlaygroundState, action: Action): void {
    if (this._activeComponentId !== state.activeComponentId) {
      this._renderComponent(state.activeComponentId);
    }
    if (state.bottomPanel === 'timeline') {
      this._setPicking(false);
    } else if (action.type === 'SELECT') {
      this._setPicking(true);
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

  private _bindControls(): void {
    const root = this.shadowRoot!;
    const width = root.querySelector<HTMLSelectElement>('#width')!;
    const reduced = root.querySelector<HTMLInputElement>('#reduce')!;
    const policy = root.querySelector<HTMLSelectElement>('#policy')!;
    const element = root.querySelector<HTMLSelectElement>('#element')!;
    const content = root.querySelector<HTMLElement>('.stage-content')!;
    const exitTimeline = () => {
      if (this.store.getState().bottomPanel === 'timeline')
        this.store.dispatch(setBottomPanel('none'));
    };
    root.getElementById('pick')!.onclick = () => {
      exitTimeline();
      this._setPicking(true);
    };
    root.getElementById('play')!.onclick = () => {
      exitTimeline();
      this._setPicking(false);
    };
    root.getElementById('replay')!.onclick = () => {
      exitTimeline();
      if (this.picking) this._setPicking(false);
      else refreshPreview();
      this._replay();
    };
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
        if (!this.picking) return;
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
    const root = this.shadowRoot!.querySelector(
      `[data-interact-key="${key.parentKey ?? key.key}"]`,
    );
    if (!root) return [];
    if (!key.listContainer) return root.firstElementChild ? [root.firstElementChild] : [];
    const selector = `${key.listContainer} > ${key.listItemSelector ?? '*'} ${key.selector ?? ''}`;
    return Array.from(root.querySelectorAll(selector));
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
    this.shadowRoot!.querySelector('output')!.textContent =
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
    if (!interaction || !['hover', 'interest', 'click', 'activate'].includes(interaction.trigger))
      return;
    const key = this.keys.find((k) => matchesKey(k, interaction));
    if (!key) return;
    const sources = this._matches(key);
    const source = sources[this.pickedIndex] ?? sources[0];
    if (!source) return;
    if (interaction.trigger === 'click' || interaction.trigger === 'activate') {
      source.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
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

  private _renderComponent(componentId: string): void {
    if (this._activeComponentId === componentId) return;
    this._activeComponentId = componentId;

    const content = this.shadowRoot!.querySelector('.stage-content') as HTMLElement;
    if (!content) return;

    const definition = getComponent(componentId);
    if (!definition) {
      content.innerHTML = `
        <div class="empty-state">
          Select a component to start
          <p>Use the dropdown in the toolbar</p>
        </div>
      `;
      this._removeComponentStyles();
      return;
    }

    content.innerHTML = definition.html;
    this.pickedIndex = 0;
    this.shadowRoot!.querySelector('#element')!.replaceChildren(
      ...definition.keys.map((k) => new Option(k.label, k.key)),
    );
    this._applyComponentStyles(definition.css);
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
