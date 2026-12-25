import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { address, getComponent, matchesKey } from '@wix/interact-scenes';
import { insert, remove, select, setField } from '../../store/actions';
import { esc } from '../../utils/dom';
import {
  EFFECT_KIND_LABELS,
  effectKind,
  effectLabel,
  referenceCount,
  resolveNode,
  triggerDef,
  uniqueId,
  type Obj,
  type Selection,
} from '../../model/entities';
import { pathKey, samePath, startsWith, type ConfigPath } from '../../model/paths';
import type { Issue } from '../../model/validation';

interface Row {
  selection: Selection;
  depth: number;
  label: string;
  meta?: string;
  badge?: string;
  removable?: boolean;
}

function severity(
  issues: readonly Issue[],
  paths: ConfigPath[],
  deep: boolean,
): Issue['severity'] | null {
  const hits = issues.filter((issue) =>
    paths.some((p) =>
      deep ? startsWith(issue.path, p) : startsWith(issue.path, p) && !hasChildNode(issue.path, p),
    ),
  );
  if (hits.some((i) => i.severity === 'error')) return 'error';
  if (hits.some((i) => i.severity === 'warning')) return 'warning';
  return null;
}

function hasChildNode(path: ConfigPath, base: ConfigPath): boolean {
  return (
    ['effects', 'sequences'].includes(String(path[base.length])) &&
    typeof path[base.length + 1] === 'number'
  );
}

/** The outline: interactions with their effects and sequences, then shared definitions and conditions. */
export class PgInteractionList extends BaseComponent {
  private rows: Row[] = [];
  private bound = false;

  protected get componentStyles(): string {
    return /* css */ `
      :host { display: block; }
      h3 {
        margin: 0;
        padding: var(--pg-space-3) var(--pg-panel-padding) var(--pg-space-1);
        font-size: 11px;
        font-weight: var(--pg-font-weight-bold);
        color: var(--pg-color-text-muted);
        text-transform: uppercase;
        letter-spacing: 0.06em;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      ul { list-style: none; margin: 0; padding: 0; }
      li { display: flex; align-items: center; }
      li[aria-current='true'] { background: var(--pg-color-accent-muted); }
      .row {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: var(--pg-space-2);
        padding: 6px var(--pg-space-2) 6px calc(var(--pg-panel-padding) + var(--depth) * 14px);
        background: none;
        border: none;
        color: var(--pg-color-text-secondary);
        font: inherit;
        font-size: var(--pg-font-size-sm);
        text-align: start;
        cursor: pointer;
        min-height: 30px;
      }
      .row:hover { background: var(--pg-color-bg-hover); }
      li[aria-current='true'] .row { color: var(--pg-color-text-primary); }
      .label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .meta { font-size: 11px; color: var(--pg-color-text-muted); white-space: nowrap; }
      .badge {
        font-size: 10px;
        font-weight: var(--pg-font-weight-bold);
        padding: 1px 6px;
        border-radius: var(--pg-radius-sm);
        background: var(--pg-color-bg-tertiary);
        color: var(--pg-color-accent);
        white-space: nowrap;
      }
      .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
      .dot.error { background: var(--pg-color-danger); }
      .dot.warning { background: var(--pg-color-warning); }
      .remove {
        background: none;
        border: none;
        color: var(--pg-color-text-muted);
        padding: 2px 6px;
        cursor: pointer;
        opacity: 0;
      }
      li:hover .remove, .remove:focus-visible { opacity: 1; }
      .remove:hover { color: var(--pg-color-danger); }
      .add { margin: var(--pg-space-2) var(--pg-panel-padding); }
      .link { background: none; border: none; padding: 0; color: var(--pg-color-accent); cursor: pointer; font-size: 11px; text-transform: none; letter-spacing: 0; }
      .empty { padding: var(--pg-space-1) var(--pg-panel-padding); color: var(--pg-color-text-muted); font-size: var(--pg-font-size-sm); }
    `;
  }

  protected render(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    const focused = (root.activeElement as HTMLElement | null)?.dataset.key;
    const { config, issues, selection } = state;
    const keys = getComponent(state.activeComponentId)?.keys ?? [];
    const rows: Row[] = [];
    const sections: string[] = [];

    const effectRow = (path: ConfigPath, depth: number, via?: ConfigPath): Row => {
      const resolved = resolveNode(config, path);
      const merged = resolved?.merged ?? {};
      const kind = effectKind(merged);
      const target =
        keys.find((k) => matchesKey(k, resolved?.local as never))?.label ??
        (resolved?.local.selector as string | undefined);
      const level = severity(
        issues,
        resolved?.sharedPath ? [path, resolved.sharedPath] : [path],
        true,
      );
      return {
        selection: { path, via },
        depth,
        label: effectLabel(merged),
        meta: [
          kind ? EFFECT_KIND_LABELS[kind] : '',
          target,
          resolved?.refId ? `↗ ${resolved.refId}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        badge: level ?? undefined,
        removable: true,
      };
    };

    const start = rows.length;
    config.interactions.forEach((interaction, i) => {
      const path = ['interactions', i];
      const source =
        keys.find((k) => matchesKey(k, interaction))?.label ?? (interaction.key || 'No element');
      rows.push({
        selection: { path },
        depth: 0,
        label: source,
        meta: triggerDef(interaction.trigger)?.label ?? String(interaction.trigger ?? 'No trigger'),
        badge: severity(issues, [path], false) ?? undefined,
        removable: true,
      });
      interaction.effects?.forEach((_, j) => rows.push(effectRow([...path, 'effects', j], 1)));
      interaction.sequences?.forEach((_, j) => {
        const sequencePath = [...path, 'sequences', j];
        const resolved = resolveNode(config, sequencePath);
        rows.push({
          selection: { path: sequencePath },
          depth: 1,
          label: `Sequence ${j + 1}`,
          meta: resolved?.refId ? `↗ ${resolved.refId}` : undefined,
          badge:
            severity(
              issues,
              resolved?.sharedPath ? [sequencePath, resolved.sharedPath] : [sequencePath],
              false,
            ) ?? undefined,
          removable: true,
        });
        const effectsPath = resolved?.sharedPath
          ? [...resolved.sharedPath, 'effects']
          : [...sequencePath, 'effects'];
        const effects = (resolved?.merged.effects as unknown[] | undefined) ?? [];
        effects.forEach((__, k) =>
          rows.push(
            effectRow([...effectsPath, k], 2, resolved?.sharedPath ? sequencePath : undefined),
          ),
        );
      });
    });
    sections.push(`<h3>Interactions</h3>${this.list(rows, start, selection, 'No interactions yet.')}
      <button type="button" class="pg-button pg-button--small pg-button--secondary add" data-act="add-interaction">+ Interaction</button>`);

    const effectIds = Object.keys(config.effects ?? {});
    if (effectIds.length) {
      const from = rows.length;
      for (const id of effectIds) {
        const path = ['effects', id];
        const kind = effectKind(config.effects[id] as Obj);
        const uses = referenceCount(config, 'effects', id);
        rows.push({
          selection: { path },
          depth: 0,
          label: id,
          meta: [kind ? EFFECT_KIND_LABELS[kind] : '', `${uses} use${uses === 1 ? '' : 's'}`]
            .filter(Boolean)
            .join(' · '),
          badge: severity(issues, [path], true) ?? undefined,
          removable: true,
        });
      }
      sections.push(`<h3>Shared effects</h3>${this.list(rows, from, selection, '')}`);
    }

    const sequenceIds = Object.keys(config.sequences ?? {});
    if (sequenceIds.length) {
      const from = rows.length;
      for (const id of sequenceIds) {
        const path = ['sequences', id];
        const uses = referenceCount(config, 'sequences', id);
        rows.push({
          selection: { path },
          depth: 0,
          label: id,
          meta: `${uses} use${uses === 1 ? '' : 's'}`,
          badge: severity(issues, [path], false) ?? undefined,
          removable: true,
        });
        config.sequences![id].effects?.forEach((_, k) =>
          rows.push(effectRow([...path, 'effects', k], 1)),
        );
      }
      sections.push(`<h3>Shared sequences</h3>${this.list(rows, from, selection, '')}`);
    }

    const from = rows.length;
    for (const [id, condition] of Object.entries(config.conditions ?? {})) {
      const path = ['conditions', id];
      rows.push({
        selection: { path },
        depth: 0,
        label: id,
        meta: condition.type,
        badge: severity(issues, [path], true) ?? undefined,
        removable: true,
      });
    }
    sections.push(`<h3>Conditions <button type="button" class="link" data-act="add-condition">+ New</button></h3>
      ${this.list(rows, from, selection, 'None. Conditions limit effects to media, container or selector matches.')}`);

    this.rows = rows;
    root.innerHTML = sections.join('');
    if (!this.bound) {
      this.bound = true;
      root.addEventListener('click', (event) => this.onClick(event, this.store.getState()));
    }
    if (focused)
      root
        .querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)
        ?.focus({ preventScroll: true });
  }

  private list(all: Row[], from: number, selection: Selection | null, empty: string): string {
    const rows = all.slice(from);
    if (!rows.length) return empty ? `<div class="empty">${esc(empty)}</div>` : '';
    return `<ul>${rows
      .map((row, i) => {
        const index = from + i;
        const current = samePath(selection?.path, row.selection.path);
        const key = pathKey(row.selection.path);
        return `<li aria-current="${current}">
          <button type="button" class="row" style="--depth:${row.depth}" data-row="${index}" data-key="${esc(key)}">
            ${row.depth === 0 && row.selection.path[0] === 'interactions' ? `<span class="badge">${esc(row.meta)}</span>` : ''}
            <span class="label">${esc(row.label)}</span>
            ${row.meta && !(row.depth === 0 && row.selection.path[0] === 'interactions') ? `<span class="meta">${esc(row.meta)}</span>` : ''}
            ${row.badge ? `<span class="dot ${row.badge}" role="img" aria-label="${row.badge === 'error' ? 'Has errors' : 'Has warnings'}"></span>` : ''}
          </button>
          ${row.removable ? `<button type="button" class="remove" data-remove="${index}" data-key="${esc(key)}:remove" aria-label="Remove ${esc(row.label)}">×</button>` : ''}
        </li>`;
      })
      .join('')}</ul>`;
  }

  private onClick(event: Event, state: PlaygroundState): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!button) return;
    if (button.dataset.row) {
      this.store.dispatch(select(this.rows[Number(button.dataset.row)].selection));
    } else if (button.dataset.remove) {
      this.store.dispatch(remove(this.rows[Number(button.dataset.remove)].selection.path));
    } else if (button.dataset.act === 'add-interaction') {
      const key = getComponent(state.activeComponentId)?.keys[0];
      const target = Object.fromEntries(Object.entries(address(key)).filter(([, v]) => v));
      this.store.dispatch(
        insert(['interactions'], { ...target, trigger: 'hover', effects: [] }, { select: true }),
      );
    } else if (button.dataset.act === 'add-condition') {
      const id = uniqueId(state.config.conditions, 'desktop');
      this.store.dispatch(
        setField(['conditions', id], { type: 'media', predicate: '(min-width: 768px)' }),
      );
      this.store.dispatch(select({ path: ['conditions', id] }));
    }
  }
}

customElements.define('pg-interaction-list', PgInteractionList);
