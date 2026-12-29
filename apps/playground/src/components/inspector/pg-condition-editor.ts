import { BaseComponent } from '../base/BaseComponent';
import type { PlaygroundState } from '../../types';
import { renderNodeIssues, sectionStyles } from './binding';
import { mountForm } from './form';
import { store } from '../../store/PlaygroundStore';
import { duplicate, remove, rename, select, setField } from '../../store/actions';
import { findUsages, nodeKind, type Obj } from '../../model/entities';
import { describePath } from '../../model/validation';
import { esc } from '../../utils/dom';

const EXAMPLES: Record<string, string[]> = {
  media: ['(min-width: 768px)', '(prefers-color-scheme: dark)', '(hover: hover)'],
  container: ['(min-width: 400px)', 'card (inline-size > 30em)'],
  selector: [':not(.disabled)', '.is-active', ':nth-child(odd)'],
};

const HELP: Record<string, string> = {
  media:
    'A media query. Applies when the browser window or device matches. In the playground that is the window, not the Stage width.',
  container:
    'A container query. @wix/interact does not evaluate container conditions yet: motion that uses one runs at every size.',
  selector: 'A selector the element must match, e.g. a state class.',
};

/** A shared condition: its id, type and predicate, and where it is used. */
export class PgConditionEditor extends BaseComponent {
  private conditionId: string | null = null;

  private onClick = (event: Event): void => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button[data-act]');
    if (!button || !this.conditionId) return;
    const current = ['conditions', this.conditionId];
    if (button.dataset.act === 'duplicate') store.dispatch(duplicate(current));
    else if (button.dataset.act === 'remove') store.dispatch(remove(current));
    else if (button.dataset.act === 'goto')
      store.dispatch(select({ path: JSON.parse(button.dataset.path!) }));
  };

  protected get componentStyles(): string {
    return sectionStyles;
  }

  protected render(state: PlaygroundState): void {
    const root = this.shadowRoot!;
    const path = state.selection?.path;
    if (!path || nodeKind(path) !== 'condition') {
      this.conditionId = null;
      root.innerHTML = '';
      return;
    }
    const id = String(path[1]);
    const condition = (state.config.conditions?.[id] ?? {}) as Obj;
    if (this.conditionId !== id) {
      this.conditionId = id;
      root.innerHTML = `
        <div class="section">
          <div class="section-title">Condition</div>
          <div class="field">
            <div class="field-label"><label for="rename">Id</label></div>
            <input class="pg-input mono" id="rename" spellcheck="false">
            <div class="help">Renaming updates every reference.</div>
          </div>
          <div class="row end" style="margin-top: var(--pg-space-2)">
            <button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="duplicate">Duplicate</button>
            <button type="button" class="pg-button pg-button--secondary pg-button--small danger-text" data-act="remove">Delete</button>
          </div>
        </div>
        <div class="section issues" hidden></div>
        <div class="section"><div class="form fields"></div></div>
        <div class="section"><div class="section-title">Used by</div><div class="usages-host"></div></div>`;
      const input = root.querySelector<HTMLInputElement>('#rename')!;
      input.addEventListener('change', () => {
        const to = input.value.trim();
        const taken = to in (this.store.getState().config.conditions ?? {});
        if (!/^[A-Za-z_][\w-]*$/.test(to) || (taken && to !== this.conditionId)) {
          input.setCustomValidity(
            taken ? `“${to}” is already used.` : 'Use letters, digits, - or _.',
          );
          input.reportValidity();
          return;
        }
        input.setCustomValidity('');
        if (this.conditionId && to !== this.conditionId)
          store.dispatch(rename('conditions', this.conditionId, to));
      });
      root.addEventListener('click', this.onClick);
    }

    const input = root.querySelector<HTMLInputElement>('#rename')!;
    if (root.activeElement !== input) input.value = id;
    renderNodeIssues(root.querySelector('.issues')!, state.issues, [path]);

    const type = String(condition.type ?? 'media');
    mountForm(
      root.querySelector('.fields')!,
      [
        {
          type: 'select',
          key: 'type',
          label: 'Type',
          options: [
            { value: 'media', label: 'Media query' },
            { value: 'container', label: 'Container query' },
            { value: 'selector', label: 'Selector' },
          ],
          wide: true,
        },
        {
          type: 'text',
          key: 'predicate',
          label: 'Predicate',
          mono: true,
          suggestions: EXAMPLES[type],
          placeholder: EXAMPLES[type]?.[0],
          help: HELP[type],
          wide: true,
        },
      ],
      {
        values: condition,
        issues: state.issues,
        issueBases: [path],
        onChange: (key, value) => store.dispatch(setField([...path, ...key], value)),
      },
    );

    const usages = findUsages(state.config, 'conditions', id);
    root.querySelector('.usages-host')!.innerHTML = usages.length
      ? `<ul class="usages">${usages
          .map(
            (u) =>
              `<li><button type="button" class="link" data-act="goto" data-path='${esc(JSON.stringify(u.path))}'>${esc(describePath(state.config, u.path))}</button></li>`,
          )
          .join('')}</ul>`
      : '<div class="muted">Not used yet. Pick it under Conditions on an interaction, sequence or effect.</div>';
  }
}

customElements.define('pg-condition-editor', PgConditionEditor);
