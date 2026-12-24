import { SubEditor, type EditorBinding } from './binding';
import { mountForm, options, LENGTH_UNITS, type FieldSpec } from './form';
import { esc } from '../../utils/dom';
import {
  compatibleCategories,
  getPreset,
  incompatibilityReason,
  presetCatalog,
  type PresetCategory,
  type PresetEntry,
  type PresetParam,
} from '../../interact/preset-registry';
import type { Obj } from '../../model/entities';

const ANGLE_SUGGESTIONS = [
  '0',
  '45',
  '90',
  '135',
  '180',
  '225',
  '270',
  '315',
  'top',
  'right',
  'bottom',
  'left',
];

function describeDefault(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object' && 'value' in (value as Obj)) {
    const { value: n, unit } = value as { value: unknown; unit?: string };
    return `${n}${unit === 'percentage' ? '%' : (unit ?? '')}`;
  }
  return String(value);
}

function paramSpec(param: PresetParam): FieldSpec {
  const label = param.name;
  const fallback = describeDefault(param.default);
  switch (param.type) {
    case 'enum':
      return {
        type: 'select',
        key: param.name,
        label,
        unset: fallback ? `Default (${fallback})` : 'Not set',
        options: options(param.values ?? []),
      };
    case 'number': {
      const range =
        param.min != null || param.max != null
          ? `${param.min ?? '−∞'} to ${param.max ?? '∞'}${param.int ? ', whole numbers' : ''}`
          : param.int
            ? 'Whole numbers'
            : undefined;
      return {
        type: 'number',
        key: param.name,
        label,
        min: param.min,
        max: param.max,
        step: param.int
          ? 1
          : param.max != null && param.min != null && param.max - param.min <= 2
            ? 0.05
            : 'any',
        placeholder: fallback,
        help: range,
      };
    }
    case 'bool':
      return {
        type: 'bool',
        key: param.name,
        label,
        defaultValue: param.default as boolean | undefined,
      };
    case 'length':
    case 'lengthObject':
      return {
        type: 'length',
        key: param.name,
        label,
        units: LENGTH_UNITS,
        placeholder: fallback,
      };
    case 'angle':
      return {
        type: 'text',
        key: param.name,
        label,
        placeholder: fallback,
        suggestions: ANGLE_SUGGESTIONS,
        help: 'Degrees, or top, right, bottom or left.',
      };
    default:
      return { type: 'json', key: param.name, label, placeholder: fallback, wide: true };
  }
}

function parseAngle(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return /^-?\d*\.?\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
}

/** Picks a preset from `@wix/motion-presets` and edits its parameters from the preset's schema. */
export class PgNamedEffectPicker extends SubEditor {
  private query = '';
  private showAll = false;
  private listSignature = '';

  protected get styles(): string {
    return /* css */ `
      .search-row { display: flex; gap: var(--pg-space-2); align-items: center; margin-bottom: var(--pg-space-2); }
      .search-row input[type='search'] { flex: 1; }
      .search-row label { display: flex; gap: var(--pg-space-1); align-items: center; font-size: var(--pg-font-size-xs); white-space: nowrap; }
      select[size] { height: auto; padding: var(--pg-space-1); }
      select[size] option { padding: 2px var(--pg-space-1); }
      select[size] optgroup { font-style: normal; color: var(--pg-color-text-muted); }
      .meta { display: flex; gap: var(--pg-space-2); align-items: center; margin-block: var(--pg-space-2); flex-wrap: wrap; }
    `;
  }

  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.querySelector('.presets')) {
      root.innerHTML = `
        <div class="search-row">
          <input type="search" class="pg-input" placeholder="Search presets" aria-label="Search presets" aria-controls="presets">
          <label><input type="checkbox" class="show-all"> Show all</label>
        </div>
        <select class="pg-select presets" id="presets" size="7" aria-label="Preset"></select>
        <div class="meta" role="status"></div>
        <div class="form params"></div>`;
      const search = root.querySelector<HTMLInputElement>('input[type="search"]')!;
      search.addEventListener('input', () => {
        this.query = search.value;
        if (this.binding) this.update(this.binding);
      });
      root.querySelector<HTMLInputElement>('.show-all')!.addEventListener('change', (event) => {
        this.showAll = (event.target as HTMLInputElement).checked;
        if (this.binding) this.update(this.binding);
      });
      root.querySelector<HTMLSelectElement>('.presets')!.addEventListener('change', (event) => {
        const type = (event.target as HTMLSelectElement).value;
        const current = (this.binding?.ctx.values.namedEffect as Obj | undefined)?.type;
        if (type && type !== current) this.binding?.write(['namedEffect'], { type });
      });
    }

    const { ctx } = binding;
    const named = (ctx.values.namedEffect as Obj | undefined) ?? {};
    const type = typeof named.type === 'string' ? named.type : '';
    const allowed = compatibleCategories(ctx.kind, ctx.trigger?.value);
    this.renderList(type, allowed);
    this.renderMeta(getPreset(type), type, allowed);

    const preset = getPreset(type);
    const known = new Set(preset?.params.map((p) => p.name) ?? []);
    const extra = Object.keys(named).filter((key) => key !== 'type' && !known.has(key));
    const specs: FieldSpec[] = [
      ...(preset?.params.map(paramSpec) ?? []),
      ...extra.map(
        (key): FieldSpec => ({
          type: 'json',
          key,
          label: `${key} (not in the preset schema)`,
          wide: true,
        }),
      ),
    ];
    if (!specs.length && preset)
      specs.push({ type: 'note', html: `${esc(preset.name)} has no parameters.` });
    const angles = new Set(preset?.params.filter((p) => p.type === 'angle').map((p) => p.name));
    mountForm(root.querySelector('.params')!, specs, {
      ...binding.form(named, ['namedEffect']),
      onChange: (path, value) =>
        binding.write(
          ['namedEffect', ...path],
          angles.has(String(path[0])) ? parseAngle(value) : value,
        ),
    });
  }

  private renderList(current: string, allowed: PresetCategory[]): void {
    const query = this.query.trim().toLowerCase();
    const signature = JSON.stringify([query, this.showAll, allowed, current]);
    if (signature === this.listSignature) return;
    this.listSignature = signature;

    const list = this.shadowRoot!.querySelector<HTMLSelectElement>('.presets')!;
    const groups = new Map<PresetCategory, PresetEntry[]>();
    for (const preset of presetCatalog) {
      const reason = incompatibilityReason(preset, allowed);
      if (reason && !this.showAll && preset.name !== current) continue;
      if (query && !`${preset.name} ${preset.category}`.toLowerCase().includes(query)) continue;
      if (!groups.has(preset.category)) groups.set(preset.category, []);
      groups.get(preset.category)!.push(preset);
    }
    const parts = [...groups].map(
      ([category, presets]) => `<optgroup label="${esc(category)}">
        ${presets
          .map((preset) => {
            const reason = incompatibilityReason(preset, allowed);
            return `<option value="${esc(preset.name)}" ${reason && preset.name !== current ? 'disabled' : ''}>
              ${esc(preset.name)}${reason ? ` (${esc(reason)})` : ''}</option>`;
          })
          .join('')}
      </optgroup>`,
    );
    if (current && !getPreset(current))
      parts.unshift(
        `<option value="${esc(current)}">${esc(current)} (not a built-in preset)</option>`,
      );
    list.innerHTML = parts.join('') || '<option disabled>No presets match</option>';
    list.value = current;
  }

  private renderMeta(
    preset: PresetEntry | undefined,
    type: string,
    allowed: PresetCategory[],
  ): void {
    const meta = this.shadowRoot!.querySelector<HTMLElement>('.meta')!;
    if (!type) {
      meta.innerHTML = '<span class="muted">Choose a preset.</span>';
      return;
    }
    if (!preset) {
      meta.innerHTML = `<span class="badge warning">Custom</span><span class="muted">Registered by app code; parameters aren't checked.</span>`;
      return;
    }
    const reason = incompatibilityReason(preset, allowed);
    meta.innerHTML = `
      <span class="badge">${esc(preset.category)}</span>
      ${preset.experimental ? '<span class="badge warning">Experimental</span><span class="muted">Needs background media markup.</span>' : ''}
      ${reason ? `<span class="badge error">Incompatible</span><span class="muted">${esc(preset.name)} ${esc(reason)}.</span>` : ''}`;
  }
}

customElements.define('pg-named-effect-picker', PgNamedEffectPicker);
