import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { createBinding, renderNodeIssues, sectionStyles, type SubEditor } from './binding';
import { mountForm, type FieldSpec } from './form';
import { headerSignature, renderNodeHeader } from './node-header';
import {
  groupSection,
  policyMeta,
  rememberGroups,
  renderConditions,
  renderTriggerSummary,
  setGroupMeta,
} from './groups';
import { effectItems, renderNodeList, sharedEffectOptions } from './node-list';
import { playsSpec } from './pg-time-effect-editor';
import { insert, select } from '../../store/actions';
import { editContext } from '../../model/editing';
import { defaultEffect, isRegistryPath, nodeKind } from '../../model/entities';
import { getAt, pathKey, type ConfigPath } from '../../model/paths';

export class PgSequenceEditor extends BaseComponent {
  private skeleton = '';
  private header = '';
  private effectsPath: ConfigPath | null = null;
  private via: ConfigPath | undefined;

  protected get componentStyles(): string {
    return sectionStyles;
  }

  protected render(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    const selection = state.selection;
    if (!selection || nodeKind(selection.path) !== 'sequence') {
      this.skeleton = '';
      root.innerHTML = '';
      return;
    }
    const ctx = editContext(state.config, selection);
    if (!ctx) {
      this.skeleton = '';
      root.innerHTML = '';
      return;
    }
    const binding = createBinding(state, ctx);
    const { node } = ctx;
    const skeleton = JSON.stringify([pathKey(selection.path), node.missingRef, ctx.scope]);
    if (skeleton !== this.skeleton) {
      this.skeleton = skeleton;
      this.header = '';
      root.innerHTML = `
        <div class="section"><div class="section-title">Sequence</div><div class="header"></div></div>
        <div class="section issues" hidden></div>
        ${
          node.missingRef
            ? ''
            : `${groupSection('trigger', '<div class="trigger-summary"></div><div class="form plays"></div>')}
        ${groupSection(
          'motion',
          `<div class="subhead">Stagger</div>
          <div class="form timing"></div>
          <div class="subhead">Effects</div>
          <div class="effects-note"></div>
          <div class="effects"></div>
          <div class="add-row">
            <button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="add-effect">+ Time effect</button>
            <select class="pg-select shared-effect" aria-label="Add a shared effect"><option value="">Use shared effect…</option></select>
          </div>`,
        )}
        ${groupSection('conditions', '<div class="conditions"></div>')}
        ${groupSection('accessibility', '<pg-policy-editor></pg-policy-editor>')}`
        }`;
      rememberGroups(root);
      root.querySelector('[data-act="add-effect"]')?.addEventListener('click', () => {
        this.addEffect(defaultEffect('time'));
      });
      root.querySelector('.shared-effect')?.addEventListener('change', (event) => {
        const picker = event.target as HTMLSelectElement;
        if (picker.value) this.addEffect({ effectId: picker.value });
        picker.value = '';
      });
    }

    const headerSig = headerSignature(binding);
    if (headerSig !== this.header) {
      this.header = headerSig;
      renderNodeHeader(root.querySelector('.header')!, binding, 'sequence');
    }
    renderNodeIssues(root.querySelector('.issues')!, state.issues, ctx.issueBases, (p) =>
      ctx.issueBases.some(
        (base) => p[base.length] === 'effects' && typeof p[base.length + 1] === 'number',
      ),
    );
    if (node.missingRef) return;

    const owner = ctx.trigger?.value;
    const isUsage = node.isRef && ctx.scope === 'local';
    setGroupMeta(
      root,
      'trigger',
      renderTriggerSummary(root.querySelector('.trigger-summary')!, state, ctx),
    );
    mountForm(
      root.querySelector('.plays')!,
      [
        isUsage
          ? { type: 'note', html: 'How it plays is set on the shared definition.' }
          : playsSpec(owner, 'How the whole sequence responds when the trigger fires again.'),
      ],
      binding.form(),
    );
    const specs: FieldSpec[] = [
      { type: 'number', key: 'delay', label: 'Delay', unit: 'ms', step: 50, placeholder: '0' },
      {
        type: 'number',
        key: 'offset',
        label: 'Offset between effects',
        unit: 'ms',
        step: 10,
        placeholder: '0',
      },
      {
        type: 'easing',
        key: 'offsetEasing',
        label: 'Offset easing',
        placeholder: 'linear',
        wide: true,
        help: 'Spreads the offsets unevenly, e.g. quadIn bunches later effects.',
      },
    ];
    mountForm(root.querySelector('.timing')!, specs, binding.form());

    const sharedPath = node.sharedPath;
    this.effectsPath = sharedPath ? [...sharedPath, 'effects'] : [...node.path, 'effects'];
    this.via = sharedPath && !isRegistryPath(node.path) ? node.path : undefined;
    root.querySelector('.effects-note')!.innerHTML = sharedPath
      ? `<div class="help" style="margin-bottom: var(--pg-space-2)">These effects belong to shared sequence “${String(node.refId)}”; changes apply to all ${ctx.usages} usage${ctx.usages === 1 ? '' : 's'}.</div>`
      : '';
    renderNodeList(
      root.querySelector('.effects')!,
      effectItems(state, this.effectsPath, this.via),
      selection,
      'No effects yet.',
    );
    const shared = root.querySelector<HTMLSelectElement>('.shared-effect')!;
    shared.hidden = !Object.keys(state.config.effects ?? {}).length;
    shared.innerHTML = `<option value="">Use shared effect…</option>${sharedEffectOptions(state)}`;

    const effectCount =
      (getAt(state.config, this.effectsPath) as unknown[] | undefined)?.length ?? 0;
    setGroupMeta(root, 'motion', `${effectCount} effect${effectCount === 1 ? '' : 's'}`);
    setGroupMeta(root, 'conditions', renderConditions(root.querySelector('.conditions')!, binding));
    setGroupMeta(root, 'accessibility', policyMeta(state, ctx));
    root.querySelectorAll<SubEditor>('pg-policy-editor').forEach((editor) => {
      editor.binding = binding;
    });
  }

  private addEffect(effect: unknown): void {
    if (!this.effectsPath) return;
    const index =
      (getAt(this.store.getState().config, this.effectsPath) as unknown[] | undefined)?.length ?? 0;
    this.store.dispatch(insert(this.effectsPath, effect, { index }));
    this.store.dispatch(select({ path: [...this.effectsPath, index], via: this.via }));
  }
}

customElements.define('pg-sequence-editor', PgSequenceEditor);
