// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { everyField } from '../../playground/src/test/everyField';

// The preview runs Interact, which needs a real browser; these tests check the lesson around it.
const runs = vi.hoisted(() => [] as unknown[]);
vi.mock('./preview/Preview', () => ({
  Preview: class {
    run(config: unknown) {
      runs.push(config);
    }
    stop() {}
  },
}));

await import('./components/app/learn-app');
const { store } = await import('./store/LearnStore');
const { STEPS } = await import('./lessons');
const { effectSlots, plainConfig } = await import('./model/draft');
const { getAt } = await import('./model/paths');
const { readField, readPath } = await import('./components/lesson/fields');

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function mountApp(): HTMLElement {
  return document.body.appendChild(document.createElement('learn-app'));
}

function click(selector: string): void {
  document.querySelector<HTMLElement>(selector)!.click();
}

function config(): InteractConfig {
  return store.getState().draft.config;
}

function typeJson(text: string): void {
  const editor = document.querySelector<HTMLTextAreaElement>('#json-editor')!;
  editor.value = text;
  editor.dispatchEvent(new Event('input'));
  editor.dispatchEvent(new Event('blur'));
}

/** Opens every expandable section the step shows, as clicks on their summaries would. */
function openAll(): void {
  for (const details of document.querySelectorAll<HTMLDetailsElement>('details[data-section]')) {
    if (details.open) continue;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
  }
}

/** The name a screen reader gives a control, or '' when it has none. */
function accessibleName(control: Control): string {
  const labelledBy = control.getAttribute('aria-labelledby');
  if (labelledBy)
    return labelledBy
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
  if (control.getAttribute('aria-label')) return control.getAttribute('aria-label')!;
  const byFor = control.id
    ? [...document.querySelectorAll('label[for]')].find((l) => l.getAttribute('for') === control.id)
    : null;
  return (byFor ?? control.closest('label'))?.textContent?.trim() ?? '';
}

beforeEach(() => {
  history.replaceState(null, '', '#/card');
  store.openLesson('card');
  store.reset();
  store.setJsonMode('field');
  store.toggleCode(true);
  store.setReducedMotion(false);
  store.setPicking(null);
  runs.length = 0;
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('JSON problems in the lesson', () => {
  const brokenDuration = () => {
    const broken = structuredClone(config()) as InteractConfig;
    (broken.effects!['photo-zoom'] as { duration?: unknown }).duration = -5;
    return JSON.stringify(broken, null, 2);
  };

  it('sends each problem to the step and control that teach its field', () => {
    mountApp();
    store.setJsonMode('edit');
    const before = config();
    typeJson(brokenDuration());
    expect(config()).toBe(before);

    const go = document.querySelector<HTMLButtonElement>('#learn-json-status [data-issue]')!;
    expect(go.textContent).toBe('Go to Effect');
    go.click();
    expect(store.getState().draft.step).toBe('effect');
    expect(document.activeElement?.id).toBe('duration');
    // The JSON stays open with the learner's text, to fix after looking.
    expect(store.getState().jsonMode).toBe('edit');
    expect(document.querySelector<HTMLTextAreaElement>('#json-editor')!.value).toContain('-5');
  });

  it('marks the step in the indicator and says on that step what the JSON wants', () => {
    mountApp();
    store.setJsonMode('edit');
    typeJson(brokenDuration());
    const marked = [...document.querySelectorAll('.learn-step-button')]
      .filter((b) => b.querySelector('.learn-step-issue'))
      .map((b) => (b as HTMLElement).dataset.goto);
    expect(marked).toEqual(['effect']);
    expect(document.querySelector('[data-goto="effect"]')!.textContent).toContain(
      'has a JSON error',
    );
    // Not on the Trigger step, where the problem is not.
    expect(document.querySelector('#json-issue-note')).toBeNull();

    click('[data-goto="effect"]');
    const note = document.querySelector('#json-issue-note')!;
    expect(note.textContent).toContain('effects["photo-zoom"]');
    click('#json-issue-edit');
    expect(document.activeElement?.id).toBe('json-editor');

    // Fixing the JSON clears every mark.
    typeJson(JSON.stringify(config(), null, 2));
    expect(document.querySelector('.learn-step-issue')).toBeNull();
    expect(document.querySelector('#json-issue-note')).toBeNull();
  });

  it('opens a closed section to reach a control inside it', () => {
    mountApp();
    store.setJsonMode('edit');
    const broken = structuredClone(config()) as InteractConfig & Record<string, unknown>;
    (broken.interactions[0] as { reducedMotionPolicy?: unknown }).reducedMotionPolicy = 5;
    typeJson(JSON.stringify(broken));
    expect(document.querySelector<HTMLDetailsElement>('[data-section="policy"]')).toBeNull();
    click('#learn-json-status [data-issue]');
    expect(store.getState().draft.step).toBe('effect');
    const focused = document.activeElement as HTMLElement;
    expect(focused.id).toBe('policy-interaction');
    expect(focused.closest<HTMLDetailsElement>('details[data-section]')!.open).toBe(true);
    // It stays open through the next render, as one the learner opened would.
    store.goTo('test');
    store.goTo('effect');
    expect(document.querySelector<HTMLDetailsElement>('[data-section="policy"]')!.open).toBe(true);
  });

  it('lists problems with no step, such as text that is not JSON, without a link', () => {
    mountApp();
    store.setJsonMode('edit');
    typeJson('{ "interactions": [');
    const status = document.querySelector('#learn-json-status')!;
    expect(status.textContent).toMatch(/Not valid JSON/);
    expect(status.querySelector('[data-issue]')).toBeNull();
    expect(document.querySelector('.learn-step-issue')).toBeNull();
  });
});

describe('Import JSON', () => {
  type Actions = HTMLElement & { importText(text: string): void };
  const actions = () => document.querySelector<Actions>('learn-actions')!;

  it('sits with Edit JSON among the ways on', () => {
    mountApp();
    const ids = [...document.querySelectorAll('.learn-actions > *')].map((el) => el.id);
    expect(ids.indexOf('import-json')).toBe(ids.indexOf('edit-json') + 1);
  });

  it('replaces the draft with a valid config, as one undo step, and plays it', async () => {
    mountApp();
    const before = plainConfig(config());
    const imported = structuredClone(everyField) as InteractConfig;
    actions().importText(JSON.stringify(imported));
    expect(plainConfig(config())).toEqual(imported);
    expect(document.querySelector('#learn-actions-status')!.textContent).toMatch(/Imported/);
    expect(document.activeElement?.id).toBe('learn-step-title');
    await new Promise((r) => setTimeout(r, 150));
    expect(runs.at(-1)).toEqual(config());
    click('#undo');
    expect(plainConfig(config())).toEqual(before);
  });

  it('opens a config that does not validate in Edit JSON and keeps the preview', async () => {
    mountApp();
    await new Promise((r) => setTimeout(r, 150));
    runs.length = 0;
    const before = config();
    actions().importText('{ "interactions": [{ "key": "card", "trigger": "hovr" }] }');
    expect(config()).toBe(before);
    expect(store.getState().jsonMode).toBe('edit');
    expect(document.activeElement?.id).toBe('json-editor');
    expect(document.querySelector('#learn-json-status')!.textContent).toContain('trigger');
    expect(document.querySelector('[data-issue]')!.textContent).toBe('Go to Trigger');
    await new Promise((r) => setTimeout(r, 150));
    expect(runs).toEqual([]);
  });
});

/**
 * The controls the guided steps offer, gathered over a config that sets every field Interact
 * accepts: every interaction, every effect slot, every step, every section open.
 */
function gatherControls() {
  const found = new Map<string, { control: Control; step: string; focus: string; name: string }>();
  const { draft } = store.getState();
  draft.config.interactions.forEach((_, interaction) => {
    const slots = effectSlots(draft.config, interaction);
    for (const slot of slots.length ? slots : [{ interaction, effect: 0 }]) {
      store.setFocus(slot);
      for (const step of STEPS) {
        store.goTo(step);
        openAll();
        // A section opened on this render shows its controls on the next one.
        store.goTo(step === 'test' ? 'trigger' : 'test');
        store.goTo(step);
        for (const control of document.querySelectorAll<Control>(
          'learn-lesson input, learn-lesson select, learn-lesson textarea',
        )) {
          const key = control.dataset.path ? `${control.id} ${control.dataset.path}` : control.id;
          if (!found.has(key))
            found.set(key, {
              control,
              step,
              focus: JSON.stringify(slot),
              // Read while the control is on the page, with its label.
              name: accessibleName(control),
            });
        }
      }
    }
  });
  return found;
}

describe('control coverage', () => {
  /**
   * The options the lessons teach (plan section 6), by the control that edits each. Everything
   * else is edited in the JSON, as the playground's inspector covers every field.
   */
  const TAUGHT: Record<string, string[]> = {
    trigger: [
      'trigger-event',
      'trigger-source',
      'param-threshold',
      'param-inset',
      'param-hit-area',
      'param-axis',
      'param-effect-id',
    ],
    targeting: [
      'target-element',
      'target-key',
      'target-selector',
      'target-listContainer',
      'target-listItemSelector',
      'source-key',
      'source-selector',
    ],
    splitText: ['split-type', 'split-container', 'split-aria', 'split-nested', 'split-glue'],
    timing: ['duration', 'easing', 'delay', 'iterations', 'alternate', 'fill', 'trigger-type'],
    scrub: ['range-start-name', 'range-start-offset', 'range-end-name', 'range-end-offset'],
    pointer: ['smooth-duration', 'smooth-easing', 'centered'],
    keyframes: ['keyframes-name', 'kf-new-prop', 'kf-new-from', 'kf-new-to'],
    presets: ['motion-preset', 'preset-type'],
    states: ['state-action', 'format-transition', 'format-properties', 'style-new-name'],
    sequences: ['sequence-offset', 'sequence-delay', 'sequence-offset-easing'],
    conditions: ['condition-new-name', 'condition-new-type', 'condition-new-predicate'],
    reducedMotion: ['policy-interaction', 'policy-effect', 'reduced-motion'],
  };

  it('offers a labelled control for every option the lessons teach', { timeout: 30_000 }, () => {
    mountApp();
    store.setJsonText(JSON.stringify(everyField));
    const found = gatherControls();
    // everyField splits into two types at once, which only the JSON edits; the text lesson
    // splits into one.
    store.openLesson('hero-section');
    for (const [key, value] of gatherControls()) if (!found.has(key)) found.set(key, value);
    const ids = new Set([...found.values()].map(({ control }) => control.id));
    const missing = Object.entries(TAUGHT).flatMap(([group, wanted]) =>
      wanted.filter((id) => !ids.has(id)).map((id) => `${group}: ${id}`),
    );
    expect(missing).toEqual([]);

    const unnamed = [...found.values()]
      .filter(({ name }) => !name)
      .map(({ control, step }) => `${step}: ${control.id || control.outerHTML.slice(0, 60)}`);
    expect(unnamed).toEqual([]);
  });

  it('writes the field each control names, or says why not', { timeout: 60_000 }, () => {
    mountApp();
    store.setJsonText(JSON.stringify(everyField));
    const found = gatherControls();
    const dead: string[] = [];
    const tried = new Set<string>();
    let refusals = 0;
    let at = '';
    const entries = [...found.values()].sort((x, y) =>
      `${x.focus} ${x.step}`.localeCompare(`${y.focus} ${y.step}`),
    );
    for (const { control, step, focus } of entries) {
      const path = readPath(control);
      if (!path || control instanceof HTMLTextAreaElement) continue;
      const options =
        control instanceof HTMLSelectElement ? [...control.options].map((o) => o.value) : [];
      const next =
        control instanceof HTMLSelectElement
          ? options.find((v) => v && v !== control.value)
          : control.type === 'number'
            ? String(Number(control.value || 0) + 1)
            : undefined;
      if (next === undefined) continue;
      // Sections stay open once opened, so only a new place needs the walk there.
      if (at !== `${focus} ${step}`) {
        at = `${focus} ${step}`;
        store.setFocus(JSON.parse(focus));
        store.goTo(step as (typeof STEPS)[number]);
        openAll();
        store.goTo(step === 'test' ? 'trigger' : 'test');
        store.goTo(step as (typeof STEPS)[number]);
      }
      const live = [...document.querySelectorAll<Control>('learn-lesson [data-path]')].find(
        (el) => el.id === control.id && el.dataset.path === control.dataset.path,
      );
      if (!live) continue;
      live.value = next;
      const read = readField(live as HTMLInputElement);
      live.dispatchEvent(new Event('change', { bubbles: true }));
      tried.add(live.id);
      const applied =
        read.ok && JSON.stringify(getAt(config(), path)) === JSON.stringify(read.value);
      const refused = !!document.querySelector('#edit-error');
      if (refused && !applied) refusals += 1;
      if (!applied && !refused) dead.push(`${step} ${live.id} → ${path.join('.')}`);
      if (applied) store.undo();
    }
    expect(dead).toEqual([]);
    // Every option the steps write through `data-path`, from SplitText to pointer smoothing.
    expect(tried.size).toBeGreaterThan(35);
    expect(refusals).toBe(0);
    expect(plainConfig(config())).toEqual(everyField);
  });
});
