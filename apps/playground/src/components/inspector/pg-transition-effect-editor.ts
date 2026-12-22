import { SubEditor, type EditorBinding } from './binding';
import { mountForm, EASINGS, options } from './form';
import { esc } from '../../utils/dom';
import type { Obj } from '../../model/entities';

const STYLE_PROPERTIES = [
  'transform',
  'opacity',
  'translate',
  'scale',
  'rotate',
  'filter',
  'background-color',
  'color',
  'border-color',
  'border-radius',
  'box-shadow',
  'clip-path',
  'letter-spacing',
];

const TIMING_KEYS = ['duration', 'delay', 'easing'] as const;

type Format = 'shared' | 'perProperty';

function formatOf(effect: Obj): Format {
  return effect.transitionProperties ? 'perProperty' : 'shared';
}

function timing(source: Obj): Obj {
  return Object.fromEntries(
    TIMING_KEYS.filter((k) => source[k] != null).map((k) => [k, source[k]]),
  );
}

/** Edits state effects in either format: `transition` (one timing) or `transitionProperties`. */
export class PgTransitionEffectEditor extends SubEditor {
  private signature = '';

  protected get styles(): string {
    return /* css */ `
      .props-head { display: flex; justify-content: space-between; align-items: center; margin-block: var(--pg-space-3) var(--pg-space-2); }
      .prop-row { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1fr) auto; gap: var(--pg-space-1); align-items: center; }
      .prop-timing { display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: var(--pg-space-1); margin-top: var(--pg-space-1); }
      .prop-timing label { font-size: 11px; color: var(--pg-color-text-muted); display: grid; gap: 2px; }
      .actions { display: flex; }
    `;
  }

  private get effect(): Obj {
    return this.binding?.ctx.values ?? {};
  }

  private get properties(): Obj[] {
    const effect = this.effect;
    const list =
      formatOf(effect) === 'perProperty'
        ? effect.transitionProperties
        : (effect.transition as Obj | undefined)?.styleProperties;
    return Array.isArray(list) ? (list as Obj[]) : [];
  }

  private writeProperties(properties: Obj[]): void {
    const effect = this.effect;
    if (formatOf(effect) === 'perProperty')
      this.binding?.write(['transitionProperties'], properties);
    else
      this.binding?.write(['transition'], {
        ...(effect.transition as Obj),
        styleProperties: properties,
      });
  }

  private setFormat(format: Format): void {
    const effect = this.effect;
    if (format === formatOf(effect)) return;
    if (format === 'perProperty') {
      const transition = (effect.transition as Obj | undefined) ?? {};
      const shared = timing(transition);
      this.binding?.writeMany({
        transition: undefined,
        transitionProperties: this.properties.map((p) => ({ ...p, ...shared })),
      });
    } else {
      const shared = timing(this.properties[0] ?? {});
      this.binding?.writeMany({
        transitionProperties: undefined,
        transition: {
          ...shared,
          styleProperties: this.properties.map((p) => ({ name: p.name, value: p.value })),
        },
      });
    }
  }

  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.querySelector('.state-form')) {
      root.innerHTML = `
        <datalist id="style-props">${STYLE_PROPERTIES.map((p) => `<option value="${p}"></option>`).join('')}</datalist>
        <datalist id="tr-easings">${EASINGS.map((e) => `<option value="${esc(e)}"></option>`).join('')}</datalist>
        <div class="form state-form"></div>
        <div class="field" style="margin-top: var(--pg-space-3)">
          <div class="field-label"><label id="format-label">Timing</label></div>
          <div class="segmented" role="group" aria-labelledby="format-label">
            <button type="button" data-format="shared">One for all properties</button>
            <button type="button" data-format="perProperty">Per property</button>
          </div>
        </div>
        <div class="form shared-timing" style="margin-top: var(--pg-space-2)"></div>
        <div class="props-head">
          <span class="section-title" style="margin:0">Style properties</span>
          <button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="add">+ Property</button>
        </div>
        <div class="props"></div>`;
      root.addEventListener('click', (event) => this.onClick(event));
      root.querySelector('.props')!.addEventListener('change', (event) => this.onPropChange(event));
    }

    const effect = binding.ctx.values;
    const format = formatOf(effect);
    mountForm(
      root.querySelector('.state-form')!,
      [
        {
          type: 'select',
          key: 'stateAction',
          label: 'State action',
          unset: 'Default (toggle)',
          options: options(['toggle', 'add', 'remove', 'clear']),
          help: 'What the trigger does to the state.',
          wide: true,
        },
      ],
      binding.form(),
    );

    root.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.format === format));
      button.disabled = binding.structureLocked;
      button.title = binding.structureLocked
        ? 'Switch to the shared definition to change the format'
        : '';
    });

    const sharedTiming = root.querySelector<HTMLElement>('.shared-timing')!;
    sharedTiming.hidden = format !== 'shared';
    if (format === 'shared')
      mountForm(
        sharedTiming,
        [
          {
            type: 'number',
            key: 'duration',
            label: 'Duration',
            unit: 'ms',
            min: 0,
            step: 50,
            placeholder: '0',
          },
          { type: 'number', key: 'delay', label: 'Delay', unit: 'ms', step: 50, placeholder: '0' },
          { type: 'easing', key: 'easing', label: 'Easing', placeholder: 'ease', wide: true },
        ],
        binding.form((effect.transition as Obj | undefined) ?? {}, ['transition']),
      );

    this.renderProperties(format);
  }

  private renderProperties(format: Format): void {
    const root = this.shadowRoot!;
    const host = root.querySelector<HTMLElement>('.props')!;
    const properties = this.properties;
    const signature = JSON.stringify([format, properties.length]);
    if (signature !== this.signature) {
      this.signature = signature;
      host.innerHTML =
        properties
          .map(
            (_, i) => `<div class="card" data-index="${i}">
              <div class="prop-row">
                <input class="pg-input mono" data-key="name" list="style-props" placeholder="property" aria-label="Property ${i + 1} name">
                <input class="pg-input mono" data-key="value" placeholder="value" aria-label="Property ${i + 1} value">
                <span class="actions">
                  <button type="button" class="icon-btn" data-act="up" aria-label="Move property ${i + 1} up" ${i === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="icon-btn danger" data-act="remove" aria-label="Remove property ${i + 1}">×</button>
                </span>
              </div>
              ${
                format === 'perProperty'
                  ? `<div class="prop-timing">
                      <label>Duration (ms)<input class="pg-input" type="number" min="0" step="50" data-key="duration" placeholder="0"></label>
                      <label>Delay (ms)<input class="pg-input" type="number" step="50" data-key="delay" placeholder="0"></label>
                      <label>Easing<input class="pg-input" data-key="easing" list="tr-easings" placeholder="ease"></label>
                    </div>`
                  : ''
              }
            </div>`,
          )
          .join('') || '<div class="empty">No properties yet.</div>';
    }
    host.querySelectorAll<HTMLElement>('[data-index]').forEach((card) => {
      const property = properties[Number(card.dataset.index)] ?? {};
      card.querySelectorAll<HTMLInputElement>('[data-key]').forEach((input) => {
        if (root.activeElement !== input) input.value = String(property[input.dataset.key!] ?? '');
      });
    });
  }

  private onPropChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const card = input.closest<HTMLElement>('[data-index]');
    if (!card || !input.dataset.key) return;
    const index = Number(card.dataset.index);
    const key = input.dataset.key;
    const properties = this.properties.map((p) => ({ ...p }));
    const raw = input.value.trim();
    if (!raw && key !== 'name' && key !== 'value') delete properties[index][key];
    else properties[index][key] = input.type === 'number' ? Number(raw) : input.value;
    this.writeProperties(properties);
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.format) {
      this.setFormat(button.dataset.format as Format);
      return;
    }
    const properties = this.properties.map((p) => ({ ...p }));
    const index = Number(button.closest<HTMLElement>('[data-index]')?.dataset.index);
    switch (button.dataset.act) {
      case 'add': {
        const used = new Set(properties.map((p) => p.name));
        const name = STYLE_PROPERTIES.find((p) => !used.has(p)) ?? 'opacity';
        const added: Obj = { name, value: '' };
        if (formatOf(this.effect) === 'perProperty')
          Object.assign(added, timing(properties[0] ?? { duration: 300 }));
        properties.push(added);
        break;
      }
      case 'remove':
        properties.splice(index, 1);
        break;
      case 'up':
        [properties[index - 1], properties[index]] = [properties[index], properties[index - 1]];
        break;
      default:
        return;
    }
    this.writeProperties(properties);
  }
}

customElements.define('pg-transition-effect-editor', PgTransitionEffectEditor);
