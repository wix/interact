import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { createBinding, renderNodeIssues, sectionStyles, type EditorBinding } from './binding';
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
import { playsSpec } from './pg-time-effect-editor';
import { address, getComponent, matchesKey } from '@wix/interact-scenes';
import { store } from '../../store/PlaygroundStore';
import { patch, setField } from '../../store/actions';
import { editContext } from '../../model/editing';
import {
  EFFECT_KIND_LABELS,
  effectLabel,
  nodeKind,
  parentSequencePath,
  uniqueId,
  type EffectKind,
  type Obj,
} from '../../model/entities';
import { convertEffect } from '../../model/operations';
import { getAt, pathKey, type ConfigPath } from '../../model/paths';
import { compatibleCategories, presetCatalog } from '../../interact/preset-registry';
import type { SubEditor } from './binding';
import { addressOf, renderMatchNote } from './match-note';

type Source = 'namedEffect' | 'keyframeEffect' | 'customEffect';

const ALL_KINDS: EffectKind[] = ['time', 'scrub', 'state'];

function sourceOf(values: Obj): Source | null {
  if (values.namedEffect) return 'namedEffect';
  if (values.keyframeEffect) return 'keyframeEffect';
  if (values.customEffect) return 'customEffect';
  return null;
}

/** Specs for where an effect or interaction applies; `__element` picks one of the component's elements. */
export function targetSpecs(state: PlaygroundState, sameAs: string | null): FieldSpec[] {
  const keys = getComponent(state.activeComponentId)?.keys ?? [];
  const keyNames = [...new Set(keys.map((k) => address(k).key))];
  return [
    {
      type: 'select',
      key: '__element',
      label: 'Element',
      unset: sameAs ?? 'Choose an element',
      options: [
        ...keys.map((k) => ({ value: k.key, label: k.label })),
        { value: '__custom', label: 'Custom (fields below)' },
      ],
      wide: true,
    },
    {
      type: 'text',
      key: 'key',
      label: 'Key',
      suggestions: keyNames,
      mono: true,
      placeholder: sameAs ? 'same' : '',
    },
    { type: 'text', key: 'selector', label: 'Selector', mono: true, placeholder: 'first child' },
    {
      type: 'text',
      key: 'listContainer',
      label: 'List container',
      mono: true,
      placeholder: '.list',
    },
    {
      type: 'text',
      key: 'listItemSelector',
      label: 'List item selector',
      mono: true,
      placeholder: 'direct children',
      help: 'With a list container, the trigger and its effects apply per item.',
    },
  ];
}

export function targetValues(state: PlaygroundState, values: Obj): Obj {
  const keys = getComponent(state.activeComponentId)?.keys ?? [];
  const match = keys.find((k) => matchesKey(k, values as never));
  const hasTarget = ['key', 'selector', 'listContainer', 'listItemSelector'].some(
    (k) => values[k] != null,
  );
  return { ...values, __element: match?.key ?? (hasTarget ? '__custom' : '') };
}

/** Writes an `__element` choice as a full address, clearing what it doesn't use. */
export function writeElement(state: PlaygroundState, path: ConfigPath, choice: unknown): void {
  if (choice === '__custom') return;
  const key = (getComponent(state.activeComponentId)?.keys ?? []).find((k) => k.key === choice);
  const a = address(key);
  store.dispatch(
    patch(path, {
      key: key ? a.key : undefined,
      selector: a.selector,
      listContainer: a.listContainer,
      listItemSelector: a.listItemSelector,
    }),
  );
}

export class PgEffectEditor extends BaseComponent {
  private skeleton = '';
  private header = '';

  protected get componentStyles(): string {
    return sectionStyles;
  }

  protected render(state: PlaygroundState): void {
    const selection = state.selection;
    const root = this.shadowRoot!;
    if (!selection || nodeKind(selection.path) !== 'effect') {
      this.skeleton = '';
      root.innerHTML = '';
      return;
    }
    const ctx = editContext(state.config, selection);
    if (!ctx) {
      root.innerHTML = '';
      this.skeleton = '';
      return;
    }
    const binding = createBinding(state, ctx);
    const values = ctx.values;
    const kind = ctx.kind;
    const source = sourceOf(values);
    const missing = ctx.node.missingRef;
    const skeleton = JSON.stringify([pathKey(selection.path), kind, source, missing, ctx.scope]);

    if (skeleton !== this.skeleton) {
      this.skeleton = skeleton;
      this.header = '';
      root.innerHTML = `
        <div class="section"><div class="section-title">Effect</div><div class="header"></div></div>
        <div class="section issues" hidden></div>
        ${
          missing
            ? ''
            : `
        ${groupSection('trigger', '<div class="trigger-summary"></div><div class="form plays"></div>')}
        ${groupSection(
          'target',
          `<div class="form target"></div><div class="match-note" role="status" hidden></div>
          <div class="subhead">Text splitting and plugins</div>
          <pg-plugin-editor></pg-plugin-editor>`,
        )}
        ${groupSection(
          'motion',
          `<div class="segmented kinds" role="group" aria-label="Effect kind"></div>
          <div class="help kind-help"></div>
          ${
            kind === 'state'
              ? '<pg-transition-effect-editor></pg-transition-effect-editor>'
              : kind
                ? `<div class="segmented sources" role="group" aria-label="Animation source" style="margin-top: var(--pg-space-3)"></div>
                   <div class="source" style="margin-top: var(--pg-space-3)">
                     ${source === 'keyframeEffect' ? '<pg-keyframe-editor></pg-keyframe-editor>' : ''}
                     ${source === 'namedEffect' ? '<pg-named-effect-picker></pg-named-effect-picker>' : ''}
                     ${source === 'customEffect' ? '<div class="callout warning">This effect runs a customEffect function from app code. It is kept, but the playground can’t edit or run it.</div>' : ''}
                   </div>`
                : ''
          }
          ${
            kind === 'time'
              ? '<div class="subhead">Timing</div><pg-time-effect-editor></pg-time-effect-editor>'
              : kind === 'scrub'
                ? '<div class="subhead">Progress and playback</div><pg-scrub-effect-editor></pg-scrub-effect-editor>'
                : ''
          }`,
        )}
        ${groupSection('conditions', '<div class="conditions"></div>')}
        ${groupSection('accessibility', '<pg-policy-editor></pg-policy-editor>')}`
        }`;
      rememberGroups(root);
      root.querySelector('.kinds')?.addEventListener('click', (event) => this.onKind(event));
      root.querySelector('.sources')?.addEventListener('click', (event) => this.onSource(event));
    }

    const headerSig = headerSignature(binding);
    if (headerSig !== this.header) {
      this.header = headerSig;
      renderNodeHeader(root.querySelector('.header')!, binding, 'effect');
    }
    renderNodeIssues(root.querySelector('.issues')!, state.issues, ctx.issueBases);
    if (missing) return;

    this.renderTrigger(binding);
    this.renderTarget(binding);
    this.renderKinds(binding);
    setGroupMeta(root, 'motion', effectLabel(values, kind ? EFFECT_KIND_LABELS[kind] : 'Not set'));
    root
      .querySelectorAll<SubEditor>(
        'pg-transition-effect-editor, pg-keyframe-editor, pg-named-effect-picker, pg-time-effect-editor, pg-scrub-effect-editor, pg-policy-editor, pg-plugin-editor',
      )
      .forEach((editor) => {
        editor.binding = binding;
      });
    setGroupMeta(root, 'conditions', renderConditions(root.querySelector('.conditions')!, binding));
    setGroupMeta(root, 'accessibility', policyMeta(state, ctx));
  }

  private binding(): EditorBinding | null {
    const state = this.store.getState();
    const ctx = state.selection && editContext(state.config, state.selection);
    return ctx ? createBinding(state, ctx) : null;
  }

  /** What fires the effect, and for time effects outside sequences how each firing plays it. */
  private renderTrigger(binding: EditorBinding): void {
    const { state, ctx } = binding;
    const root = this.shadowRoot!;
    const label = renderTriggerSummary(root.querySelector('.trigger-summary')!, state, ctx);
    setGroupMeta(root, 'trigger', label);
    const inSequence = !!parentSequencePath(ctx.node.path);
    const specs: FieldSpec[] =
      ctx.kind !== 'time'
        ? []
        : inSequence
          ? [
              {
                type: 'note',
                html: 'Plays with its sequence; set how under the sequence’s Trigger.',
              },
            ]
          : [playsSpec(ctx.trigger?.value)];
    mountForm(root.querySelector('.plays')!, specs, binding.form());
  }

  private renderTarget(binding: EditorBinding): void {
    const { state, ctx } = binding;
    const inherits =
      ctx.node.path[0] === 'interactions' ? 'Same as the trigger element' : 'Set where it is used';
    mountForm(this.shadowRoot!.querySelector('.target')!, targetSpecs(state, inherits), {
      values: targetValues(state, ctx.node.local),
      issues: state.issues,
      issueBases: [ctx.node.path],
      onChange: (key, value) => {
        if (key[0] === '__element') writeElement(state, ctx.node.path, value);
        else store.dispatch(setField([...ctx.node.path, ...key], value));
      },
    });
    // A shared definition's target is set where it is used, so only usages can be resolved.
    const owner = ctx.node.path[0] === 'interactions' ? Number(ctx.node.path[1]) : null;
    const ownerKey = owner != null ? state.config.interactions[owner]?.key : undefined;
    renderMatchNote(
      this.shadowRoot!.querySelector('.match-note')!,
      state.activeComponentId,
      owner != null ? addressOf(ctx.node.local, ownerKey) : null,
    );
  }

  private renderKinds(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    const { ctx } = binding;
    const allowed = ctx.trigger?.kinds ?? ALL_KINDS;
    const kinds = ALL_KINDS.filter((k) => allowed.includes(k) || k === ctx.kind);
    const kindsEl = root.querySelector<HTMLElement>('.kinds')!;
    kindsEl.innerHTML = kinds
      .map(
        (k) => `<button type="button" data-kind="${k}" aria-pressed="${k === ctx.kind}"
          ${binding.structureLocked && k !== ctx.kind ? 'disabled' : ''}>${EFFECT_KIND_LABELS[k]}</button>`,
      )
      .join('');
    const help = root.querySelector<HTMLElement>('.kind-help')!;
    help.textContent = binding.structureLocked
      ? 'To change the kind or source, edit the shared definition or detach.'
      : ctx.kind === 'time'
        ? 'Plays over a duration when the trigger fires.'
        : ctx.kind === 'scrub'
          ? 'Follows scroll or pointer progress.'
          : ctx.kind === 'state'
            ? 'Transitions CSS properties while the state is on.'
            : 'Choose a kind.';

    const sources = root.querySelector<HTMLElement>('.sources');
    if (sources) {
      const current = sourceOf(ctx.values);
      const list: [Source, string][] = [
        ['namedEffect', 'Preset'],
        ['keyframeEffect', 'Keyframes'],
      ];
      if (current === 'customEffect') list.push(['customEffect', 'Custom code']);
      sources.innerHTML = list
        .map(
          ([
            value,
            label,
          ]) => `<button type="button" data-source="${value}" aria-pressed="${value === current}"
            ${(binding.structureLocked && value !== current) || value === 'customEffect' ? 'disabled' : ''}>${label}</button>`,
        )
        .join('');
    }
  }

  private onKind(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-kind]');
    const binding = this.binding();
    if (!button || !binding) return;
    const kind = button.dataset.kind as EffectKind;
    if (kind === binding.ctx.kind || binding.structureLocked) return;
    const current = getAt(binding.state.config, binding.ctx.writePath) as Obj;
    store.dispatch(setField(binding.ctx.writePath, convertEffect(current, kind)));
  }

  private onSource(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-source]');
    const binding = this.binding();
    if (!button || !binding || binding.structureLocked) return;
    const { ctx, state } = binding;
    const source = button.dataset.source as Source;
    if (source === sourceOf(ctx.values)) return;
    if (source === 'keyframeEffect') {
      const names = new Set<string>();
      JSON.stringify(state.config, (key, value) => {
        if (key === 'keyframeEffect' && value?.name) names.add(value.name);
        return value;
      });
      const name = uniqueId(Object.fromEntries([...names].map((n) => [n, 1])), 'keyframes');
      binding.writeMany({
        namedEffect: undefined,
        keyframeEffect: {
          name,
          keyframes: [{ opacity: '0' }, { opacity: '1' }],
        },
      });
    } else {
      const allowed = compatibleCategories(ctx.kind, ctx.trigger?.value);
      const preset = presetCatalog.find((p) => allowed.includes(p.category) && !p.requiresCode);
      binding.writeMany({
        keyframeEffect: undefined,
        namedEffect: { type: preset?.name ?? 'FadeIn' },
      });
    }
  }
}

customElements.define('pg-effect-editor', PgEffectEditor);
