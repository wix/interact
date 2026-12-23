import { esc } from '../../utils/dom';
import { getAt, pathKey, startsWith, type ConfigPath } from '../../model/paths';
import type { Issue } from '../../model/validation';

export type FieldKey = string | ConfigPath;

export interface FieldOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface FieldBase {
  key: FieldKey;
  label: string;
  help?: string;
  disabled?: boolean;
  /** Takes the full row in two-column layouts. */
  wide?: boolean;
}

export type FieldSpec =
  | (FieldBase & {
      type: 'number';
      min?: number;
      max?: number;
      step?: number | 'any';
      unit?: string;
      placeholder?: string;
    })
  | (FieldBase & { type: 'text'; placeholder?: string; suggestions?: string[]; mono?: boolean })
  | (FieldBase & {
      type: 'select';
      options: FieldOption[];
      /** Label of the "not set" choice; omit to require a value. */
      unset?: string;
    })
  | (FieldBase & { type: 'bool'; defaultValue?: boolean })
  | (FieldBase & { type: 'easing'; placeholder?: string })
  | (FieldBase & { type: 'length'; units?: string[]; placeholder?: string })
  | (FieldBase & { type: 'checklist'; options: FieldOption[] })
  | (FieldBase & { type: 'json'; rows?: number; placeholder?: string })
  | { type: 'heading'; label: string; key?: undefined }
  | { type: 'note'; html: string; key?: undefined };

export interface FieldMarker {
  text: string;
  /** Label of the button that removes the marked value. */
  reset?: string;
}

export interface FormContext {
  values: unknown;
  issues?: readonly Issue[];
  /** Config locations the field keys are relative to, for showing issues next to fields. */
  issueBases?: readonly ConfigPath[];
  markers?: Record<string, FieldMarker>;
  disabled?: boolean;
  onChange(key: ConfigPath, value: unknown): void;
  onReset?(key: ConfigPath): void;
}

export const LENGTH_UNITS = ['px', 'percentage', 'em', 'rem', 'vh', 'vw', 'vmin', 'vmax'];

const UNIT_LABELS: Record<string, string> = { percentage: '%' };

export const EASINGS = [
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'step-start',
  'step-end',
  'sineIn',
  'sineOut',
  'sineInOut',
  'quadIn',
  'quadOut',
  'quadInOut',
  'cubicIn',
  'cubicOut',
  'cubicInOut',
  'quartIn',
  'quartOut',
  'quartInOut',
  'quintIn',
  'quintOut',
  'quintInOut',
  'expoIn',
  'expoOut',
  'expoInOut',
  'circIn',
  'circOut',
  'circInOut',
  'backIn',
  'backOut',
  'backInOut',
  'cubic-bezier(0.25, 0.1, 0.25, 1)',
];

export function keyPath(key: FieldKey): ConfigPath {
  return typeof key === 'string' ? [key] : key;
}

export function options(
  values: readonly unknown[],
  labels?: Record<string, string>,
): FieldOption[] {
  return values.map((value) => ({
    value: String(value),
    label: labels?.[String(value)] ?? String(value),
  }));
}

interface Mounted {
  signature: string;
  specs: FieldSpec[];
  ctx: FormContext;
  uid: string;
}

const mounted = new WeakMap<HTMLElement, Mounted>();
let uidCounter = 0;

function fieldId(m: Mounted, index: number, part = ''): string {
  return `${m.uid}-${index}${part}`;
}

function signatureOf(specs: FieldSpec[], disabled?: boolean): string {
  return JSON.stringify([specs, !!disabled]);
}

function controlHtml(spec: FieldSpec, id: string, m: Mounted): string {
  if (spec.type === 'heading' || spec.type === 'note') return '';
  const disabled = spec.disabled || m.ctx.disabled ? 'disabled' : '';
  switch (spec.type) {
    case 'number':
      return `<div class="pg-input-unit">
        <input class="pg-input" type="number" id="${id}" ${disabled}
          ${spec.min != null ? `min="${spec.min}"` : ''} ${spec.max != null ? `max="${spec.max}"` : ''}
          step="${spec.step ?? 'any'}" placeholder="${esc(spec.placeholder ?? '')}">
        ${spec.unit ? `<span class="unit">${esc(spec.unit)}</span>` : ''}
      </div>`;
    case 'text':
    case 'easing': {
      const suggestions = spec.type === 'easing' ? EASINGS : spec.suggestions;
      const list = suggestions?.length ? `${id}-list` : '';
      return `<input class="pg-input ${spec.type === 'text' && spec.mono ? 'mono' : ''}" id="${id}" ${disabled}
          ${list ? `list="${list}"` : ''} placeholder="${esc(spec.placeholder ?? '')}" spellcheck="false">
        ${list ? `<datalist id="${list}">${suggestions!.map((s) => `<option value="${esc(s)}"></option>`).join('')}</datalist>` : ''}`;
    }
    case 'select':
      return `<select class="pg-select" id="${id}" ${disabled}>
        ${spec.unset != null ? `<option value="">${esc(spec.unset)}</option>` : ''}
        ${spec.options.map((o) => `<option value="${esc(o.value)}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}</option>`).join('')}
      </select>`;
    case 'bool': {
      const fallback =
        spec.defaultValue == null ? 'Not set' : `Default (${spec.defaultValue ? 'on' : 'off'})`;
      return `<select class="pg-select" id="${id}" ${disabled}>
        <option value="">${fallback}</option><option value="true">On</option><option value="false">Off</option>
      </select>`;
    }
    case 'length':
      return `<div class="pg-field-row">
        <input class="pg-input" type="number" step="any" id="${id}" ${disabled} placeholder="${esc(spec.placeholder ?? '')}">
        <select class="pg-select unit-select" id="${id}-unit" aria-label="${esc(spec.label)} unit" ${disabled}>
          ${(spec.units ?? LENGTH_UNITS).map((u) => `<option value="${u}">${UNIT_LABELS[u] ?? u}</option>`).join('')}
        </select>
      </div>`;
    case 'checklist':
      return `<div class="checklist" id="${id}" role="group">
        ${spec.options
          .map(
            (o, i) =>
              `<label><input type="checkbox" value="${esc(o.value)}" id="${id}-${i}" ${disabled || (o.disabled ? 'disabled' : '')}> ${esc(o.label)}</label>`,
          )
          .join('')}
      </div>`;
    case 'json':
      return `<textarea class="pg-input mono json" id="${id}" rows="${spec.rows ?? 3}" ${disabled}
        spellcheck="false" placeholder="${esc(spec.placeholder ?? '')}"></textarea>`;
  }
}

function build(host: HTMLElement, m: Mounted): void {
  host.innerHTML = m.specs
    .map((spec, index) => {
      if (spec.type === 'heading') return `<div class="form-heading">${esc(spec.label)}</div>`;
      if (spec.type === 'note') return `<div class="form-note">${spec.html}</div>`;
      const id = fieldId(m, index);
      const labelFor = spec.type === 'checklist' ? '' : `for="${id}"`;
      return `<div class="field ${spec.wide ? 'wide' : ''}" data-index="${index}" data-key="${esc(pathKey(keyPath(spec.key)))}">
        <div class="field-label">
          <label ${labelFor} id="${id}-label">${esc(spec.label)}</label>
          <span class="marker" hidden></span>
          <button type="button" class="link reset" hidden></button>
        </div>
        ${controlHtml(spec, id, m)}
        <div class="field-issues" id="${id}-issues" role="status"></div>
        ${spec.help ? `<div class="help" id="${id}-help">${esc(spec.help)}</div>` : ''}
      </div>`;
    })
    .join('');
}

function isFocused(el: Element): boolean {
  return (el.getRootNode() as ShadowRoot | Document).activeElement === el;
}

function setValue(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  if (!isFocused(el) && el.value !== value) el.value = value;
}

function update(host: HTMLElement, m: Mounted): void {
  const { ctx } = m;
  m.specs.forEach((spec, index) => {
    if (spec.type === 'heading' || spec.type === 'note') return;
    const id = fieldId(m, index);
    const root = host.querySelector<HTMLElement>(`.field[data-index="${index}"]`);
    if (!root) return;
    const path = keyPath(spec.key);
    const value = getAt(ctx.values, path);
    const control = root.querySelector<HTMLInputElement>(`#${id}`);

    switch (spec.type) {
      case 'number':
      case 'text':
      case 'easing':
        if (control) setValue(control, value == null ? '' : String(value));
        break;
      case 'select':
        if (control) {
          const text = value == null ? '' : String(value);
          const select = control as unknown as HTMLSelectElement;
          if (text && ![...select.options].some((o) => o.value === text))
            select.add(new Option(`${text} (custom)`, text));
          setValue(select, text);
        }
        break;
      case 'bool':
        if (control) setValue(control, value == null ? '' : String(!!value));
        break;
      case 'length': {
        const unit = root.querySelector<HTMLSelectElement>(`#${id}-unit`)!;
        const length = parseLength(value);
        if (control) setValue(control, length ? String(length.value) : '');
        setValue(unit, length?.unit ?? unit.value);
        break;
      }
      case 'checklist': {
        const selected = new Set(
          Array.isArray(value) ? value.map(String) : value == null ? [] : [String(value)],
        );
        root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
          box.checked = selected.has(box.value);
        });
        break;
      }
      case 'json':
        if (control && !isFocused(control))
          control.value = value === undefined ? '' : JSON.stringify(value, null, 2);
        break;
    }

    const marker = ctx.markers?.[pathKey(path)];
    const markerEl = root.querySelector<HTMLElement>('.marker')!;
    const resetEl = root.querySelector<HTMLButtonElement>('.reset')!;
    markerEl.hidden = !marker;
    markerEl.textContent = marker?.text ?? '';
    markerEl.title = marker?.text ?? '';
    resetEl.hidden = !marker?.reset;
    resetEl.textContent = marker?.reset ?? '';
    root.classList.toggle('marked', !!marker);

    const issues = fieldIssues(ctx, path);
    const issuesEl = root.querySelector<HTMLElement>(`#${id}-issues`)!;
    issuesEl.innerHTML = issues
      .map(
        (issue) =>
          `<div class="issue ${issue.severity}" data-issue="${esc(pathKey(issue.path))}">${esc(issue.message)}</div>`,
      )
      .join('');
    const hasError = issues.some((issue) => issue.severity === 'error');
    root.classList.toggle('invalid', hasError);
    const described = [issues.length ? `${id}-issues` : '', spec.help ? `${id}-help` : '']
      .filter(Boolean)
      .join(' ');
    root.querySelectorAll('input, select, textarea').forEach((el) => {
      if (hasError) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
      if (described) el.setAttribute('aria-describedby', described);
      else el.removeAttribute('aria-describedby');
    });
  });
}

/** Issues reported at the field's location or below it, under any of the issue bases. */
export function fieldIssues(ctx: Pick<FormContext, 'issues' | 'issueBases'>, path: ConfigPath) {
  if (!ctx.issues?.length || !ctx.issueBases?.length) return [];
  return ctx.issues.filter((issue) =>
    ctx.issueBases!.some((base) => startsWith(issue.path, [...base, ...path])),
  );
}

/** Paths covered by the specs, for finding issues no field shows. */
export function specPaths(specs: FieldSpec[]): ConfigPath[] {
  return specs.filter((s) => s.key !== undefined).map((s) => keyPath(s.key as FieldKey));
}

export function parseLength(value: unknown): { value: number; unit: string } | null {
  if (value && typeof value === 'object' && 'value' in value) {
    const length = value as { value: unknown; unit?: unknown };
    return { value: Number(length.value), unit: String(length.unit ?? 'px') };
  }
  if (typeof value === 'number') return { value, unit: 'px' };
  if (typeof value === 'string') {
    const match = value.trim().match(/^(-?\d*\.?\d+)\s*(px|%|em|rem|vh|vw|vmin|vmax)?$/);
    if (match)
      return {
        value: Number(match[1]),
        unit: match[2] === '%' ? 'percentage' : (match[2] ?? 'px'),
      };
  }
  return null;
}

function readValue(spec: FieldSpec, field: HTMLElement, id: string, target: HTMLElement): unknown {
  const control = field.querySelector<HTMLInputElement>(`#${id}`);
  const raw = control?.value ?? '';
  switch (spec.type) {
    case 'number': {
      if (raw.trim() === '') return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    }
    case 'text':
    case 'easing':
      return raw.trim() === '' ? undefined : raw;
    case 'select':
      return raw === '' ? undefined : raw;
    case 'bool':
      return raw === '' ? undefined : raw === 'true';
    case 'length': {
      const unit = field.querySelector<HTMLSelectElement>(`#${id}-unit`)!.value;
      if (raw.trim() === '')
        return target.classList.contains('unit-select') ? NO_CHANGE : undefined;
      return { value: Number(raw), unit };
    }
    case 'checklist': {
      const values = [...field.querySelectorAll<HTMLInputElement>('input:checked')].map(
        (b) => b.value,
      );
      return values.length ? values : undefined;
    }
    case 'json': {
      if (raw.trim() === '') return undefined;
      try {
        control!.setCustomValidity('');
        return JSON.parse(raw);
      } catch (error) {
        control!.setCustomValidity((error as Error).message);
        control!.reportValidity();
        return NO_CHANGE;
      }
    }
    default:
      return NO_CHANGE;
  }
}

const NO_CHANGE = Symbol('no-change');

function bind(host: HTMLElement): void {
  host.addEventListener('change', (event) => {
    const m = mounted.get(host);
    const target = event.target as HTMLElement;
    const field = target.closest<HTMLElement>('.field');
    if (!m || !field || !host.contains(field)) return;
    event.stopPropagation();
    const index = Number(field.dataset.index);
    const spec = m.specs[index];
    if (!spec || spec.key === undefined) return;
    const value = readValue(spec, field, fieldId(m, index), target);
    if (value !== NO_CHANGE) m.ctx.onChange(keyPath(spec.key), value);
  });
  host.addEventListener('click', (event) => {
    const m = mounted.get(host);
    const button = (event.target as HTMLElement).closest<HTMLElement>('.reset');
    const field = button?.closest<HTMLElement>('.field');
    if (!m || !field) return;
    const spec = m.specs[Number(field.dataset.index)];
    if (spec?.key !== undefined) m.ctx.onReset?.(keyPath(spec.key));
  });
}

/**
 * Renders fields into `host`. When called again with the same fields, values, markers and issues
 * are updated in place, so focus, selection and open pickers survive store updates. When the
 * fields change (e.g. their help text), the form is rebuilt and the focused control keeps focus.
 */
export function mountForm(host: HTMLElement, specs: FieldSpec[], ctx: FormContext): void {
  const signature = signatureOf(specs, ctx.disabled);
  let m = mounted.get(host);
  if (!m) {
    m = { signature: '', specs, ctx, uid: `f${++uidCounter}` };
    mounted.set(host, m);
    bind(host);
  }
  m.specs = specs;
  m.ctx = ctx;
  let focus: FocusedControl | null = null;
  if (m.signature !== signature) {
    m.signature = signature;
    focus = focusedControl(host);
    build(host, m);
  }
  update(host, m);
  // After update(), which leaves a focused control's value alone.
  if (focus) restoreFocus(host, focus);
}

interface FocusedControl {
  key: string;
  /** A checklist box's value, or `unit` for a length's unit select. */
  part?: string;
}

/** The field control that has focus, so a rebuild (e.g. new help text) can give it back. */
function focusedControl(host: HTMLElement): FocusedControl | null {
  const active = (host.getRootNode() as ShadowRoot | Document).activeElement as HTMLInputElement;
  const field = active && host.contains(active) ? active.closest<HTMLElement>('.field') : null;
  if (!field?.dataset.key) return null;
  if (active.type === 'checkbox') return { key: field.dataset.key, part: active.value };
  return { key: field.dataset.key, part: active.id.endsWith('-unit') ? 'unit' : undefined };
}

function restoreFocus(host: HTMLElement, { key, part }: FocusedControl): void {
  const field = [...host.querySelectorAll<HTMLElement>('.field')].find(
    (f) => f.dataset.key === key,
  );
  const controls = [
    ...(field?.querySelectorAll<HTMLInputElement>('input, select, textarea') ?? []),
  ];
  const control =
    part === 'unit'
      ? controls.find((c) => c.id.endsWith('-unit'))
      : part
        ? controls.find((c) => c.type === 'checkbox' && c.value === part)
        : controls[0];
  control?.focus({ preventScroll: true });
}

/** Field and form styles shared by inspector editors. */
export const formStyles = /* css */ `
  .form { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pg-space-2) var(--pg-space-3); }
  .form.single { grid-template-columns: 1fr; }
  .form > .field.wide, .form > .form-heading, .form > .form-note { grid-column: 1 / -1; }
  .field { display: flex; flex-direction: column; gap: var(--pg-space-1); min-width: 0; }
  .field-label { display: flex; align-items: baseline; gap: var(--pg-space-1); min-height: 16px; min-width: 0; }
  .field-label .reset { margin-left: auto; white-space: nowrap; }
  .field-label label {
    flex: none;
    font-size: var(--pg-font-size-xs);
    font-weight: var(--pg-font-weight-medium);
    color: var(--pg-color-text-secondary);
  }
  .marker {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--pg-color-warning);
  }
  .field.marked .pg-input, .field.marked .pg-select { border-color: var(--pg-color-warning); }
  .field.invalid .pg-input, .field.invalid .pg-select { border-color: var(--pg-color-danger); }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--pg-color-accent);
    font-size: 11px;
    cursor: pointer;
    text-decoration: underline;
  }
  .pg-input-unit { position: relative; display: flex; align-items: center; }
  .pg-input-unit .unit {
    position: absolute;
    inset-inline-end: var(--pg-space-2);
    color: var(--pg-color-text-muted);
    font-size: var(--pg-font-size-xs);
    pointer-events: none;
  }
  .pg-input-unit .unit ~ input, .pg-input-unit input:has(+ .unit) { padding-inline-end: 28px; }
  .unit-select { width: 72px; flex: none; }
  .mono, .json { font-family: var(--pg-font-mono); font-size: var(--pg-font-size-xs); }
  textarea.pg-input { height: auto; padding: var(--pg-space-1) var(--pg-space-2); resize: vertical; }
  .checklist { display: flex; flex-wrap: wrap; gap: var(--pg-space-1) var(--pg-space-3); font-size: var(--pg-font-size-sm); }
  .checklist label { display: inline-flex; align-items: center; gap: var(--pg-space-1); }
  .help, .form-note { font-size: 11px; color: var(--pg-color-text-muted); }
  .form-heading {
    font-size: 11px;
    font-weight: var(--pg-font-weight-bold);
    color: var(--pg-color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-top: var(--pg-space-2);
  }
  .field-issues:empty { display: none; }
  .issue { font-size: 11px; line-height: 1.4; }
  .issue.error { color: var(--pg-color-danger); }
  .issue.warning { color: var(--pg-color-warning); }
  .issue.info { color: var(--pg-color-text-muted); }
`;
