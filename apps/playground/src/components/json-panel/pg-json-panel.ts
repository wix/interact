import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState, Action } from '../../types';
import { setConfig, setJsonDraft } from '../../store/actions';
import { toPlainConfig } from '../../model/operations';
import { describePath, parseConfigText, type Issue } from '../../model/validation';
import { goToIssue, nodeOf } from '../inspector/issue-focus';
import { esc } from '../../utils/dom';
import { JSON_HIGHLIGHT_NAMES, tokenizeJson, type JsonHighlightKind } from './json-highlighter';

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export class PgJsonPanel extends BaseComponent {
  private _editor: HTMLDivElement | null = null;
  private _draft = '';
  private _lastValidText = '';
  /** The config issues the status lists as links, by their `data-issue` index. */
  private _linkedIssues: Issue[] = [];

  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: none;
        background: var(--pg-color-bg-secondary);
        border-top: var(--pg-border-width) solid var(--pg-color-border);
        flex-direction: column;
        height: var(--pg-json-panel-height);
      }

      :host(.open) {
        display: flex;
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--pg-space-1) var(--pg-panel-padding);
        font-size: var(--pg-font-size-xs);
        font-weight: var(--pg-font-weight-bold);
        color: var(--pg-color-text-muted);
        text-transform: uppercase;
        letter-spacing: 0.08em;
        border-bottom: var(--pg-border-width) solid var(--pg-color-border);
        flex-shrink: 0;
      }

      .editor {
        flex: 1;
        min-height: 0;
        overflow: auto;
        background: var(--pg-color-bg-primary);
        color: var(--pg-color-text-primary);
        font-family: var(--pg-font-mono);
        font-size: var(--pg-font-size-sm);
        line-height: var(--pg-line-height);
        padding: var(--pg-space-3);
        border: none;
        outline: none;
        white-space: pre;
        tab-size: 2;
        caret-color: var(--pg-color-text-primary);
      }

      .editor:focus {
        outline: none;
      }

      .status {
        display: flex;
        align-items: center;
        gap: var(--pg-space-2);
        flex-wrap: wrap;
        padding: var(--pg-space-1) var(--pg-panel-padding);
        font-size: var(--pg-font-size-xs);
        border-top: var(--pg-border-width) solid var(--pg-color-border);
        color: var(--pg-color-text-muted);
        text-transform: none;
        letter-spacing: 0;
        font-weight: var(--pg-font-weight-normal);
      }
      .status:empty { display: none; }
      .status .error { color: var(--pg-color-danger); }
      .status .warning { color: var(--pg-color-warning); }
      .status ul { margin: 0; padding-inline-start: var(--pg-space-4); width: 100%; max-height: 72px; overflow: auto; }
      .status button { text-transform: none; }
      .status .issue-link {
        background: none;
        border: none;
        padding: 0;
        color: var(--pg-color-accent);
        font: inherit;
        cursor: pointer;
        text-align: start;
      }
      .status .issue-link:hover { text-decoration: underline; }
      .header-actions { display: flex; gap: var(--pg-space-2); }

      ::highlight(${JSON_HIGHLIGHT_NAMES.key}) {
        color: var(--pg-color-accent-hover);
      }

      ::highlight(${JSON_HIGHLIGHT_NAMES.string}) {
        color: var(--pg-color-success);
      }

      ::highlight(${JSON_HIGHLIGHT_NAMES.number}) {
        color: var(--pg-color-accent);
      }

      ::highlight(${JSON_HIGHLIGHT_NAMES.literal}) {
        color: var(--pg-color-text-secondary);
      }

      ::highlight(${JSON_HIGHLIGHT_NAMES.punctuation}) {
        color: var(--pg-color-text-muted);
      }
    `;
  }

  protected render(state: PlaygroundState): void {
    this.classList.toggle('open', state.bottomPanel === 'json');

    if (!this.shadowRoot!.querySelector('.json-panel')) {
      this.shadowRoot!.innerHTML = `
        <div class="json-panel" style="display:contents">
          <div class="header">InteractConfig JSON
            <span class="header-actions">
              <button class="pg-button pg-button--small pg-button--secondary" id="discard" hidden>Discard draft</button>
              <button class="pg-button pg-button--small" id="copy" aria-live="polite">Copy JSON</button>
            </span>
          </div>
          <div
            class="editor"
            contenteditable="plaintext-only"
            role="textbox"
            aria-multiline="true"
            spellcheck="false"
            aria-describedby="json-status"
          ></div>
          <div class="status" id="json-status" role="status"></div>
        </div>
      `;
      this._editor = this.shadowRoot!.querySelector('.editor');
      const copy = this.shadowRoot!.querySelector<HTMLButtonElement>('#copy')!;
      this.shadowRoot!.querySelector<HTMLButtonElement>('#discard')!.onclick = () => {
        this.store.dispatch(setJsonDraft(null));
        this._setEditorText(this._lastValidText);
      };
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(
            JSON.stringify(toPlainConfig(this.store.getState().config), null, 2),
          );
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Copy failed';
        }
        setTimeout(() => {
          copy.textContent = 'Copy JSON';
        }, 1800);
      };
      this.shadowRoot!.querySelector<HTMLElement>('.status')!.addEventListener('click', (event) => {
        const link = (event.target as HTMLElement).closest<HTMLElement>('.issue-link');
        const issue = link && this._linkedIssues[Number(link.dataset.issue)];
        if (issue) goToIssue(issue, this);
      });
      this._editor!.addEventListener('input', () => this._handleInput());
      this._editor!.addEventListener('blur', () => this._handleBlur());
    }

    this._syncFromState(state);
  }

  protected onStateChange(state: PlaygroundState, _action: Action): void {
    this.classList.toggle('open', state.bottomPanel === 'json');
    this._syncFromState(state);
  }

  disconnectedCallback(): void {
    this._clearHighlights();
    super.disconnectedCallback();
  }

  private _syncFromState(state: PlaygroundState): void {
    const formatted = JSON.stringify(toPlainConfig(state.config), null, 2);
    this._lastValidText = formatted;

    if (this._editor && this.shadowRoot!.activeElement !== this._editor) {
      this._setEditorText(state.jsonDraft?.text ?? formatted);
    }
    this._renderStatus(state);
  }

  private _renderStatus(state: PlaygroundState): void {
    const status = this.shadowRoot!.querySelector<HTMLElement>('.status');
    const discard = this.shadowRoot!.querySelector<HTMLButtonElement>('#discard');
    if (!status || !discard) return;
    const draft = state.jsonDraft;
    discard.hidden = !draft;
    // Issues in rejected text name JSON paths; issues in the config link to their fields.
    const list = (issues: readonly Issue[], linked: boolean) => {
      this._linkedIssues = linked ? issues.slice(0, 20) : [];
      return `<ul>${issues
        .slice(0, 20)
        .map((i, n) => {
          const location =
            linked && nodeOf(i.path)
              ? `<button type="button" class="issue-link" data-issue="${n}">${esc(describePath(state.config, i.path))}</button> `
              : i.path.length
                ? `<code>${esc(i.path.join('.'))}</code> `
                : '';
          return `<li class="${i.severity}">${location}${esc(i.message)}</li>`;
        })
        .join('')}</ul>`;
    };
    if (draft) {
      status.innerHTML = `<span class="error">This JSON can't be used yet.</span>
        <span>The inspector and preview keep the last config until the JSON is valid.</span>${list(draft.issues, false)}`;
      return;
    }
    const errors = state.issues.filter((i) => i.severity === 'error');
    const warnings = state.issues.filter((i) => i.severity === 'warning');
    const linkedList = (issues: readonly Issue[]) => list(issues, true);
    status.innerHTML = errors.length
      ? `<span class="error">${errors.length} error${errors.length === 1 ? '' : 's'}.</span>
         <span>The preview runs the last config without errors.</span>${linkedList(errors)}`
      : warnings.length
        ? `<span class="warning">${warnings.length} warning${warnings.length === 1 ? '' : 's'}.</span>${linkedList(warnings)}`
        : '';
  }

  private _setEditorText(text: string): void {
    if (!this._editor) return;
    this._draft = text;
    if (this._editor.textContent !== text) {
      this._editor.textContent = text;
    }
    this._refreshHighlights();
  }

  private _handleInput(): void {
    if (!this._editor) return;
    this._draft = this._editor.textContent ?? '';
    this._refreshHighlights();
  }

  private _handleBlur(): void {
    if (!this._editor) return;

    const text = this._draft;
    if (text === this._lastValidText) {
      if (this.store.getState().jsonDraft) this.store.dispatch(setJsonDraft(null));
      return;
    }

    const { config, issues } = parseConfigText(text);
    this.store.dispatch(config ? setConfig(config) : setJsonDraft({ text, issues }));
  }

  private _refreshHighlights(): void {
    if (!this._editor || !this._supportsCustomHighlights()) return;

    this._clearHighlights();

    const text = this._draft;
    if (!text) return;

    const segments = this._collectTextSegments();
    if (!segments.length) return;

    const rangesByKind: Record<JsonHighlightKind, Range[]> = {
      key: [],
      string: [],
      number: [],
      literal: [],
      punctuation: [],
    };

    for (const token of tokenizeJson(text)) {
      const range = this._createRange(segments, token.start, token.end);
      if (range) {
        rangesByKind[token.kind].push(range);
      }
    }

    for (const kind of Object.keys(rangesByKind) as JsonHighlightKind[]) {
      const ranges = rangesByKind[kind];
      if (ranges.length > 0) {
        CSS.highlights.set(JSON_HIGHLIGHT_NAMES[kind], new Highlight(...ranges));
      }
    }
  }

  private _clearHighlights(): void {
    if (!this._supportsCustomHighlights()) return;

    for (const name of Object.values(JSON_HIGHLIGHT_NAMES)) {
      CSS.highlights.delete(name);
    }
  }

  private _supportsCustomHighlights(): boolean {
    return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
  }

  private _collectTextSegments(): TextSegment[] {
    if (!this._editor) return [];

    const walker = this.ownerDocument.createTreeWalker(this._editor, NodeFilter.SHOW_TEXT);
    const segments: TextSegment[] = [];
    let offset = 0;

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!(node instanceof Text) || node.data.length === 0) {
        continue;
      }

      segments.push({
        node,
        start: offset,
        end: offset + node.data.length,
      });
      offset += node.data.length;
    }

    return segments;
  }

  private _createRange(segments: TextSegment[], start: number, end: number): Range | null {
    if (end <= start) return null;

    const startPosition = this._resolvePosition(segments, start);
    const endPosition = this._resolvePosition(segments, end);
    if (!startPosition || !endPosition) return null;

    const range = new Range();
    range.setStart(startPosition.node, startPosition.offset);
    range.setEnd(endPosition.node, endPosition.offset);
    return range;
  }

  private _resolvePosition(
    segments: TextSegment[],
    index: number,
  ): { node: Text; offset: number } | null {
    for (const segment of segments) {
      if (index <= segment.end) {
        return {
          node: segment.node,
          offset: Math.min(index - segment.start, segment.node.data.length),
        };
      }
    }

    const last = segments[segments.length - 1];
    if (!last) return null;

    return {
      node: last.node,
      offset: last.node.data.length,
    };
  }
}

customElements.define('pg-json-panel', PgJsonPanel);
