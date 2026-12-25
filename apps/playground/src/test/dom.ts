import type { InteractConfig } from '@wix/interact';
import { store } from '../store/PlaygroundStore';
import { select, setConfig } from '../store/actions';
import type { ConfigPath } from '../model/paths';
import type { EditScope } from '../model/entities';

/** Inspector elements, for tests that mount them under jsdom. */
export async function importInspector(): Promise<void> {
  await import('../components/inspector/pg-interaction-editor');
  await import('../components/inspector/pg-effect-editor');
  await import('../components/inspector/pg-sequence-editor');
  await import('../components/inspector/pg-trigger-editor');
  await import('../components/inspector/pg-time-effect-editor');
  await import('../components/inspector/pg-scrub-effect-editor');
  await import('../components/inspector/pg-transition-effect-editor');
  await import('../components/inspector/pg-named-effect-picker');
  await import('../components/inspector/pg-keyframe-editor');
  await import('../components/inspector/pg-plugin-editor');
  await import('../components/inspector/pg-policy-editor');
  await import('../components/inspector/pg-condition-editor');
}

const mounted: HTMLElement[] = [];

/** Removes everything `mount()` and `open()` added. Call from `afterEach`. */
export function unmountAll(): void {
  mounted.splice(0).forEach((el) => el.remove());
}

/** Adds `<pg-{tag}>` to the document; it reads the shared store. */
export function mount(tag: string): HTMLElement {
  const el = document.body.appendChild(document.createElement(`pg-${tag}`));
  mounted.push(el);
  return el;
}

/** Loads `config` into the shared store, selects `path` and mounts the editor for it. */
export function open(
  tag: string,
  config: unknown,
  path: ConfigPath,
  via?: ConfigPath,
  scope?: EditScope,
): HTMLElement {
  store.dispatch(setConfig(config as InteractConfig));
  store.dispatch(select({ path, via, scope }));
  return mount(tag);
}

/** Every element under `root`, through nested shadow roots. */
export function deepAll(root: ParentNode, selector: string): Element[] {
  const found = [...root.querySelectorAll(selector)];
  for (const el of root.querySelectorAll('*'))
    if (el.shadowRoot) found.push(...deepAll(el.shadowRoot, selector));
  return found;
}

/** Top-level config keys that a field in this form writes, relative to its own base. */
export function fieldKeys(root: ParentNode, within = ''): Set<string> {
  const scope = within ? deepAll(root, within) : [root];
  const keys = scope.flatMap((el) =>
    deepAll(el instanceof Element && el.shadowRoot ? el.shadowRoot : el, '[data-key]').map(
      (field) => (field as HTMLElement).dataset.key!.split('.')[0],
    ),
  );
  return new Set(keys);
}

/** The inspector groups an editor shows, in order. */
export function groups(el: HTMLElement): string[] {
  return [...el.shadowRoot!.querySelectorAll<HTMLElement>('details[data-section]')].map(
    (d) => d.dataset.section!,
  );
}

/** Sets a control's value and fires `change`, as a person editing it would. */
export function change(control: Element, value: string | boolean): void {
  const input = control as HTMLInputElement;
  if (typeof value === 'boolean') input.checked = value;
  else input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** The control of the form field keyed `key` (e.g. `rangeEnd.offset`), anywhere under `root`. */
export function control(root: ParentNode, key: string): HTMLInputElement {
  const [field] = deepAll(root, `.field[data-key="${key}"]`);
  if (!field) throw new Error(`No field ${key}`);
  return field.querySelector<HTMLInputElement>('input, select, textarea')!;
}
