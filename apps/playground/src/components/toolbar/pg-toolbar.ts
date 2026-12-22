import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import {
  setBottomPanel,
  resetConfig,
  setConfig,
  setJsonDraft,
  undo,
  redo,
} from '../../store/actions';
import { toPlainConfig } from '../../model/operations';
import { hasErrors, parseConfigText } from '../../model/validation';

export class PgToolbar extends BaseComponent {
  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: flex;
        align-items: center;
        gap: var(--pg-space-3);
        padding: 0 var(--pg-panel-padding);
        background: var(--pg-color-bg-secondary);
        border-bottom: var(--pg-border-width) solid var(--pg-color-border);
      }

      .title {
        font-size: var(--pg-font-size-lg);
        font-weight: var(--pg-font-weight-bold);
        color: var(--pg-color-text-primary);
        margin-right: auto;
      }

      .title span {
        color: var(--pg-color-accent);
      }

      .actions {
        display: flex;
        gap: var(--pg-space-2);
        margin-left: auto;
      }

      .pg-button--active {
        background: var(--pg-color-accent-muted);
        border-color: var(--pg-color-accent);
      }
      @media (max-width: 1050px) {
        .title { display: none; }
      }
      @media (max-width: 900px) {
        :host { flex-wrap: wrap; gap: 6px; padding: 6px 8px; justify-content: space-between; }
        .actions { width: 100%; gap: 4px; }
        button.pg-button { padding-inline: 6px; }
        .actions button { flex: 1; }
      }
    `;
  }

  protected render(state: PlaygroundState): void {
    if (this.shadowRoot!.querySelector('.toolbar')) return;
    this.shadowRoot!.innerHTML = `
      <div class="toolbar" style="display:contents">
        <button class="pg-button pg-button--secondary" id="outline">Outline</button>
        <div class="title"><span>Interact</span> Studio</div>
        <slot name="component-selector"></slot>
        <button class="pg-button pg-button--secondary" id="inspector">Inspector</button>
        <div class="actions">
          <button class="pg-button pg-button--secondary" id="undo-btn" aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
          <button class="pg-button pg-button--secondary" id="redo-btn" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">Redo</button>
          <button class="pg-button pg-button--secondary" id="import-btn">Import</button>
          <button class="pg-button pg-button--secondary" id="export-btn">Export</button>
          <button class="pg-button pg-button--secondary" id="json-toggle">JSON</button>
          <button class="pg-button pg-button--secondary" id="timeline-toggle">Timeline</button>
          <button class="pg-button pg-button--secondary" id="clear-btn">Clear</button>
        </div>
      </div>
    `;

    for (const id of ['outline', 'inspector']) {
      this.shadowRoot!.getElementById(id)!.onclick = () => {
        this.dispatchEvent(new CustomEvent('toggle-panel', { detail: id, bubbles: true }));
      };
    }
    this.shadowRoot!.getElementById('json-toggle')!.addEventListener('click', () => {
      const current = this.store.getState().bottomPanel;
      this.store.dispatch(setBottomPanel(current === 'json' ? 'none' : 'json'));
    });

    this.shadowRoot!.getElementById('timeline-toggle')!.addEventListener('click', () => {
      const current = this.store.getState().bottomPanel;
      this.store.dispatch(setBottomPanel(current === 'timeline' ? 'none' : 'timeline'));
    });

    this.shadowRoot!.getElementById('clear-btn')!.addEventListener('click', () => {
      this.store.dispatch(resetConfig());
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
    const jsonBtn = this.shadowRoot?.getElementById('json-toggle');
    const timelineBtn = this.shadowRoot?.getElementById('timeline-toggle');
    jsonBtn?.setAttribute('aria-expanded', String(panel === 'json'));
    timelineBtn?.setAttribute('aria-expanded', String(panel === 'timeline'));
    jsonBtn?.classList.toggle('pg-button--active', panel === 'json');
    timelineBtn?.classList.toggle('pg-button--active', panel === 'timeline');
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
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return;
      file.text().then((text) => {
        const { issues } = parseConfigText(text);
        if (issues.some((issue) => issue.code === 'JSON_PARSE' || issue.code === 'ROOT')) {
          this.store.dispatch(setJsonDraft({ text, issues }));
          this.store.dispatch(setBottomPanel('json'));
          return;
        }
        this.store.dispatch(setConfig(JSON.parse(text)));
        if (hasErrors(this.store.getState().issues)) this.store.dispatch(setBottomPanel('json'));
      });
    });
    input.click();
  }
}

customElements.define('pg-toolbar', PgToolbar);
