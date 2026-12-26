import { pathLabel, type ConfigPath } from '../../model/paths';
import { formatLength, parseLength } from '../../model/options';
import { esc, prose } from '../../utils/dom';

/**
 * One config field as a labelled control. The control carries the field's location, so a change
 * writes exactly that field and needs no handler of its own: `data-path` is the JSON path and
 * `data-kind` how to read the value. An empty value removes the field.
 */
export interface FieldSpec {
  id: string;
  label: string;
  kind: 'number' | 'text' | 'select' | 'bool' | 'length' | 'angle' | 'nested';
  /** For `select`: the values, with labels where they differ. */
  options?: readonly (string | [value: string, label: string])[];
  /** What leaving the field out means, e.g. "Default (both)". */
  unset?: string;
  min?: number;
  max?: number;
  step?: number | 'any';
  placeholder?: string;
  help?: string;
  mono?: boolean;
}

function optionHtml(value: string, label: string, selected: boolean): string {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
}

function textValue(spec: FieldSpec, value: unknown): string {
  if (value === undefined || value === null) return '';
  if (spec.kind === 'length') return formatLength(value);
  return String(value);
}

/** The control for one field, at `path`, showing `value`. */
export function fieldHtml(spec: FieldSpec, path: ConfigPath, value: unknown): string {
  const data = `data-path="${esc(JSON.stringify(path))}" data-kind="${spec.kind}"`;
  const help = spec.help
    ? `<p class="learn-hint" id="${spec.id}-help">${prose(spec.help)}</p>`
    : '';
  const described = spec.help ? ` aria-describedby="${spec.id}-help"` : '';
  const title = ` title="${esc(pathLabel(path))}"`;
  let control: string;
  if (spec.kind === 'select' || spec.kind === 'bool') {
    const options: [string, string][] =
      spec.kind === 'bool'
        ? [
            ['true', 'Yes'],
            ['false', 'No'],
          ]
        : (spec.options ?? []).map((o) => (Array.isArray(o) ? o : [o, o]) as [string, string]);
    const current = value === undefined ? '' : String(value);
    const known = options.some(([v]) => v === current);
    control = `<select id="${spec.id}" ${data}${described}${title}>
      ${optionHtml('', spec.unset ?? 'Not set', current === '')}
      ${!known && current ? optionHtml(current, current, true) : ''}
      ${options.map(([v, l]) => optionHtml(v, l, v === current)).join('')}
    </select>`;
  } else {
    const number = spec.kind === 'number';
    const attrs = [
      number
        ? 'type="number" inputmode="decimal"'
        : 'type="text" spellcheck="false" autocapitalize="off"',
      spec.min !== undefined ? `min="${spec.min}"` : '',
      spec.max !== undefined ? `max="${spec.max}"` : '',
      number ? `step="${spec.step ?? 'any'}"` : '',
      spec.placeholder ? `placeholder="${esc(spec.placeholder)}"` : '',
      spec.mono || !number ? 'class="learn-mono"' : '',
    ]
      .filter(Boolean)
      .join(' ');
    control = `<input id="${spec.id}" ${attrs} ${data}${described}${title} value="${esc(textValue(spec, value))}">`;
  }
  return `<div class="learn-field">
    <label for="${spec.id}">${esc(spec.label)}</label>
    ${control}
    ${help}
  </div>`;
}

export type ReadResult = { ok: true; value: unknown } | { ok: false; error: string };

/** Reads a field control back into the value it writes. */
export function readField(control: HTMLInputElement | HTMLSelectElement): ReadResult {
  const raw = control.value.trim();
  if (raw === '') return { ok: true, value: undefined };
  switch (control.dataset.kind) {
    case 'number': {
      const value = Number(raw);
      return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: 'Enter a number.' };
    }
    case 'bool':
      return { ok: true, value: raw === 'true' };
    case 'length': {
      const value = parseLength(raw);
      return value
        ? { ok: true, value }
        : { ok: false, error: 'Enter a length such as 200px or 50%.' };
    }
    case 'angle':
    case 'nested':
      return { ok: true, value: /^-?\d*\.?\d+$/.test(raw) ? Number(raw) : raw };
    default:
      return { ok: true, value: raw };
  }
}

export function readPath(control: HTMLElement): ConfigPath | undefined {
  try {
    const path = JSON.parse(control.dataset.path ?? '');
    return Array.isArray(path) ? path : undefined;
  } catch {
    return undefined;
  }
}
