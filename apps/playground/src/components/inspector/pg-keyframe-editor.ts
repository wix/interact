import { SubEditor, type EditorBinding } from './binding';
import { mountForm, EASINGS } from './form';
import { esc } from '../../utils/dom';
import type { Obj } from '../../model/entities';

const CSS_PROPERTIES = [
  'opacity',
  'transform',
  'translate',
  'scale',
  'rotate',
  'filter',
  'clipPath',
  'backgroundColor',
  'color',
  'borderRadius',
  'boxShadow',
  'width',
  'height',
  'letterSpacing',
  'backgroundPosition',
];

const META_KEYS = ['offset', 'easing', 'composite'];

function kebabToCamel(name: string): string {
  return name.trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function propertiesOf(keyframe: Obj): string[] {
  return Object.keys(keyframe).filter((key) => !META_KEYS.includes(key));
}

/** Edits `keyframeEffect`: its name and each keyframe's offset, easing, composite and properties. */
export class PgKeyframeEditor extends SubEditor {
  /** Keyframes with a property row added but not yet named. */
  private pending = new Set<number>();
  private signature = '';

  protected get styles(): string {
    return /* css */ `
      .kf-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--pg-space-2); }
      .kf-title { font-size: var(--pg-font-size-sm); font-weight: var(--pg-font-weight-bold); }
      .kf-meta { display: grid; grid-template-columns: 64px 1fr 96px; gap: var(--pg-space-1); margin-bottom: var(--pg-space-2); }
      .kf-meta label { font-size: 11px; color: var(--pg-color-text-muted); display: grid; gap: 2px; }
      .prop { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1fr) 24px; gap: var(--pg-space-1); margin-bottom: 2px; }
      .add-prop { width: 100%; margin-top: var(--pg-space-1); }
    `;
  }

  private get effect(): Obj {
    return (
      (this.binding?.ctx.values.keyframeEffect as Obj | undefined) ?? { name: '', keyframes: [] }
    );
  }

  private get keyframes(): Obj[] {
    const keyframes = this.effect.keyframes;
    return Array.isArray(keyframes) ? (keyframes as Obj[]) : [];
  }

  private write(keyframes: Obj[], name = this.effect.name): void {
    this.binding?.write(['keyframeEffect'], { ...this.effect, name, keyframes });
  }

  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.querySelector('.name-form')) {
      root.innerHTML = `
        <datalist id="css-props">${CSS_PROPERTIES.map((p) => `<option value="${p}"></option>`).join('')}</datalist>
        <datalist id="kf-easings">${EASINGS.map((e) => `<option value="${esc(e)}"></option>`).join('')}</datalist>
        <div class="form single name-form"></div>
        <div class="frames"></div>
        <button class="pg-button pg-button--secondary pg-button--small add-kf" type="button">+ Add keyframe</button>`;
      root.addEventListener('change', (event) => this.onChange(event));
      root.addEventListener('click', (event) => this.onClick(event));
    }

    mountForm(
      root.querySelector('.name-form')!,
      [
        {
          type: 'text',
          key: 'name',
          label: 'Keyframes name',
          placeholder: 'my-animation',
          mono: true,
          help: 'Names the generated CSS animation. Must be unique in the config.',
        },
      ],
      binding.form(this.effect, ['keyframeEffect']),
    );

    const keyframes = this.keyframes;
    const signature = JSON.stringify([keyframes.map(propertiesOf), [...this.pending]]);
    const frames = root.querySelector<HTMLElement>('.frames')!;
    if (signature !== this.signature) {
      this.signature = signature;
      frames.innerHTML = keyframes
        .map((keyframe, i) => {
          const rows = propertiesOf(keyframe).map((name) => this.propRow(i, name));
          if (this.pending.has(i) || !rows.length) rows.push(this.propRow(i, ''));
          return `<div class="card" data-kf="${i}">
            <div class="kf-head">
              <span class="kf-title">Keyframe ${i + 1}</span>
              <span>
                <button class="icon-btn" data-act="up" aria-label="Move keyframe ${i + 1} up" ${i === 0 ? 'disabled' : ''}>↑</button>
                <button class="icon-btn" data-act="down" aria-label="Move keyframe ${i + 1} down" ${i === keyframes.length - 1 ? 'disabled' : ''}>↓</button>
                <button class="icon-btn danger" data-act="remove-kf" aria-label="Remove keyframe ${i + 1}" ${keyframes.length < 2 ? 'disabled' : ''}>×</button>
              </span>
            </div>
            <div class="kf-meta">
              <label>Offset<input class="pg-input" type="number" min="0" max="1" step="0.05" data-meta="offset" placeholder="auto"></label>
              <label>Easing to next<input class="pg-input" data-meta="easing" list="kf-easings" placeholder="effect easing"></label>
              <label>Composite<select class="pg-select" data-meta="composite">
                <option value="">Effect's</option><option>replace</option><option>add</option><option>accumulate</option>
              </select></label>
            </div>
            ${rows.join('')}
            <button class="pg-button pg-button--secondary pg-button--small add-prop" data-act="add-prop" type="button">+ Property</button>
          </div>`;
        })
        .join('');
    }

    frames.querySelectorAll<HTMLElement>('[data-kf]').forEach((card) => {
      const keyframe = keyframes[Number(card.dataset.kf)] ?? {};
      card.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-meta]').forEach((el) => {
        if (root.activeElement !== el) el.value = String(keyframe[el.dataset.meta!] ?? '');
      });
      card.querySelectorAll<HTMLInputElement>('[data-field="value"]').forEach((el) => {
        if (root.activeElement !== el) el.value = String(keyframe[el.dataset.prop!] ?? '');
      });
    });
  }

  private propRow(index: number, name: string): string {
    return `<div class="prop">
      <input class="pg-input mono" data-field="name" data-prop="${esc(name)}" value="${esc(name)}" list="css-props"
        placeholder="property" aria-label="Keyframe ${index + 1} property">
      <input class="pg-input mono" data-field="value" data-prop="${esc(name)}" placeholder="value"
        aria-label="${esc(name || 'New property')} value" ${name ? '' : 'disabled'}>
      <button class="icon-btn danger" data-act="remove-prop" data-prop="${esc(name)}" aria-label="Remove ${esc(name || 'property')}">×</button>
    </div>`;
  }

  private onChange(event: Event): void {
    const el = event.target as HTMLInputElement;
    const card = el.closest<HTMLElement>('[data-kf]');
    if (!card) return;
    const index = Number(card.dataset.kf);
    const keyframes = this.keyframes.map((kf) => ({ ...kf }));
    const keyframe = keyframes[index];

    if (el.dataset.meta) {
      const key = el.dataset.meta;
      const raw = el.value.trim();
      if (!raw) delete keyframe[key];
      else keyframe[key] = key === 'offset' ? Number(raw) : raw;
    } else if (el.dataset.field === 'value') {
      keyframe[el.dataset.prop!] = el.value;
    } else if (el.dataset.field === 'name') {
      const from = el.dataset.prop!;
      const to = kebabToCamel(el.value);
      if (!to || to === from || (to in keyframe && to !== from)) {
        el.value = from;
        return;
      }
      const renamed = Object.fromEntries(
        from
          ? Object.entries(keyframe).map(([k, v]) => [k === from ? to : k, v])
          : [...Object.entries(keyframe), [to, '']],
      );
      keyframes[index] = renamed;
      this.pending.delete(index);
    }
    this.write(keyframes);
  }

  private onClick(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!button) return;
    if (button.classList.contains('add-kf')) {
      const last = this.keyframes[this.keyframes.length - 1] ?? { opacity: '1' };
      this.write([
        ...this.keyframes,
        Object.fromEntries(propertiesOf(last).map((p) => [p, last[p]])),
      ]);
      return;
    }
    const card = button.closest<HTMLElement>('[data-kf]');
    if (!card) return;
    const index = Number(card.dataset.kf);
    const keyframes = this.keyframes.map((kf) => ({ ...kf }));
    switch (button.dataset.act) {
      case 'add-prop':
        this.pending.add(index);
        this.signature = '';
        if (this.binding) this.update(this.binding);
        card.querySelector<HTMLInputElement>('[data-field="name"][data-prop=""]')?.focus();
        return;
      case 'remove-prop': {
        const prop = button.dataset.prop!;
        if (!prop) {
          this.pending.delete(index);
          this.signature = '';
          if (this.binding) this.update(this.binding);
          return;
        }
        delete keyframes[index][prop];
        break;
      }
      case 'remove-kf':
        keyframes.splice(index, 1);
        this.pending.clear();
        break;
      case 'up':
      case 'down': {
        const to = button.dataset.act === 'up' ? index - 1 : index + 1;
        [keyframes[index], keyframes[to]] = [keyframes[to], keyframes[index]];
        this.pending.clear();
        break;
      }
      default:
        return;
    }
    this.write(keyframes);
  }
}

customElements.define('pg-keyframe-editor', PgKeyframeEditor);
