import { sharedSheet } from '../base/BaseComponent';
import { store } from '../../store/PlaygroundStore';
import { patch, setField } from '../../store/actions';
import type { PlaygroundState } from '../../types';
import { fieldPath, type EditContext } from '../../model/editing';
import { pathKey, setAt, startsWith, type ConfigPath } from '../../model/paths';
import { esc } from '../../utils/dom';
import type { Issue } from '../../model/validation';
import { formStyles, type FieldMarker, type FormContext } from './form';
import { groupStyles } from './groups';

/** What an inspector sub-editor needs to show and change the selected node. */
export interface EditorBinding {
  state: PlaygroundState;
  ctx: EditContext;
  issues: readonly Issue[];
  markers: Record<string, FieldMarker>;
  /** Body fields can't be changed here (e.g. switching the effect kind of an override). */
  structureLocked: boolean;
  /** Writes a field of the selected node, following the edit scope. `undefined` removes it. */
  write(key: ConfigPath, value: unknown): void;
  /** Writes several body fields in one undoable step. */
  writeMany(values: Record<string, unknown>): void;
  /** Removes the value set at this location, so the shared definition applies again. */
  reset(key: ConfigPath): void;
  /** Form context for fields keyed relative to the node. */
  form(values?: unknown, base?: ConfigPath): FormContext;
}

export function createBinding(state: PlaygroundState, ctx: EditContext): EditorBinding {
  const { node, scope } = ctx;
  const markers: Record<string, FieldMarker> = {};
  if (scope) {
    for (const key of ctx.overridden)
      markers[key] =
        scope === 'local'
          ? { text: 'Overridden here', reset: 'Use shared' }
          : { text: 'This usage overrides it', reset: 'Remove override' };
  }

  const write = (key: ConfigPath, value: unknown) => {
    const [top, ...rest] = key;
    const path = fieldPath(ctx, String(top));
    if (scope === 'local' && rest.length) {
      store.dispatch(setField(path, setAt(ctx.values[top as string], rest, value)));
    } else {
      store.dispatch(setField([...path, ...rest], value));
    }
  };
  const reset = (key: ConfigPath) => store.dispatch(setField([...node.path, key[0]], undefined));

  return {
    state,
    ctx,
    issues: state.issues,
    markers,
    structureLocked: scope === 'local',
    write,
    writeMany: (values) => store.dispatch(patch(ctx.writePath, values)),
    reset,
    form: (values = ctx.values, base: ConfigPath = []) => ({
      values,
      issues: state.issues,
      issueBases: ctx.issueBases.map((path) => [...path, ...base]),
      markers: base.length ? undefined : markers,
      onChange: (key, value) => write([...base, ...key], value),
      onReset: (key) => reset([...base, ...key]),
    }),
  };
}

const editorSheets = new Map<string, CSSStyleSheet>();

function sheetFor(css: string): CSSStyleSheet {
  let sheet = editorSheets.get(css);
  if (!sheet) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    editorSheets.set(css, sheet);
  }
  return sheet;
}

/** Shared inspector section styles. */
export const sectionStyles = /* css */ `
  :host { display: block; }
  [hidden] { display: none !important; }
  .section { padding-block: var(--pg-space-3); border-top: var(--pg-border-width) solid var(--pg-color-border); }
  .section:first-child { border-top: none; padding-top: 0; }
  details.section > summary { cursor: pointer; list-style: none; margin-bottom: 0; justify-content: flex-start; }
  details.section > summary::-webkit-details-marker { display: none; }
  details.section > summary::before {
    content: '';
    width: 6px;
    height: 6px;
    flex-shrink: 0;
    border-right: 1.5px solid currentColor;
    border-bottom: 1.5px solid currentColor;
    transform: rotate(-45deg);
    transition: transform var(--pg-transition-fast);
  }
  details.section[open] > summary { margin-bottom: var(--pg-space-2); }
  details.section[open] > summary::before { transform: rotate(45deg); }
  details.section > summary:hover { color: var(--pg-color-text-primary); }
  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--pg-space-2);
    font-size: var(--pg-font-size-xs);
    font-weight: var(--pg-font-weight-bold);
    color: var(--pg-color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: var(--pg-space-2);
  }
  .row { display: flex; align-items: center; gap: var(--pg-space-2); flex-wrap: wrap; }
  .row.end { justify-content: flex-end; }
  .muted { color: var(--pg-color-text-muted); font-size: var(--pg-font-size-xs); }
  .segmented {
    display: flex;
    border: var(--pg-border-width) solid var(--pg-color-border);
    border-radius: var(--pg-radius-md);
    overflow: hidden;
  }
  .segmented button {
    flex: 1;
    min-height: 28px;
    background: var(--pg-color-bg-tertiary);
    color: var(--pg-color-text-secondary);
    border: none;
    border-inline-end: var(--pg-border-width) solid var(--pg-color-border);
    font-size: var(--pg-font-size-xs);
    cursor: pointer;
  }
  .segmented button:last-child { border-inline-end: none; }
  .segmented button[aria-pressed='true'] {
    background: var(--pg-color-accent-muted);
    color: var(--pg-color-accent);
    font-weight: var(--pg-font-weight-medium);
  }
  .segmented button:disabled { opacity: 0.45; cursor: not-allowed; }
  .callout {
    font-size: var(--pg-font-size-xs);
    line-height: 1.45;
    padding: var(--pg-space-2);
    border-radius: var(--pg-radius-sm);
    background: var(--pg-color-bg-tertiary);
    border-inline-start: 3px solid var(--pg-color-border);
    margin-bottom: var(--pg-space-2);
  }
  .callout.error { border-color: var(--pg-color-danger); }
  .callout.warning { border-color: var(--pg-color-warning); }
  .callout.info { border-color: var(--pg-color-accent); }
  .callout ul { margin: var(--pg-space-1) 0 0; padding-inline-start: var(--pg-space-4); }
  .match-note {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--pg-space-2);
    margin-top: var(--pg-space-2);
    font-size: var(--pg-font-size-xs);
    line-height: 1.45;
    color: var(--pg-color-text-muted);
  }
  .match-note.warning, .match-note.info {
    display: block;
    padding: var(--pg-space-2);
    border-radius: var(--pg-radius-sm);
    background: var(--pg-color-bg-tertiary);
    border-inline-start: 3px solid var(--pg-color-warning);
    color: var(--pg-color-text-secondary);
  }
  .match-note.info { border-color: var(--pg-color-accent); }
  .match-note code { font-family: var(--pg-font-mono); word-break: break-all; }
  .badge {
    display: inline-block;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: var(--pg-radius-sm);
    background: var(--pg-color-bg-surface);
    color: var(--pg-color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    font-weight: var(--pg-font-weight-medium);
    white-space: nowrap;
  }
  .badge.shared { color: var(--pg-color-accent); }
  .badge.error { color: var(--pg-color-danger); }
  .badge.warning { color: var(--pg-color-warning); }
  .node-list { list-style: none; margin: 0 0 var(--pg-space-2); padding: 0; display: grid; gap: 2px; }
  .node-item { display: flex; align-items: center; gap: 2px; border-radius: var(--pg-radius-sm); }
  .node-item[aria-current='true'] { background: var(--pg-color-accent-muted); }
  .node-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--pg-space-2);
    padding: var(--pg-space-1) var(--pg-space-2);
    background: none;
    border: none;
    color: var(--pg-color-text-primary);
    font-size: var(--pg-font-size-sm);
    text-align: start;
    cursor: pointer;
    border-radius: var(--pg-radius-sm);
  }
  .node-main:hover { background: var(--pg-color-bg-hover); }
  .node-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .icon-btn {
    width: 24px;
    height: 24px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: var(--pg-radius-sm);
    color: var(--pg-color-text-muted);
    cursor: pointer;
    font-size: 13px;
  }
  .icon-btn:hover { background: var(--pg-color-bg-hover); color: var(--pg-color-text-primary); }
  .icon-btn.danger:hover { color: var(--pg-color-danger); }
  .icon-btn:disabled { opacity: 0.3; cursor: default; }
  .empty { color: var(--pg-color-text-muted); font-size: var(--pg-font-size-sm); font-style: italic; }
  .add-row { display: flex; gap: var(--pg-space-2); flex-wrap: wrap; }
  .add-row .pg-select { flex: 1; width: auto; min-width: 0; }
  .card {
    padding: var(--pg-space-2);
    background: var(--pg-color-bg-tertiary);
    border-radius: var(--pg-radius-md);
    margin-bottom: var(--pg-space-2);
  }
  .card .pg-input, .card .pg-select { background: var(--pg-color-bg-secondary); }
  .usages { margin: var(--pg-space-1) 0 0; padding-inline-start: var(--pg-space-4); font-size: var(--pg-font-size-xs); }
  .danger-text:hover { color: var(--pg-color-danger); }
  .issue-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--pg-space-1); }
  .issue-list li { font-size: var(--pg-font-size-xs); line-height: 1.4; padding-inline-start: var(--pg-space-2); border-inline-start: 2px solid; }
  .issue-list li.error { border-color: var(--pg-color-danger); }
  .issue-list li.warning { border-color: var(--pg-color-warning); }
  .issue-list li.info { border-color: var(--pg-color-text-muted); color: var(--pg-color-text-muted); }
  .issue-list code { font-family: var(--pg-font-mono); color: var(--pg-color-text-muted); }
  .issue-list .hint { color: var(--pg-color-text-muted); }
  ${formStyles}
  ${groupStyles}
`;

/** Issues of the node (and its shared definition), with their location relative to it. */
export function renderNodeIssues(
  host: HTMLElement,
  issues: readonly Issue[],
  bases: readonly ConfigPath[],
  exclude: (path: ConfigPath) => boolean = () => false,
): void {
  const items: string[] = [];
  for (const issue of issues) {
    const base = bases.find((b) => startsWith(issue.path, b));
    if (!base || exclude(issue.path)) continue;
    const relative = issue.path
      .slice(base.length)
      .map((segment) => (typeof segment === 'number' ? `#${segment + 1}` : segment))
      .join(' › ');
    const location = relative
      ? `<button type="button" class="link issue-link" data-issue="${esc(pathKey(issue.path))}"><code>${esc(relative)}</code></button> `
      : '';
    items.push(`<li class="${issue.severity}">
      ${location}${esc(issue.message)}
      ${issue.hint ? `<div class="hint">${esc(issue.hint)}</div>` : ''}</li>`);
  }
  host.hidden = !items.length;
  host.innerHTML = items.length
    ? `<ul class="issue-list" role="status">${items.join('')}</ul>`
    : '';
  host.onclick = (event) => {
    const link = (event.target as HTMLElement).closest<HTMLElement>('.issue-link');
    const root = host.getRootNode();
    if (link && root instanceof ShadowRoot) focusIssueField(root, link.dataset.issue!);
  };
}

/** Focuses the field showing the issue at `key`, searching nested editors' shadow roots. */
function focusIssueField(root: ShadowRoot, key: string): boolean {
  for (const issue of root.querySelectorAll<HTMLElement>('.field-issues [data-issue]')) {
    if (issue.dataset.issue !== key) continue;
    const field = issue.closest('.field');
    const control = field?.querySelector<HTMLElement>('input, select, textarea');
    field?.scrollIntoView({ block: 'center' });
    control?.focus({ preventScroll: true });
    return true;
  }
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot && focusIssueField(element.shadowRoot, key)) return true;
  }
  return false;
}

/** A controlled inspector part: the owning editor passes a binding instead of it reading the store. */
export abstract class SubEditor extends HTMLElement {
  private _binding: EditorBinding | null = null;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot!.adoptedStyleSheets = [
      sharedSheet,
      sheetFor(sectionStyles),
      sheetFor(this.styles),
    ];
  }

  protected get styles(): string {
    return '';
  }

  get binding(): EditorBinding | null {
    return this._binding;
  }

  set binding(binding: EditorBinding | null) {
    this._binding = binding;
    if (binding) this.update(binding);
    else this.shadowRoot!.replaceChildren();
  }

  protected abstract update(binding: EditorBinding): void;
}
