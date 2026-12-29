import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import type { TriggerType } from '@wix/interact';
import { createBinding, renderNodeIssues, sectionStyles, type SubEditor } from './binding';
import { mountForm } from './form';
import { targetSpecs, targetValues, writeElement } from './pg-effect-editor';
import {
  groupSection,
  openGroup,
  policyMeta,
  rememberGroups,
  renderConditions,
  setGroupMeta,
} from './groups';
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

/** How a trigger reaches keyboard and touch users, for the Accessibility group. */
const ACCESS_NOTES: Partial<Record<TriggerType, string>> = {
  hover:
    'Interact also runs hover on keyboard focus, unless the page sets allowA11yTriggers: false. Interest always does.',
  click:
    'Interact also runs click on Enter and Space, unless the page sets allowA11yTriggers: false. Activate always does.',
  pointerMove: 'Pointer movement has no keyboard or touch equivalent. Keep this motion decorative.',
};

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
        ${groupSection(
          'trigger',
          `<div class="form trigger"></div>
          <div class="subhead">Trigger element</div>
          <div class="form source"></div><div class="match-note" role="status" hidden></div>
          <pg-trigger-editor style="margin-top: var(--pg-space-3)"></pg-trigger-editor>`,
        )}
        ${groupSection(
          'target',
          `<p class="group-help">Effects animate the trigger element unless they set their own target.</p>
          <div class="subhead">Text splitting and plugins</div>
          <pg-plugin-editor></pg-plugin-editor>`,
        )}
        ${groupSection(
          'motion',
          `<div class="subhead">Effects</div>
          <div class="effects"></div><div class="add-row effect-add"></div>
          <div class="sequences-block">
            <div class="subhead">Sequences</div>
            <div class="sequences-note"></div>
            <div class="sequences"></div>
            <div class="add-row sequence-add"></div>
          </div>`,
        )}
        ${groupSection('conditions', '<div class="conditions"></div>')}
        ${groupSection(
          'accessibility',
          `<div class="access-note"></div>
          <pg-policy-editor></pg-policy-editor>`,
        )}`;
      rememberGroups(root);
      if (!this.bound) {
        this.bound = true;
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

    const effectCount = Array.isArray(values.effects) ? values.effects.length : 0;
    const sequenceCount = Array.isArray(values.sequences) ? values.sequences.length : 0;
    setGroupMeta(root, 'trigger', trigger?.label ?? String(values.trigger ?? 'Not set'));
    setGroupMeta(
      root,
      'motion',
      [
        `${effectCount} effect${effectCount === 1 ? '' : 's'}`,
        sequenceCount ? `${sequenceCount} sequence${sequenceCount === 1 ? '' : 's'}` : '',
      ]
        .filter(Boolean)
        .join(', '),
    );
    const splitText = values.$splitText as { type?: unknown } | undefined;
    setGroupMeta(
      root,
      'target',
      splitText ? `Split into ${[splitText.type].flat().filter(Boolean).join(', ') || '…'}` : '',
    );

    const sequencesSection = root.querySelector<HTMLElement>('.sequences-block')!;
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

    setGroupMeta(root, 'conditions', renderConditions(root.querySelector('.conditions')!, binding));
    setGroupMeta(root, 'accessibility', policyMeta(state, ctx));
    const note = trigger ? ACCESS_NOTES[trigger.value] : undefined;
    root.querySelector('.access-note')!.innerHTML = note
      ? `<div class="callout info">${esc(note)}</div>`
      : '';
    root
      .querySelectorAll<SubEditor>('pg-trigger-editor, pg-policy-editor, pg-plugin-editor')
      .forEach((editor) => {
        editor.binding = binding;
      });
  }

  private get path() {
    return ['interactions', this.index!] as const;
  }

  /** Opens Target and moves focus to SplitText's “Split into” choice, if the interaction splits text. */
  revealSplitText(): boolean {
    const target = openGroup(this.shadowRoot!, 'target');
    const editor = target?.querySelector<PgPluginEditor>('pg-plugin-editor');
    return !!editor && editor.focusSplitType();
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
