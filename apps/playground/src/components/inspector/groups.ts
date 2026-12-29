import type { PlaygroundState } from '../../types';
import { store } from '../../store/PlaygroundStore';
import { addCondition, select } from '../../store/actions';
import { fieldPath, type EditContext } from '../../model/editing';
import {
  ownerInteraction,
  policyChain,
  referenceCount,
  summarizePolicy,
  triggerDef,
  uniqueId,
  type Obj,
} from '../../model/entities';
import { esc } from '../../utils/dom';
import { mountForm, type FieldSpec } from './form';
import type { EditorBinding } from './binding';

/** The inspector's groups, in order. Every node editor uses the ones that apply to it. */
export type InspectorGroup = 'trigger' | 'target' | 'motion' | 'conditions' | 'accessibility';

const GROUP_TITLES: Record<InspectorGroup, string> = {
  trigger: 'Trigger',
  target: 'Target',
  motion: 'Motion',
  conditions: 'Conditions',
  accessibility: 'Accessibility',
};

/** Which groups are expanded, kept while editors rebuild and shared by every node. */
const openGroups: Record<InspectorGroup, boolean> = {
  trigger: true,
  target: true,
  motion: true,
  conditions: false,
  accessibility: false,
};

export const groupStyles = /* css */ `
  details.group > summary .group-title { flex: none; }
  details.group > summary .group-meta {
    margin-inline-start: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: var(--pg-font-weight-normal, 400);
    text-transform: none;
    letter-spacing: 0;
  }
  .subhead {
    font-size: var(--pg-font-size-xs);
    font-weight: var(--pg-font-weight-medium);
    color: var(--pg-color-text-secondary);
    margin: var(--pg-space-3) 0 var(--pg-space-2);
  }
  .subhead:first-child { margin-top: 0; }
  .trigger-summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--pg-space-2);
    font-size: var(--pg-font-size-sm);
    margin-bottom: var(--pg-space-2);
  }
  .trigger-summary code { font-family: var(--pg-font-mono); font-size: var(--pg-font-size-xs); }
  .group-help { font-size: var(--pg-font-size-xs); color: var(--pg-color-text-muted); line-height: 1.45; margin: 0 0 var(--pg-space-2); }
`;

/** A collapsible group. Its summary has room for a one-line state, set with `setGroupMeta`. */
export function groupSection(group: InspectorGroup, body: string): string {
  return `<details class="section group" data-section="${group}"${openGroups[group] ? ' open' : ''}>
    <summary class="section-title"><span class="group-title">${GROUP_TITLES[group]}</span><span class="group-meta"></span></summary>
    ${body}
  </details>`;
}

const remembering = new WeakSet<ShadowRoot>();

/** Remembers which groups are open in this shadow root. Safe to call on every rebuild. */
export function rememberGroups(root: ShadowRoot): void {
  if (remembering.has(root)) return;
  remembering.add(root);
  // `toggle` does not bubble; capture it.
  root.addEventListener(
    'toggle',
    (event) => {
      const details = event.target as HTMLDetailsElement;
      const group = details.dataset.section as InspectorGroup | undefined;
      if (group && group in openGroups) openGroups[group] = details.open;
    },
    true,
  );
}

export function setGroupMeta(root: ParentNode, group: InspectorGroup, text: string): void {
  const meta = root.querySelector<HTMLElement>(`[data-section="${group}"] .group-meta`);
  if (meta && meta.textContent !== text) meta.textContent = text;
}

/** Opens a group, e.g. to reveal a field inside it. */
export function openGroup(root: ParentNode, group: InspectorGroup): HTMLDetailsElement | null {
  const details = root.querySelector<HTMLDetailsElement>(`[data-section="${group}"]`);
  if (details) details.open = true;
  return details;
}

/**
 * What fires the selected effect or sequence: its interaction's trigger and element, with a
 * button that selects the interaction. Shared definitions run on each usage's trigger.
 */
export function renderTriggerSummary(host: HTMLElement, state: PlaygroundState, ctx: EditContext) {
  const owner = ownerInteraction(ctx.selection);
  const interaction = owner != null ? (state.config.interactions[owner] as Obj) : undefined;
  if (interaction) {
    const label = triggerDef(interaction.trigger)?.label ?? String(interaction.trigger ?? '?');
    const element = [interaction.key, interaction.selector].filter(Boolean).join(' ');
    host.innerHTML = `<span>${esc(label)}${element ? ` on <code>${esc(String(element))}</code>` : ''}</span>
      <button type="button" class="link" data-owner="${owner}">Edit trigger</button>`;
  } else {
    const [registry, id] = ctx.node.path as [string, string];
    const uses =
      registry === 'effects' || registry === 'sequences'
        ? referenceCount(state.config, registry, id)
        : 0;
    host.innerHTML = `<span class="muted">${
      uses
        ? `Runs on the trigger of each of its ${uses} usage${uses === 1 ? '' : 's'}.`
        : 'Not used yet. It runs on the trigger of each interaction that uses it.'
    }</span>`;
  }
  host.onclick = (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-owner]');
    if (button) store.dispatch(select({ path: ['interactions', Number(button.dataset.owner)] }));
  };
  const trigger = interaction ? triggerDef(interaction.trigger) : undefined;
  return trigger?.label ?? (interaction ? String(interaction.trigger ?? '') : 'Per usage');
}

function conditionSpecs(state: PlaygroundState): FieldSpec[] {
  const conditions = state.config.conditions ?? {};
  const ids = Object.keys(conditions);
  if (!ids.length)
    return [
      {
        type: 'note',
        html: 'No conditions yet. A condition limits motion to a media query, a container query or a selector match.',
      },
    ];
  return [
    {
      type: 'checklist',
      key: 'conditions',
      label: 'Only when all of these match',
      options: ids.map((id) => {
        const condition = conditions[id];
        return {
          value: id,
          label: `${id}: ${condition?.type ?? '?'} ${condition?.predicate ?? ''}`.trim(),
        };
      }),
      wide: true,
      help: 'Edit a condition’s type and predicate under Conditions in the outline. Media conditions test the browser window, not the Stage width.',
    },
  ];
}

/** The node's condition list, and a button that creates a condition and applies it here. */
export function renderConditions(host: HTMLElement, binding: EditorBinding): string {
  const { state, ctx } = binding;
  if (!host.querySelector('.form')) {
    host.innerHTML = `<div class="form"></div>
      <div class="add-row" style="margin-top: var(--pg-space-2)">
        <button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="new-condition">+ New condition</button>
      </div>`;
  }
  mountForm(host.querySelector('.form')!, conditionSpecs(state), binding.form());
  host.onclick = (event) => {
    if (!(event.target as HTMLElement).closest('[data-act="new-condition"]')) return;
    const current = store.getState();
    const id = uniqueId(current.config.conditions, 'desktop');
    store.dispatch(
      addCondition(
        id,
        { type: 'media', predicate: '(min-width: 768px)' },
        fieldPath(ctx, 'conditions'),
        ((ctx.values.conditions as string[] | undefined) ?? []).slice(),
      ),
    );
  };
  const applied = (ctx.values.conditions as string[] | undefined) ?? [];
  return applied.length ? applied.join(', ') : 'Always';
}

/** One line for the Accessibility summary: what happens under reduced motion here. */
export function policyMeta(state: PlaygroundState, ctx: EditContext): string {
  const levels = policyChain(state.config, ctx.selection, state.runtime.reducedMotionPolicy);
  const kind = ctx.node.kind === 'effect' ? ctx.kind : null;
  return `Reduced motion: ${summarizePolicy(state.config, levels, kind).effective}`;
}
