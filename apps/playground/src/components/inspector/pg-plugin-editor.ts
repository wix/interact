import { SubEditor, type EditorBinding } from './binding';
import { mountForm, options, type FieldSpec } from './form';
import { esc } from '../../utils/dom';
import { getStageElement } from '../../interact/InteractManager';
import { store } from '../../store/PlaygroundStore';
import { insert, setField } from '../../store/actions';
import { defaultEffect, triggerDef, type Obj } from '../../model/entities';
import { pluginFields, SPLIT_TEXT_FIELD } from '../../model/validation';
import { retargetSplitParts, SPLIT_CLASSES, SPLIT_TYPES, splitTypes } from '../../model/splitText';

const TEXT_TAGS = 'h1, h2, h3, h4, h5, h6, p, span, a, li, button, figcaption, blockquote, label';

/** Selectors for elements with their own text under the keyed element in the stage. */
function textSelectors(key: string | undefined): string[] {
  const root = getStageElement()?.shadowRoot?.querySelector(
    `[data-interact-key="${CSS.escape(key ?? '')}"]`,
  );
  if (!root) return [];
  const selectors = new Set<string>();
  root.querySelectorAll(TEXT_TAGS).forEach((el) => {
    const ownText = [...el.childNodes].some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
    );
    if (!ownText) return;
    const className = [...el.classList].find((c) => !c.startsWith('split-'));
    selectors.add(className ? `.${className}` : el.tagName.toLowerCase());
  });
  return [...selectors];
}

function splitTextSpecs(config: Obj, containers: string[]): FieldSpec[] {
  const types = splitTypes(config.type);
  const multi = types.length > 1;
  return [
    {
      type: 'text',
      key: 'container',
      label: 'Text container',
      placeholder: '.title',
      suggestions: containers,
      mono: true,
      wide: true,
      help: 'Selector for the text to split, inside the element this field is on.',
    },
    {
      type: 'checklist',
      key: 'type',
      label: 'Split into',
      options: options(SPLIT_TYPES),
      wide: true,
      help: multi ? 'Several levels need “Nesting” left unset or set to flatten.' : undefined,
    },
    {
      type: 'text',
      key: 'nested',
      label: 'Nesting',
      placeholder: multi ? 'flatten' : 'preserve',
      suggestions: ['flatten', 'preserve', '0', '1', '2'],
      help: 'flatten, preserve, or how many levels of inline markup to keep.',
    },
    { type: 'bool', key: 'hideUntilReady', label: 'Hide until split', defaultValue: false },
    {
      type: 'select',
      key: 'aria',
      label: 'Accessibility',
      unset: 'Default (auto)',
      options: options(['auto', 'none']),
    },
    { type: 'bool', key: 'preserveText', label: 'Keep hidden original text', defaultValue: true },
    {
      type: 'select',
      key: 'contentAttribute',
      label: 'data-content attribute',
      unset: 'Default (both)',
      options: options(['both', 'none', 'attribute-only']),
    },
    {
      type: 'select',
      key: 'wordGlue',
      label: 'Punctuation',
      unset: 'Default (adjacent)',
      options: [
        { value: 'adjacent', label: 'adjacent: glue to words' },
        { value: 'none', label: 'none: separate' },
      ],
    },
    { type: 'bool', key: 'partIndexing', label: 'Index CSS variables', defaultValue: true },
    { type: 'bool', key: 'autoSplit', label: 'Re-split on resize', defaultValue: false },
    {
      type: 'text',
      key: 'ignore',
      label: 'Ignore selector',
      placeholder: 'code, .no-split',
      mono: true,
    },
    typeof config.wrapperClass === 'object'
      ? { type: 'json', key: 'wrapperClass', label: 'Wrapper classes (per type)', wide: true }
      : {
          type: 'text',
          key: 'wrapperClass',
          label: 'Wrapper class',
          placeholder: 'part',
          mono: true,
          help: 'Added to every part. Use JSON in the config for per-type classes.',
        },
    {
      type: 'json',
      key: 'wrapperStyle',
      label: 'Wrapper style',
      placeholder: '{ "display": "inline-block" }',
      wide: true,
      help: 'Inline styles, or per type: { "chars": { … } }.',
    },
    {
      type: 'json',
      key: 'wrapperAttrs',
      label: 'Wrapper attributes',
      placeholder: '{ "data-part": "" }',
      wide: true,
    },
  ];
}

/** Plugin fields (`$name`) of an interaction or effect: SplitText gets a form, others raw JSON. */
export class PgPluginEditor extends SubEditor {
  protected get styles(): string {
    return /* css */ `
      .targets { display: flex; flex-wrap: wrap; gap: var(--pg-space-1); margin-top: var(--pg-space-2); }
      .targets code { font-family: var(--pg-font-mono); font-size: var(--pg-font-size-xs); }
      .raw { margin-top: var(--pg-space-3); }
      .raw-head { display: flex; justify-content: space-between; align-items: center; font-size: var(--pg-font-size-xs); }
    `;
  }

  protected update(binding: EditorBinding): void {
    const { ctx } = binding;
    const root = this.shadowRoot!;
    const values = ctx.values;
    const fields = pluginFields(values);
    const split = values[SPLIT_TEXT_FIELD] as Obj | undefined;
    const isInteraction = ctx.node.kind === 'interaction';
    const sig = JSON.stringify([fields, !!split, isInteraction]);

    if (root.firstElementChild?.getAttribute('data-sig') !== sig) {
      root.innerHTML = `<div data-sig="${esc(sig)}">
        ${
          split
            ? `<div class="card">
                <div class="section-title">SplitText <button class="link" data-act="remove-split">Remove</button></div>
                <div class="form split-form"></div>
                <div class="split-targets"></div>
              </div>`
            : `<div class="row"><button class="pg-button pg-button--secondary pg-button--small" data-act="add-split">Split text with SplitText</button>
                <span class="muted">Animate characters, words, lines or sentences.</span></div>`
        }
        ${fields
          .filter((f) => f !== SPLIT_TEXT_FIELD)
          .map(
            (field) => `<div class="raw" data-field="${esc(field)}">
              <div class="raw-head"><code>${esc(field)}</code><button class="link" data-act="remove-field">Remove</button></div>
              <div class="form single raw-form"></div>
            </div>`,
          )
          .join('')}
        <div class="row raw">
          <input class="pg-input mono" id="new-field" placeholder="$pluginName" aria-label="New plugin field name" style="flex:1">
          <button class="pg-button pg-button--secondary pg-button--small" data-act="add-field">Add plugin field</button>
        </div>
      </div>`;
      root.firstElementChild!.addEventListener('click', (event) => this.onClick(event));
    }

    if (split) {
      const key = isInteraction
        ? (values.key as string)
        : ((values.key as string) ?? this.ownerKey(binding));
      mountForm(root.querySelector('.split-form')!, splitTextSpecs(split, textSelectors(key)), {
        ...binding.form(split, [SPLIT_TEXT_FIELD]),
        onChange: (path, value) => {
          const next = this.normalizeValue(path, value);
          // Changing the parts also moves this interaction's part targets, in one undo step.
          if (isInteraction && path.length === 1 && path[0] === 'type') {
            const retarget = retargetSplitParts(values, split.type, next);
            if (Object.keys(retarget).length) {
              binding.writeMany({ [SPLIT_TEXT_FIELD]: { ...split, type: next }, ...retarget });
              return;
            }
          }
          binding.write([SPLIT_TEXT_FIELD, ...path], next);
        },
      });
      this.renderTargets(binding, split);
    }

    root.querySelectorAll<HTMLElement>('.raw[data-field]').forEach((el) => {
      const field = el.dataset.field!;
      mountForm(
        el.querySelector('.raw-form')!,
        [
          {
            type: 'json',
            key: field,
            label: 'Value (JSON)',
            rows: 3,
            help: `Kept as is. Runs only where the app calls Interact.use('${field.slice(1)}', …).`,
          },
        ],
        binding.form(),
      );
    });
  }

  /** Focuses the first “Split into” choice and scrolls it into view. */
  focusSplitType(): boolean {
    const input = this.shadowRoot!.querySelector<HTMLInputElement>(
      '.split-form input[type="checkbox"]',
    );
    if (!input) return false;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'center' });
    return true;
  }

  private ownerKey(binding: EditorBinding): string | undefined {
    const path =
      binding.ctx.selection.path[0] === 'interactions'
        ? binding.ctx.selection.path
        : binding.ctx.selection.via;
    return path ? (binding.state.config.interactions[path[1] as number]?.key as string) : undefined;
  }

  private normalizeValue(path: readonly (string | number)[], value: unknown): unknown {
    if (path[0] === 'type' && Array.isArray(value)) return value.length === 1 ? value[0] : value;
    if (path[0] === 'nested' && typeof value === 'string' && /^\d+$/.test(value))
      return Number(value);
    return value;
  }

  private renderTargets(binding: EditorBinding, split: Obj): void {
    const host = this.shadowRoot!.querySelector<HTMLElement>('.split-targets')!;
    const types = splitTypes(split.type);
    if (!types.length) {
      host.innerHTML = '';
      return;
    }
    const { ctx } = binding;
    const isInteraction = ctx.node.kind === 'interaction';
    const sequences = isInteraction && triggerDef(ctx.values.trigger)?.sequences;
    host.innerHTML = `<div class="muted">Text targets</div>
      <div class="targets">
        ${types
          .map((type) => {
            const selector = SPLIT_CLASSES[type];
            if (isInteraction)
              return `<code>${selector}</code>
                ${sequences ? `<button class="link" data-act="stagger" data-selector="${selector}">Add staggered ${type}</button>` : ''}
                <button class="link" data-act="effect" data-selector="${selector}">Add effect on ${type}</button>`;
            const current = ctx.values.selector === selector;
            return `<button class="pg-button pg-button--secondary pg-button--small" data-act="target" data-selector="${selector}" aria-pressed="${current}">
              Target ${type} <code>${selector}</code></button>`;
          })
          .join('')}
      </div>`;
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-act]');
    const binding = this.binding;
    if (!button || !binding) return;
    const { ctx } = binding;
    const act = button.dataset.act;
    const selector = button.dataset.selector;
    const kind = ctx.trigger?.kinds[0] ?? 'time';
    const interactionKey = ctx.values.key as string | undefined;

    switch (act) {
      case 'add-split': {
        const containers = textSelectors(interactionKey ?? this.ownerKey(binding));
        binding.write([SPLIT_TEXT_FIELD], { container: containers[0] ?? '', type: 'chars' });
        break;
      }
      case 'remove-split':
        binding.write([SPLIT_TEXT_FIELD], undefined);
        break;
      case 'remove-field':
        binding.write([button.closest<HTMLElement>('[data-field]')!.dataset.field!], undefined);
        break;
      case 'add-field': {
        const input = this.shadowRoot!.querySelector<HTMLInputElement>('#new-field')!;
        const name = input.value.trim().replace(/^\$?/, '$');
        if (name.length < 2 || name in ctx.values) return;
        binding.write([name], {});
        break;
      }
      case 'target':
        store.dispatch(setField([...ctx.node.path, 'selector'], selector));
        break;
      case 'effect':
        store.dispatch(
          insert(
            [...ctx.node.path, 'effects'],
            { selector, ...defaultEffect(kind) },
            { select: true },
          ),
        );
        break;
      case 'stagger':
        store.dispatch(
          insert(
            [...ctx.node.path, 'sequences'],
            { offset: 40, effects: [{ selector, ...defaultEffect('time') }] },
            { select: true },
          ),
        );
        break;
    }
  }
}

customElements.define('pg-plugin-editor', PgPluginEditor);
