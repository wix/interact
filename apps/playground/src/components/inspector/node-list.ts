import { store } from '../../store/PlaygroundStore';
import { duplicate, move, remove, select } from '../../store/actions';
import { esc } from '../../utils/dom';
import {
  EFFECT_KIND_LABELS,
  effectKind,
  effectLabel,
  resolveNode,
  type Obj,
  type Selection,
} from '../../model/entities';
import { getAt, samePath, startsWith, type ConfigPath } from '../../model/paths';
import type { Issue } from '../../model/validation';
import type { PlaygroundState } from '../../types';

export interface NodeListItem {
  path: ConfigPath;
  via?: ConfigPath;
  label: string;
  badges: string;
  severity?: 'error' | 'warning';
}

const lists = new WeakMap<HTMLElement, NodeListItem[]>();

function worstSeverity(issues: readonly Issue[], paths: ConfigPath[]): NodeListItem['severity'] {
  const relevant = issues.filter((issue) => paths.some((p) => startsWith(issue.path, p)));
  if (relevant.some((i) => i.severity === 'error')) return 'error';
  if (relevant.some((i) => i.severity === 'warning')) return 'warning';
  return undefined;
}

export function issueBadge(severity: NodeListItem['severity']): string {
  if (!severity) return '';
  return `<span class="badge ${severity}" title="${severity === 'error' ? 'Has errors' : 'Has warnings'}">${severity === 'error' ? 'Error' : 'Warning'}</span>`;
}

export function effectItems(
  state: PlaygroundState,
  listPath: ConfigPath,
  via?: ConfigPath,
): NodeListItem[] {
  const list = getAt(state.config, listPath);
  if (!Array.isArray(list)) return [];
  return list.map((_, i) => {
    const path = [...listPath, i];
    const resolved = resolveNode(state.config, path);
    const merged = resolved?.merged ?? {};
    const kind = effectKind(merged);
    const target = (resolved?.local.selector ?? resolved?.local.key) as string | undefined;
    return {
      path,
      via,
      label: effectLabel(merged, 'Effect'),
      badges: [
        kind ? `<span class="badge">${EFFECT_KIND_LABELS[kind]}</span>` : '',
        resolved?.refId
          ? `<span class="badge ${resolved.missingRef ? 'error' : 'shared'}" title="Shared effect">${esc(resolved.refId)}${resolved.missingRef ? ' (missing)' : ''}</span>`
          : '',
        target ? `<span class="muted">${esc(target)}</span>` : '',
      ].join(''),
      severity: worstSeverity(
        state.issues,
        resolved?.sharedPath ? [path, resolved.sharedPath] : [path],
      ),
    };
  });
}

export function sequenceItems(state: PlaygroundState, listPath: ConfigPath): NodeListItem[] {
  const list = getAt(state.config, listPath);
  if (!Array.isArray(list)) return [];
  return list.map((_, i) => {
    const path = [...listPath, i];
    const resolved = resolveNode(state.config, path);
    const merged = resolved?.merged ?? {};
    const count = Array.isArray(merged.effects) ? merged.effects.length : 0;
    return {
      path,
      label: `Sequence ${i + 1}`,
      badges: [
        `<span class="muted">${count} effect${count === 1 ? '' : 's'}${merged.offset ? `, ${merged.offset}ms apart` : ''}</span>`,
        resolved?.refId
          ? `<span class="badge ${resolved.missingRef ? 'error' : 'shared'}">${esc(resolved.refId)}${resolved.missingRef ? ' (missing)' : ''}</span>`
          : '',
      ].join(''),
      severity: worstSeverity(
        state.issues,
        resolved?.sharedPath ? [path, resolved.sharedPath] : [path],
      ),
    };
  });
}

function onClick(this: HTMLElement, event: Event): void {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button[data-act]');
  const row = button?.closest<HTMLElement>('[data-index]');
  const items = lists.get(this);
  if (!button || !row || !items) return;
  const index = Number(row.dataset.index);
  const item = items[index];
  if (!item) return;
  const position = item.path[item.path.length - 1] as number;
  switch (button.dataset.act) {
    case 'select':
      store.dispatch(select({ path: item.path, via: item.via }));
      break;
    case 'up':
      store.dispatch(move(item.path, position - 1));
      break;
    case 'down':
      store.dispatch(move(item.path, position + 1));
      break;
    case 'duplicate':
      store.dispatch(duplicate(item.path));
      break;
    case 'remove':
      store.dispatch(remove(item.path));
      break;
  }
}

/** An ordered list of effects or sequences that can be selected, reordered, duplicated and removed. */
export function renderNodeList(
  host: HTMLElement,
  items: NodeListItem[],
  selection: Selection | null,
  emptyText: string,
): void {
  if (!lists.has(host)) host.addEventListener('click', onClick);
  lists.set(host, items);
  if (!items.length) {
    host.innerHTML = `<div class="empty">${esc(emptyText)}</div>`;
    return;
  }
  host.innerHTML = `<ol class="node-list">${items
    .map((item, i) => {
      const current = samePath(selection?.path, item.path);
      return `<li class="node-item" data-index="${i}" aria-current="${current}">
        <button type="button" class="node-main" data-act="select">
          <span class="node-label">${esc(item.label)}</span>${item.badges}${issueBadge(item.severity)}
        </button>
        <button type="button" class="icon-btn" data-act="up" aria-label="Move ${esc(item.label)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="icon-btn" data-act="down" aria-label="Move ${esc(item.label)} down" ${i === items.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="icon-btn" data-act="duplicate" aria-label="Duplicate ${esc(item.label)}">⧉</button>
        <button type="button" class="icon-btn danger" data-act="remove" aria-label="Remove ${esc(item.label)}">×</button>
      </li>`;
    })
    .join('')}</ol>`;
}

/** Options for adding a reference to a shared effect, labelled with what each one is. */
export function sharedEffectOptions(state: PlaygroundState): string {
  return Object.entries(state.config.effects ?? {})
    .map(([id, effect]) => {
      const kind = effectKind(effect as Obj);
      return `<option value="${esc(id)}">${esc(id)}${kind ? ` (${EFFECT_KIND_LABELS[kind].toLowerCase()})` : ''}</option>`;
    })
    .join('');
}
