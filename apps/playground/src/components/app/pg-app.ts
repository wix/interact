import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState, Action } from '../../types';
import { redo, remove, resetConfig, selectComponent, undo } from '../../store/actions';
import { editedExamples } from '../../store/reducer';
import { setPreviewSuspended } from '../../interact/InteractManager';
import { importConfigFile, loadConfigText } from '../../utils/files';
import type { PgGallery } from '../gallery/pg-gallery';
import type { PgStage } from '../stage/pg-stage';
import type { PgInteractionEditor } from '../inspector/pg-interaction-editor';
import { parseRoute, routeHash, type EditorMode, type Route } from '../../router';

const INSPECTOR_MIN = 280;
const INSPECTOR_MAX = 560;
const JSON_PANEL_MIN = 80;
const JSON_PANEL_MAX = 500;

export class PgApp extends BaseComponent {
  private route: Route = { view: 'gallery' };
  private visitedEditor = false;
  private _keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private onHashChange = () => this.applyRoute(parseRoute(location.hash));

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: block;
        height: 100dvh;
        overflow: hidden;
      }

      .app-grid {
        --right: clamp(${INSPECTOR_MIN}px, var(--pg-inspector-width), 40vw);
        --dock: min(var(--pg-json-panel-height), 45dvh);
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--right);
        grid-template-rows: auto minmax(0, auto) minmax(0, 1fr) auto;
        grid-template-areas:
          'toolbar toolbar'
          'stage   outline'
          'stage   inspector'
          'dock    inspector';
        height: 100%;
        position: relative;
      }

      ::slotted(pg-gallery) { display: none; }
      ::slotted(pg-toolbar) { grid-area: toolbar; }
      ::slotted(pg-stage) { grid-area: stage; }
      ::slotted(pg-sidebar) {
        grid-area: outline;
        max-height: 36dvh;
        border-inline-start: var(--pg-border-width) solid var(--pg-color-border);
        border-block-end: var(--pg-border-width) solid var(--pg-color-border);
      }
      ::slotted(pg-inspector) { grid-area: inspector; }
      ::slotted(pg-json-panel), ::slotted(pg-timeline-panel) { grid-area: dock; }
      ::slotted(*) { min-width: 0; min-height: 0; }
      ::slotted(.open) { height: var(--dock); }

      /* Gallery: the editor stays mounted (its scene keeps its setup) but out of view. */
      :host(.gallery-view) .app-grid { grid-template: 'gallery' minmax(0, 1fr) / minmax(0, 1fr); }
      :host(.gallery-view) ::slotted(*) { display: none; }
      :host(.gallery-view) ::slotted(pg-gallery) { display: block; grid-area: gallery; }
      :host(.gallery-view) .resize-handle { display: none; }

      /* Try: the scene alone, with the code dock available. */
      :host(.try-mode) .app-grid { --right: 0px; }
      :host(.try-mode) ::slotted(pg-sidebar),
      :host(.try-mode) ::slotted(pg-inspector),
      :host(.try-mode) #resize-right { display: none; }

      .resize-handle {
        touch-action: none;
        position: absolute;
        z-index: var(--pg-z-panel);
        background: transparent;
        transition: background var(--pg-transition-fast);
      }
      .resize-handle:hover,
      .resize-handle.active { background: var(--pg-color-accent-muted); }
      .resize-handle--col {
        top: var(--pg-toolbar-height);
        bottom: 0;
        width: 6px;
        right: calc(var(--right) - 3px);
        cursor: col-resize;
      }
      .resize-handle--row {
        left: 0;
        right: var(--right);
        height: 6px;
        bottom: calc(var(--dock) - 3px);
        cursor: row-resize;
        display: none;
      }
      .resize-handle--row.visible { display: block; }

      /* Narrow: one column that scrolls, with the scene pinned on top. Focused fields scroll
         into view below it rather than behind it. */
      @media (max-width: 900px) {
        :host(:not(.gallery-view)) {
          --stage-h: min(48dvh, 420px);
          overflow-y: auto;
          scroll-padding-top: calc(var(--stage-h) + 8px);
        }
        :host(:not(.gallery-view)) .app-grid {
          height: auto;
          min-height: 100%;
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: auto var(--stage-h) auto auto auto;
          grid-template-areas: 'toolbar' 'stage' 'dock' 'outline' 'inspector';
        }
        :host(.try-mode) .app-grid { grid-template-rows: auto minmax(var(--stage-h), 1fr) auto auto auto; }
        ::slotted(pg-stage) {
          position: sticky;
          top: 0;
          z-index: var(--pg-z-panel);
          border-block-end: var(--pg-border-width) solid var(--pg-color-border);
        }
        :host(.try-mode) ::slotted(pg-stage) { position: static; }
        ::slotted(pg-sidebar) { max-height: none; border-inline-start: none; }
        ::slotted(pg-inspector) { border-inline-start: none; overflow: visible; }
        .resize-handle { display: none !important; }
      }
    `;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._keyHandler = (e: KeyboardEvent) => this._handleKeydown(e);
    document.addEventListener('keydown', this._keyHandler);
    window.addEventListener('hashchange', this.onHashChange);
    this.addEventListener('open-example', (event) => {
      const { id, mode } = (event as CustomEvent<{ id: string; mode: EditorMode }>).detail;
      this.navigate({ view: 'editor', id, mode });
    });
    this.addEventListener('start-blank', () => {
      const id = this.store.getState().activeComponentId;
      this.navigate({ view: 'editor', id, mode: 'edit' });
      this.store.dispatch(resetConfig());
    });
    this.addEventListener('import-json', () => {
      const id = this.store.getState().activeComponentId;
      void importConfigFile(this.store).then((loaded) => {
        if (loaded) this.navigate({ view: 'editor', id, mode: 'edit' });
      });
    });
    this.addEventListener('navigate', (event) => {
      const to = (event as CustomEvent<'gallery' | 'edit'>).detail;
      const id = this.store.getState().activeComponentId;
      this.navigate(to === 'gallery' ? { view: 'gallery' } : { view: 'editor', id, mode: 'edit' });
    });
    queueMicrotask(this.onHashChange);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
    if (this._keyHandler) {
      document.removeEventListener('keydown', this._keyHandler);
      this._keyHandler = null;
    }
  }

  protected render(state: PlaygroundState): void {
    if (this.shadowRoot!.querySelector('.app-grid')) return;
    this.shadowRoot!.innerHTML = `
      <div class="app-grid">
        <slot></slot>
        <div class="resize-handle resize-handle--col" id="resize-right"></div>
        <div class="resize-handle resize-handle--row" id="resize-bottom"></div>
      </div>
    `;
    this._initColResize('resize-right', '--pg-inspector-width', INSPECTOR_MIN, INSPECTOR_MAX);
    this._initRowResize('resize-bottom', '--pg-json-panel-height', JSON_PANEL_MIN, JSON_PANEL_MAX);
    this._updateBottomHandle(state.bottomPanel);
  }

  protected onStateChange(state: PlaygroundState, action: Action): void {
    this._updateBottomHandle(state.bottomPanel);
    // In the single narrow column the dock may be scrolled away; bring the opened panel into view.
    if (
      action.type === 'SET_BOTTOM_PANEL' &&
      state.bottomPanel !== 'none' &&
      matchMedia('(max-width: 900px)').matches
    ) {
      requestAnimationFrame(() =>
        this.querySelector('.open')?.scrollIntoView({ block: 'nearest' }),
      );
    }
    // Switching examples in the editor keeps the address in step, without a history entry.
    if (
      action.type === 'SELECT_COMPONENT' &&
      this.route.view === 'editor' &&
      this.route.id !== state.activeComponentId
    ) {
      this.route = { ...this.route, id: state.activeComponentId };
      history.replaceState(null, '', routeHash(this.route));
      // After the stage has mounted the new scene, which it does on this same change.
      requestAnimationFrame(() => this.stage?.replay());
    }
  }

  private get stage(): PgStage | null {
    return this.querySelector('pg-stage');
  }

  private get gallery(): PgGallery | null {
    return this.querySelector('pg-gallery');
  }

  /**
   * Opening an example or the gallery adds a history entry, so Back returns to the gallery.
   * Moving from Try to Edit replaces it: both show the same example.
   */
  private navigate(route: Route): void {
    const hash = routeHash(route);
    const sameExample =
      route.view === 'editor' && this.route.view === 'editor' && route.id === this.route.id;
    if (sameExample) history.replaceState(null, '', hash);
    else if (location.hash !== hash) history.pushState(null, '', hash);
    this.applyRoute(route);
  }

  private applyRoute(route: Route): void {
    const previous = this.route;
    this.route = route;
    const toGallery = route.view === 'gallery';
    this.classList.toggle('gallery-view', toGallery);
    this.classList.toggle('try-mode', route.view === 'editor' && route.mode === 'try');

    if (route.view === 'gallery') {
      if (this.stage?.isFullscreen) this.stage.toggleFullscreen();
      setPreviewSuspended(true);
      this.gallery?.setResume(this.visitedEditor ? this.store.getState().activeComponentId : null);
      this.gallery?.setEdited(editedExamples(this.store.getState()));
      if (previous.view === 'editor') this.gallery?.restore();
      return;
    }

    this.visitedEditor = true;
    const stage = this.stage;
    const toolbar = this.querySelector<HTMLElement>('pg-toolbar');
    if (stage) stage.dataset.mode = route.mode;
    if (toolbar) toolbar.dataset.mode = route.mode;
    const switched = this.store.getState().activeComponentId !== route.id;
    if (switched) this.store.dispatch(selectComponent(route.id));
    if (route.config !== undefined) {
      // A config handed over in the address (from the learn app) loads once, like an imported
      // file, then leaves the address so a reload or Back does not load it again.
      loadConfigText(this.store, route.config);
      this.route = { view: 'editor', id: route.id, mode: route.mode };
      history.replaceState(null, '', routeHash(this.route));
    }
    setPreviewSuspended(false);

    if (previous.view === 'gallery' || switched) {
      // Play the example as soon as it opens: a word reveal, a scroll entry, a hover.
      requestAnimationFrame(() => stage?.replay());
    }
    if (route.mode === 'edit' && previous.view === 'editor' && previous.mode === 'try') {
      this.focusSettings();
    } else if (previous.view !== 'editor') {
      const target = route.mode === 'try' ? '#customize' : '#gallery';
      toolbar?.shadowRoot?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    }
  }

  /**
   * Moves focus to the settings just revealed by Customize: the text split when the example
   * splits text (the hero's next step is words → characters), otherwise the inspector.
   */
  private focusSettings(): void {
    requestAnimationFrame(() => {
      const editor = this.querySelector<PgInteractionEditor>('pg-interaction-editor');
      if (editor?.revealSplitText()) return;
      const inspector = this.querySelector<HTMLElement>('pg-inspector');
      if (!inspector) return;
      inspector.tabIndex = -1;
      inspector.focus({ preventScroll: true });
    });
  }

  private _updateBottomHandle(panel: string): void {
    this.shadowRoot?.getElementById('resize-bottom')?.classList.toggle('visible', panel !== 'none');
  }

  private _initColResize(handleId: string, cssVar: string, min: number, max: number): void {
    const handle = this.shadowRoot!.getElementById(handleId)!;
    handle.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('active');
      const startX = e.clientX;
      const startWidth = this.querySelector<HTMLElement>('pg-inspector')!.offsetWidth;
      const onMove = (me: PointerEvent) => {
        const width = Math.max(min, Math.min(max, startWidth - (me.clientX - startX)));
        document.documentElement.style.setProperty(cssVar, `${width}px`);
      };
      const onUp = () => {
        handle.classList.remove('active');
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  }

  private _initRowResize(handleId: string, cssVar: string, min: number, max: number): void {
    const handle = this.shadowRoot!.getElementById(handleId)!;
    handle.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('active');
      const startY = e.clientY;
      const startHeight = this.querySelector<HTMLElement>('.open')!.offsetHeight;
      const onMove = (me: PointerEvent) => {
        const height = Math.max(min, Math.min(max, startHeight + startY - me.clientY));
        document.documentElement.style.setProperty(cssVar, `${height}px`);
      };
      const onUp = () => {
        handle.classList.remove('active');
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  }

  private _isInputElement(el: HTMLElement): boolean {
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
  }

  private _handleKeydown(e: KeyboardEvent): void {
    // Editing shortcuts belong to the editor; the gallery and Try have nothing to edit.
    if (this.route.view !== 'editor' || this.route.mode !== 'edit') return;
    // Walk composedPath to detect inputs inside nested shadow DOMs
    for (const node of e.composedPath()) {
      if (node instanceof HTMLElement && this._isInputElement(node)) {
        return;
      }
    }

    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.store.dispatch(e.shiftKey ? redo() : undo());
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.store.dispatch(redo());
      return;
    }

    // Delete / Backspace → remove the selected node (undoable)
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const { selection } = this.store.getState();
      if (selection) {
        e.preventDefault();
        this.store.dispatch(remove(selection.path));
      }
    }
  }
}

customElements.define('pg-app', PgApp);
