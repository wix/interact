import { SubEditor, type EditorBinding } from './binding';
import { mountForm, type FieldOption } from './form';
import { esc } from '../../utils/dom';
import {
  EFFECT_KIND_LABELS,
  effectKind,
  policyChain,
  summarizePolicy,
  type EffectKind,
  type Obj,
  type PolicySummary,
} from '../../model/entities';
import { samePath } from '../../model/paths';

const BUILT_IN: FieldOption[] = [
  { value: 'collapse', label: 'Collapse: end state at once' },
  { value: 'ignore', label: 'Ignore: play as usual' },
  { value: 'cancel', label: 'Cancel: do not run' },
];

function hasEndState(effect: Obj, kind: EffectKind | null): boolean {
  if (kind === 'scrub') return false;
  const iterations = effect.iterations;
  return !(iterations === 0 || iterations === Infinity);
}

function collapseOutcome(effect: Obj, kind: EffectKind | null): string {
  if (!kind)
    return 'Time effects jump to their end state, state changes apply instantly, and scrub or looping effects do not run.';
  if (kind === 'state') return 'The state change applies instantly.';
  return hasEndState(effect, kind)
    ? 'Jumps to its end state.'
    : `Has no end state (${kind === 'scrub' ? 'scrub effect' : 'loops forever'}), so it does not run.`;
}

function outcome(summary: PolicySummary, effect: Obj, kind: EffectKind | null): string {
  switch (summary.effective) {
    case 'ignore':
      return 'Plays as usual.';
    case 'cancel':
      return 'Does not run.';
    case 'collapse':
      return collapseOutcome(effect, kind);
  }
  const replacement = summary.replacement!;
  if (!replacement.exists)
    return `There is no shared effect “${replacement.id}”, so it falls back to collapse. ${collapseOutcome(effect, kind)}`;
  if (!replacement.compatible)
    return `“${replacement.id}” is a different kind of effect, so it falls back to collapse. ${collapseOutcome(effect, kind)}`;
  return kind
    ? `Replaced by shared effect “${replacement.id}”, keeping this effect's target and trigger.`
    : `Effects are replaced by shared effect “${replacement.id}” where it is the same kind; others collapse.`;
}

/** The reduced-motion policy of the selected node, with what it inherits and what it results in. */
export class PgPolicyEditor extends SubEditor {
  protected get styles(): string {
    return /* css */ `
      .chain { list-style: none; margin: var(--pg-space-2) 0 0; padding: 0; font-size: var(--pg-font-size-xs); display: grid; gap: 2px; }
      .chain li { display: flex; justify-content: space-between; gap: var(--pg-space-2); color: var(--pg-color-text-muted); }
      .chain li.active { color: var(--pg-color-text-primary); font-weight: var(--pg-font-weight-medium); }
      .chain code { font-family: var(--pg-font-mono); }
    `;
  }

  protected update(binding: EditorBinding): void {
    const { state, ctx } = binding;
    const root = this.shadowRoot!;
    if (!root.querySelector('.form')) {
      root.innerHTML = `
        <div class="form single"></div>
        <div class="callout outcome" role="status"></div>
        <ol class="chain" aria-label="Where the policy comes from"></ol>`;
    }
    const config = state.config;
    const kind = ctx.node.kind === 'effect' ? ctx.kind : null;
    const selfId =
      ctx.node.kind === 'effect'
        ? (ctx.node.refId ?? (ctx.node.path[0] === 'effects' ? ctx.node.path[1] : undefined))
        : undefined;
    const effectIds = Object.keys(config.effects ?? {}).filter(
      (id) => id !== selfId || ctx.values.reducedMotionPolicy === id,
    );
    const replacements: FieldOption[] = effectIds.map((id) => {
      const replacementKind = effectKind(config.effects[id] as Obj);
      const compatible = !kind || !replacementKind || replacementKind === kind;
      return {
        value: id,
        label: `Replace with “${id}”${replacementKind ? ` (${EFFECT_KIND_LABELS[replacementKind].toLowerCase()})` : ''}${compatible ? '' : ', different kind'}`,
      };
    });

    const levels = policyChain(config, ctx.selection, state.runtime.reducedMotionPolicy);
    const own = levels.findIndex((level) => level.path && samePath(level.path, ctx.writePath));
    const inherited = summarizePolicy(config, levels.slice(own + 1), kind);
    const summary = summarizePolicy(config, levels, kind);

    mountForm(
      root.querySelector('.form')!,
      [
        {
          type: 'select',
          key: 'reducedMotionPolicy',
          label: 'Under reduced motion',
          unset: `Inherit (${inherited.effective}, from ${inherited.from.toLowerCase()})`,
          options: [...BUILT_IN, ...replacements],
          help: 'Applies when the visitor prefers reduced motion. The most specific level wins.',
        },
      ],
      binding.form(ctx.scope === 'local' ? ctx.node.local : ctx.values),
    );

    const outcomeEl = root.querySelector<HTMLElement>('.outcome')!;
    const fallsBack =
      summary.replacement && !(summary.replacement.exists && summary.replacement.compatible);
    outcomeEl.className = `callout outcome ${fallsBack ? 'warning' : 'info'}`;
    outcomeEl.textContent = outcome(summary, ctx.node.merged, kind);

    const winner = levels.find((level) => level.value) ?? levels[levels.length - 1];
    root.querySelector('.chain')!.innerHTML = levels
      .map(
        (level) =>
          `<li class="${level === winner ? 'active' : ''}">
            <span>${esc(level.label)}</span><code>${esc(level.value ?? '—')}</code>
          </li>`,
      )
      .join('');
  }
}

customElements.define('pg-policy-editor', PgPolicyEditor);
