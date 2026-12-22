import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState, Action } from '../../types';
import { redo, remove, setBottomPanel, undo } from '../../store/actions';

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 400;
const INSPECTOR_MIN = 240;
const INSPECTOR_MAX = 500;
const JSON_PANEL_MIN = 80;
const JSON_PANEL_MAX = 500;

export class PgApp extends BaseComponent {
  private readonly compact = matchMedia('(max-width: 900px)');
  private drawer: string | null = null;
  private collapsed = new Set<string>();
  private _keyHandler: ((e: KeyboardEvent) => void) | null = null;

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: block;
        height: 100dvh;
        overflow: hidden;
      }

      .app-grid {
        display: grid;
        --left: min(var(--pg-sidebar-width), 26vw);
        --right: min(var(--pg-inspector-width), 36vw);
        --dock: min(var(--pg-json-panel-height), 45dvh);
        grid-template-columns: var(--left) minmax(0, 1fr) var(--right);
        grid-template-rows: minmax(var(--pg-toolbar-height), auto) minmax(0, 1fr) auto;
        grid-template-areas:
          'toolbar  toolbar   toolbar'
          'sidebar  stage     inspector'
          'json     json      json';
        height: 100%;
        position: relative;
      }

      ::slotted(pg-toolbar) { grid-area: toolbar; }
      ::slotted(pg-sidebar) { grid-area: sidebar; }
      ::slotted(pg-stage) { grid-area: stage; }
      ::slotted(pg-inspector) { grid-area: inspector; }
      ::slotted(pg-json-panel) { grid-area: json; }
      ::slotted(pg-timeline-panel) { grid-area: json; }
      ::slotted(*) { min-width: 0; min-height: 0; }
      ::slotted(.open) { height: var(--dock); }
      .no-outline { --left: 0px; }
      .no-inspector { --right: 0px; }
      .no-outline ::slotted(pg-sidebar), .no-outline #resize-left,
      .no-inspector ::slotted(pg-inspector), .no-inspector #resize-right { display: none; }

      #dismiss { display: none; }
      @media (max-width: 900px) {
        .app-grid:not(.no-outline.no-inspector) #dismiss {
          display: block;
          grid-area: stage;
          z-index: 1;
          background: #0006;
        }
        .app-grid { --left: 0px; --right: 0px; }
        .app-grid .resize-handle--col { display: none; }
        ::slotted(pg-sidebar), ::slotted(pg-inspector) {
          grid-area: stage;
          width: min(90vw, 350px);
          z-index: var(--pg-z-panel);
          box-shadow: var(--pg-shadow-lg);
          justify-self: start;
        }
        ::slotted(pg-inspector) { justify-self: end; }
      }

      .resize-handle {
        touch-action: none;
        position: absolute;
        z-index: var(--pg-z-panel);
        background: transparent;
        transition: background var(--pg-transition-fast);
      }

      .resize-handle:hover,
      .resize-handle.active {
        background: var(--pg-color-accent-muted);
      }

      .resize-handle--col {
        grid-row: stage;
        top: 0;
        bottom: 0;
        width: 6px;
        cursor: col-resize;
      }

      .resize-handle--left {
        left: calc(var(--left) - 3px);
      }

      .resize-handle--right {
        right: calc(var(--right) - 3px);
      }

      .resize-handle--row {
        left: 0;
        right: 0;
        height: 6px;
        cursor: row-resize;
      }

      .resize-handle--bottom {
        bottom: calc(var(--dock) - 3px);
        display: none;
      }

      .resize-handle--bottom.visible {
        display: block;
      }
    `;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._keyHandler = (e: KeyboardEvent) => this._handleKeydown(e);
    document.addEventListener('keydown', this._keyHandler);
    this.compact.addEventListener('change', this.closeDrawer);
    queueMicrotask(this.syncPanels);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.compact.removeEventListener('change', this.closeDrawer);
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
        <div id="dismiss"></div>
        <div class="resize-handle resize-handle--col resize-handle--left" id="resize-left"></div>
        <div class="resize-handle resize-handle--col resize-handle--right" id="resize-right"></div>
        <div class="resize-handle resize-handle--row resize-handle--bottom" id="resize-bottom"></div>
      </div>
    `;

    this._initColResize('resize-left', '--pg-sidebar-width', SIDEBAR_MIN, SIDEBAR_MAX, false);
    this._initColResize('resize-right', '--pg-inspector-width', INSPECTOR_MIN, INSPECTOR_MAX, true);
    this._initRowResize('resize-bottom', '--pg-json-panel-height', JSON_PANEL_MIN, JSON_PANEL_MAX);
    this.addEventListener('toggle-panel', (event) => {
      const id = (event as CustomEvent<string>).detail;
      if (this.compact.matches) {
        if (this.store.getState().bottomPanel !== 'none')
          this.store.dispatch(setBottomPanel('none'));
        this.drawer = this.drawer === id ? null : id;
      } else if (!this.collapsed.delete(id)) {
        this.collapsed.add(id);
      }
      this.syncPanels();
      if (this.drawer) {
        const panel = this.querySelector<HTMLElement>(
          this.drawer === 'outline' ? 'pg-sidebar' : 'pg-inspector',
        )!;
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
      }
    });
    this.shadowRoot!.getElementById('dismiss')!.onclick = this.closeDrawer;

    this._updateBottomHandle(state.bottomPanel);
  }

  protected onStateChange(state: PlaygroundState, action: Action): void {
    if (['SET_BOTTOM_PANEL', 'SELECT_COMPONENT', 'UNDO'].includes(action.type)) {
      this._updateBottomHandle(state.bottomPanel);
      this.closeDrawer();
    }
  }

  private closeDrawer = () => {
    if (this.drawer) {
      this.querySelector('pg-toolbar')?.shadowRoot?.getElementById(this.drawer)?.focus();
    }
    this.drawer = null;
    this.syncPanels();
  };

  private syncPanels = () => {
    const grid = this.shadowRoot!.querySelector('.app-grid')!;
    for (const id of ['outline', 'inspector']) {
      const open = this.compact.matches ? this.drawer === id : !this.collapsed.has(id);
      grid.classList.toggle(`no-${id}`, !open);
      this.querySelector('pg-toolbar')
        ?.shadowRoot?.getElementById(id)
        ?.setAttribute('aria-expanded', String(open));
    }
    this.querySelector<HTMLElement>('pg-stage')!.inert = !!this.drawer;
  };

  private _updateBottomHandle(panel: string): void {
    const handle = this.shadowRoot?.getElementById('resize-bottom');
    if (handle) {
      handle.classList.toggle('visible', panel !== 'none');
    }
  }

  private _initColResize(
    handleId: string,
    cssVar: string,
    min: number,
    max: number,
    invert: boolean,
  ): void {
    const handle = this.shadowRoot!.getElementById(handleId)!;

    handle.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('active');

      const startX = e.clientX;
      const startWidth = parseInt(
        getComputedStyle(document.documentElement).getPropertyValue(cssVar),
        10,
      );

      const onMove = (me: PointerEvent) => {
        const delta = me.clientX - startX;
        const newWidth = Math.max(min, Math.min(max, startWidth + (invert ? -delta : delta)));
        document.documentElement.style.setProperty(cssVar, `${newWidth}px`);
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
        const delta = startY - me.clientY; // dragging up = taller
        const newHeight = Math.max(min, Math.min(max, startHeight + delta));
        document.documentElement.style.setProperty(cssVar, `${newHeight}px`);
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
    if (e.key === 'Escape' && this.drawer) {
      this.closeDrawer();
      return;
    }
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
