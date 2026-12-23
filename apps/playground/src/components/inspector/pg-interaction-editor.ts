import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import type { TriggerType } from '@wix/interact';
import { createBinding, renderNodeIssues, sectionStyles, type SubEditor } from './binding';
import { mountForm } from './form';
import { conditionSpecs, targetSpecs, targetValues, writeElement } from './pg-effect-editor';
import { addressOf, renderMatchNote } from './match-note';
import { effectItems, renderNodeList, sequenceItems, sharedEffectOptions } from './node-list';
import { store } from '../../store/PlaygroundStore';
import { changeTrigger, duplicate, insert, remove, setField } from '../../store/actions';
import { editContext } from '../../model/editing';
import {
  defaultEffect,
  EFFECT_KIND_LABELS,
  nodeKind,
  TRIGGERS,
  triggerDef,
  type EffectKind,
} from '../../model/entities';
import { esc } from '../../utils/dom';
import type { PgPluginEditor } from './pg-plugin-editor';

/** Which settings sections are expanded, kept while the editor rebuilds and across interactions. */
const openSections: Record<string, boolean> = { conditions: false, policy: false };

function section(id: string, title: string, body: string, className = ''): string {
  const open = openSections[id] ?? true;
  return `<details class="section ${className}" data-section="${id}"${open ? ' open' : ''}>
    <summary class="section-title">${title}</summary>
    ${body}
  </details>`;
}

export class PgInteractionEditor extends BaseComponent {
  private index: number | null = null;
  private bound = false;

  protected get componentStyles(): string {
    return sectionStyles;
  }

  protected render(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    const selection = state.selection;
    if (!selection || nodeKind(selection.path) !== 'interaction') {
      this.index = null;
      root.innerHTML = '';
      return;
    }
    const ctx = editContext(state.config, selection);
    if (!ctx) {
      root.innerHTML = '';
      return;
    }
    const index = selection.path[1] as number;
    if (this.index !== index || !root.querySelector('.trigger')) {
      this.index = index;
      root.innerHTML = `
        <div class="section">
          <div class="section-title">Interaction ${index + 1}
            <span class="row">
              <button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="duplicate">Duplicate</button>
              <button type="button" class="pg-button pg-button--secondary pg-button--small danger-text" data-act="remove">Remove</button>
            </span>
          </div>
          <div class="issues" hidden></div>
        </div>
        ${section('source', 'Trigger element', '<div class="form source"></div><div class="match-note" role="status" hidden></div>')}
        ${section(
          'trigger',
          'Trigger',
          `<div class="form trigger"></div>
          <pg-trigger-editor style="margin-top: var(--pg-space-3)"></pg-trigger-editor>`,
        )}
        ${section(
          'effects',
          'Effects',
          '<div class="effects"></div><div class="add-row effect-add"></div>',
        )}
        ${section(
          'sequences',
          'Sequences',
          `<div class="sequences-note"></div>
          <div class="sequences"></div>
          <div class="add-row sequence-add"></div>`,
          'sequences-section',
        )}
        ${section('conditions', 'Conditions', '<div class="form conditions"></div>')}
        ${section('policy', 'Reduced motion', '<pg-policy-editor></pg-policy-editor>')}
        ${section('plugins', 'Plugins', '<pg-plugin-editor></pg-plugin-editor>')}`;
      if (!this.bound) {
        this.bound = true;
        // `toggle` does not bubble; capture it to remember which sections are open.
        root.addEventListener(
          'toggle',
          (event) => {
            const details = event.target as HTMLDetailsElement;
            if (details.dataset.section) openSections[details.dataset.section] = details.open;
          },
          true,
        );
        root.addEventListener('click', (event) => this.onClick(event));
        root.addEventListener('change', (event) => this.onAddChange(event));
      }
    }

    const path = selection.path;
    const binding = createBinding(state, ctx);
    const values = ctx.values;
    const trigger = triggerDef(values.trigger);

    renderNodeIssues(
      root.querySelector('.issues')!,
      state.issues,
      [path],
      (p) => ['effects', 'sequences'].includes(String(p[2])) && typeof p[3] === 'number',
    );

    mountForm(root.querySelector('.source')!, targetSpecs(state, null), {
      values: targetValues(state, values),
      issues: state.issues,
      issueBases: [path],
      onChange: (key, value) => {
        if (key[0] === '__element') writeElement(state, path, value);
        else store.dispatch(setField([...path, ...key], value));
      },
    });
    renderMatchNote(
      root.querySelector('.source + .match-note')!,
      state.activeComponentId,
      addressOf(values),
    );

    mountForm(
      root.querySelector('.trigger')!,
      [
        {
          type: 'select',
          key: 'trigger',
          label: 'When',
          options: TRIGGERS.map((t) => ({ value: t.value, label: t.label })),
          wide: true,
          help: trigger
            ? `Runs ${trigger.kinds.map((k) => EFFECT_KIND_LABELS[k].toLowerCase()).join(' and ')} effects. Changing the trigger converts effects that can't run on it.`
            : undefined,
        },
      ],
      {
        ...binding.form(),
        onChange: (_key, value) => {
          if (value) store.dispatch(changeTrigger(index, value as TriggerType));
        },
      },
    );

    const effectList = root.querySelector<HTMLElement>('.effects')!;
    renderNodeList(
      effectList,
      effectItems(state, [...path, 'effects']),
      selection,
      'No effects yet.',
    );
    const kinds = trigger?.kinds ?? ['time'];
    root.querySelector('.effect-add')!.innerHTML = `
      ${kinds.map((k) => `<button type="button" class="pg-button pg-button--secondary pg-button--small" data-add-effect="${k}">+ ${EFFECT_KIND_LABELS[k]} effect</button>`).join('')}
      ${
        Object.keys(state.config.effects ?? {}).length
          ? `<select class="pg-select" data-add="shared-effect" aria-label="Add a shared effect"><option value="">Use shared effect…</option>${sharedEffectOptions(state)}</select>`
          : ''
      }`;

    const sequencesSection = root.querySelector<HTMLElement>('.sequences-section')!;
    const hasSequences = Array.isArray(values.sequences) && values.sequences.length > 0;
    sequencesSection.hidden = !trigger?.sequences && !hasSequences;
    root.querySelector('.sequences-note')!.innerHTML =
      !trigger?.sequences && hasSequences
        ? `<div class="callout error">${esc(trigger?.label ?? 'This trigger')} can't run sequences. Remove them or change the trigger.</div>`
        : '<div class="help" style="margin-bottom: var(--pg-space-2)">Effects in a sequence play one after another, offset in time.</div>';
    renderNodeList(
      root.querySelector('.sequences')!,
      sequenceItems(state, [...path, 'sequences']),
      selection,
      'No sequences.',
    );
    const sharedSequences = Object.keys(state.config.sequences ?? {});
    root.querySelector('.sequence-add')!.innerHTML = trigger?.sequences
      ? `<button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="add-sequence">+ Sequence</button>
         ${sharedSequences.length ? `<select class="pg-select" data-add="shared-sequence" aria-label="Add a shared sequence"><option value="">Use shared sequence…</option>${sharedSequences.map((id) => `<option>${esc(id)}</option>`).join('')}</select>` : ''}`
      : '';

    mountForm(root.querySelector('.conditions')!, conditionSpecs(state), binding.form());
    root
      .querySelectorAll<SubEditor>('pg-trigger-editor, pg-policy-editor, pg-plugin-editor')
      .forEach((editor) => {
        editor.binding = binding;
      });
  }

  private get path() {
    return ['interactions', this.index!] as const;
  }

  /** Opens Plugins and moves focus to SplitText's “Split into” choice, if the interaction splits text. */
  revealSplitText(): boolean {
    const plugins = this.shadowRoot!.querySelector<HTMLDetailsElement>('[data-section="plugins"]');
    const editor = plugins?.querySelector<PgPluginEditor>('pg-plugin-editor');
    if (!plugins || !editor) return false;
    plugins.open = true;
    return editor.focusSplitType();
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!button || this.index == null) return;
    const path = this.path;
    if (button.dataset.addEffect) {
      store.dispatch(
        insert([...path, 'effects'], defaultEffect(button.dataset.addEffect as EffectKind), {
          select: true,
        }),
      );
      return;
    }
    switch (button.dataset.act) {
      case 'duplicate':
        store.dispatch(duplicate(path));
        break;
      case 'remove':
        store.dispatch(remove(path));
        break;
      case 'add-sequence':
        store.dispatch(
          insert(
            [...path, 'sequences'],
            { offset: 100, effects: [defaultEffect('time')] },
            { select: true },
          ),
        );
        break;
    }
  }

  private onAddChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (!select.dataset.add || !select.value || this.index == null) return;
    const path = this.path;
    if (select.dataset.add === 'shared-effect')
      store.dispatch(insert([...path, 'effects'], { effectId: select.value }, { select: true }));
    else
      store.dispatch(
        insert([...path, 'sequences'], { sequenceId: select.value }, { select: true }),
      );
  }
}

customElements.define('pg-interaction-editor', PgInteractionEditor);
