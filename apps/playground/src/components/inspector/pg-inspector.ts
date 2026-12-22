import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { select } from '../../store/actions';
import { esc } from '../../utils/dom';
import { nodeKind, type Selection } from '../../model/entities';
import { describePath, type Issue } from '../../model/validation';
import type { ConfigPath } from '../../model/paths';

interface Crumb {
  label: string;
  selection: Selection;
}

/** The nearest node that contains a config location. */
export function nodeOf(path: ConfigPath): ConfigPath | null {
  for (let end = path.length; end >= 2; end--) {
    const candidate = path.slice(0, end);
    if (nodeKind(candidate)) return candidate;
  }
  return null;
}

function crumbs(state: PlaygroundState, selection: Selection): Crumb[] {
  const result: Crumb[] = [];
  const add = (path: ConfigPath, last: boolean) => {
    for (let end = 2; end <= path.length; end += 2) {
      const partial = path.slice(0, end);
      if (!nodeKind(partial)) continue;
      const label = describePath(state.config, partial).split(' › ').pop()!;
      result.push({ label, selection: { path: partial } });
    }
    if (last && result.length) result[result.length - 1].selection = selection;
  };
  if (selection.via) {
    add(selection.via, false);
    result.push({
      label: describePath(state.config, selection.path).split(' › ').pop()!,
      selection,
    });
  } else {
    add(selection.path, true);
  }
  return result;
}

export class PgInspector extends BaseComponent {
  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: flex;
        flex-direction: column;
        background: var(--pg-color-bg-secondary);
        border-left: var(--pg-border-width) solid var(--pg-color-border);
        overflow-y: auto;
      }
      .header {
        padding: var(--pg-space-2) var(--pg-panel-padding);
        border-bottom: var(--pg-border-width) solid var(--pg-color-border);
        flex-shrink: 0;
        min-height: 37px;
        display: flex;
        align-items: center;
      }
      .title {
        font-size: var(--pg-font-size-xs);
        font-weight: var(--pg-font-weight-bold);
        color: var(--pg-color-text-muted);
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }
      nav ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 2px; font-size: var(--pg-font-size-xs); }
      nav li + li::before { content: '›'; color: var(--pg-color-text-muted); margin-inline-end: 2px; }
      nav button { background: none; border: none; padding: 0; color: var(--pg-color-accent); cursor: pointer; font-size: inherit; }
      nav [aria-current='page'] { color: var(--pg-color-text-primary); font-weight: var(--pg-font-weight-medium); }
      .body { flex: 1; padding: var(--pg-panel-padding); overflow-y: auto; overflow-x: hidden; min-width: 0; }
      .empty { color: var(--pg-color-text-muted); font-size: var(--pg-font-size-sm); text-align: center; padding-block: var(--pg-space-6); }
      .summary { font-size: var(--pg-font-size-xs); }
      .summary h3 { font-size: var(--pg-font-size-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--pg-color-text-muted); margin: 0 0 var(--pg-space-2); }
      .summary ul { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--pg-space-2); }
      .summary li { padding-inline-start: var(--pg-space-2); border-inline-start: 2px solid var(--pg-color-border); }
      .summary li.error { border-color: var(--pg-color-danger); }
      .summary li.warning { border-color: var(--pg-color-warning); }
      .summary button { background: none; border: none; padding: 0; color: var(--pg-color-accent); cursor: pointer; font-size: inherit; text-align: start; }
      [hidden] { display: none !important; }
    `;
  }

  private issueTargets: Issue[] = [];

  protected render(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    if (!root.querySelector('.body')) {
      root.innerHTML = `
        <div class="header"><span class="title">Inspector</span><nav aria-label="Selected item" hidden><ol></ol></nav></div>
        <div class="body">
          <div class="placeholder">
            <div class="empty">Select an interaction, effect or sequence in the outline, or pick an element on the stage.</div>
            <div class="summary"></div>
          </div>
          <div class="editors"><slot></slot></div>
        </div>`;
      root.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>(
          'button[data-crumb], button[data-issue]',
        );
        if (!button) return;
        if (button.dataset.crumb) {
          this.store.dispatch(select(JSON.parse(button.dataset.crumb)));
        } else {
          const path = nodeOf(this.issueTargets[Number(button.dataset.issue)].path);
          if (path) this.store.dispatch(select({ path }));
        }
      });
    }

    const selection = state.selection;
    const title = root.querySelector<HTMLElement>('.title')!;
    const nav = root.querySelector<HTMLElement>('nav')!;
    root.querySelector<HTMLElement>('.placeholder')!.hidden = !!selection;
    root.querySelector<HTMLElement>('.editors')!.hidden = !selection;
    title.hidden = !!selection;
    nav.hidden = !selection;

    if (selection) {
      const items = crumbs(state, selection);
      nav.querySelector('ol')!.innerHTML = items
        .map((crumb, i) =>
          i === items.length - 1
            ? `<li aria-current="page">${esc(crumb.label)}</li>`
            : `<li><button type="button" data-crumb='${esc(JSON.stringify(crumb.selection))}'>${esc(crumb.label)}</button></li>`,
        )
        .join('');
      return;
    }

    this.issueTargets = state.issues.filter((issue) => issue.severity !== 'info');
    root.querySelector('.summary')!.innerHTML = this.issueTargets.length
      ? `<h3>${this.issueTargets.length} issue${this.issueTargets.length === 1 ? '' : 's'} in the config</h3>
        <ul>${this.issueTargets
          .map(
            (issue, i) => `<li class="${issue.severity}">
              <button type="button" data-issue="${i}">${esc(describePath(state.config, issue.path))}</button>
              <div>${esc(issue.message)}</div></li>`,
          )
          .join('')}</ul>`
      : '';
  }
}

customElements.define('pg-inspector', PgInspector);
