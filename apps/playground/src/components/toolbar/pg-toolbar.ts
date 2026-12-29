import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { setBottomPanel, resetConfig, resetToStarter, undo, redo } from '../../store/actions';
import { differsFromStarter } from '../../store/reducer';
import { toPlainConfig } from '../../model/operations';
import { hasErrors } from '../../model/validation';
import { importConfigFile } from '../../utils/files';

export class PgToolbar extends BaseComponent {
  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: block;
        background: var(--pg-color-bg-primary);
        border-bottom: var(--pg-border-width) solid var(--pg-color-border);
      }
      /* Padding sits inside: the page's reset zeroes padding on the host element. */
      .toolbar {
        display: flex;
        align-items: center;
        gap: var(--pg-space-3);
        min-height: var(--pg-toolbar-height);
        padding: var(--pg-space-2) var(--pg-panel-padding);
      }
      :host([data-mode='try']) .edit-only,
      :host(:not([data-mode='try'])) .try-only { display: none; }

      .back {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 30px;
        padding: 0 12px 0 10px;
        border-radius: var(--pg-radius-pill);
        border: var(--pg-border-width) solid var(--pg-color-hairline);
        background: transparent;
        color: var(--pg-color-text-primary);
        font-size: var(--pg-font-size-md);
      }
      .back:hover { background: var(--pg-color-bg-hover); }
      .back svg { width: 14px; height: 14px; }

      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--pg-space-2);
        margin-left: auto;
      }
      .actions .pg-button { border-radius: var(--pg-radius-pill); padding-inline: 12px; height: 30px; }
      .customize { font-weight: var(--pg-font-weight-bold); }

      @media (max-width: 900px) {
        .toolbar { flex-wrap: wrap; gap: 6px; padding: 6px 8px; }
        .actions { width: 100%; gap: 4px; margin-left: 0; }
        .actions .pg-button { flex: 1; padding-inline: 6px; }
      }
    `;
  }

  protected render(state: PlaygroundState): void {
    if (this.shadowRoot!.querySelector('.toolbar')) return;
    this.shadowRoot!.innerHTML = `
      <div class="toolbar">
        <button class="back" id="gallery" type="button">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>
          Examples
        </button>
        <slot name="component-selector"></slot>
        <div class="actions">
          <button class="pg-button customize try-only" id="customize">Customize</button>
          <button class="pg-button pg-button--secondary edit-only" id="undo-btn" aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
          <button class="pg-button pg-button--secondary edit-only" id="redo-btn" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">Redo</button>
          <button class="pg-button pg-button--secondary edit-only" id="import-btn">Import</button>
          <button class="pg-button pg-button--secondary edit-only" id="export-btn">Export</button>
          <button class="pg-button pg-button--secondary edit-only" id="timeline-toggle">Timeline</button>
          <button class="pg-button pg-button--secondary edit-only" id="reset-btn" title="Restore this example’s original config. Undo brings your edits back.">Reset example</button>
          <button class="pg-button pg-button--secondary edit-only" id="clear-btn" title="Remove every interaction from this example. Undo brings them back.">Clear</button>
        </div>
      </div>
    `;

    const navigate = (to: 'gallery' | 'edit') =>
      this.dispatchEvent(new CustomEvent('navigate', { detail: to, bubbles: true }));
    this.shadowRoot!.getElementById('gallery')!.onclick = () => navigate('gallery');
    this.shadowRoot!.getElementById('customize')!.onclick = () => navigate('edit');

    this.shadowRoot!.getElementById('timeline-toggle')!.addEventListener('click', () => {
      const current = this.store.getState().bottomPanel;
      this.store.dispatch(setBottomPanel(current === 'timeline' ? 'none' : 'timeline'));
    });

    // Both disable themselves once applied, so focus moves to Undo, which reverses them.
    const focusUndo = () => this.shadowRoot!.getElementById('undo-btn')!.focus();
    this.shadowRoot!.getElementById('reset-btn')!.addEventListener('click', () => {
      this.store.dispatch(resetToStarter());
      focusUndo();
    });
    this.shadowRoot!.getElementById('clear-btn')!.addEventListener('click', () => {
      this.store.dispatch(resetConfig());
      focusUndo();
    });
    this.shadowRoot!.getElementById('undo-btn')!.onclick = () => this.store.dispatch(undo());
    this.shadowRoot!.getElementById('redo-btn')!.onclick = () => this.store.dispatch(redo());

    this.shadowRoot!.getElementById('export-btn')!.addEventListener('click', () => {
      this._exportConfig();
    });

    this.shadowRoot!.getElementById('import-btn')!.addEventListener('click', () => {
      this._importConfig();
    });

    this._syncButtonStates(state);
  }

  protected onStateChange(state: PlaygroundState): void {
    this._syncButtonStates(state);
  }

  private _syncButtonStates(state: PlaygroundState): void {
    const panel = state.bottomPanel;
    const undoBtn = this.shadowRoot?.getElementById('undo-btn') as HTMLButtonElement | null;
    const redoBtn = this.shadowRoot?.getElementById('redo-btn') as HTMLButtonElement | null;
    if (undoBtn) undoBtn.disabled = !state.history.canUndo;
    if (redoBtn) redoBtn.disabled = !state.history.canRedo;
    const resetBtn = this.shadowRoot?.getElementById('reset-btn') as HTMLButtonElement | null;
    if (resetBtn) resetBtn.disabled = !differsFromStarter(state.activeComponentId, state.config);
    const clearBtn = this.shadowRoot?.getElementById('clear-btn') as HTMLButtonElement | null;
    if (clearBtn)
      clearBtn.disabled =
        !state.config.interactions.length &&
        !Object.keys(state.config.effects ?? {}).length &&
        !Object.keys(state.config.sequences ?? {}).length &&
        !Object.keys(state.config.conditions ?? {}).length;
    const timelineBtn = this.shadowRoot?.getElementById('timeline-toggle');
    timelineBtn?.setAttribute('aria-expanded', String(panel === 'timeline'));
  }

  private _exportConfig(): void {
    const { config, issues } = this.store.getState();
    if (
      hasErrors(issues) &&
      !confirm('This config has errors, so Interact may reject or skip parts of it. Export anyway?')
    )
      return;
    const json = JSON.stringify(toPlainConfig(config), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'interact-config.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  private _importConfig(): void {
    void importConfigFile(this.store);
  }
}

customElements.define('pg-toolbar', PgToolbar);
