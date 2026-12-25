// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const { LearnApp } = await import('./components/app/learn-app');
const { store } = await import('./store/LearnStore');

function mountApp(): HTMLElement {
  return document.body.appendChild(document.createElement('learn-app'));
}

function lesson(): HTMLElement {
  return document.querySelector('learn-lesson')!;
}

function click(selector: string): void {
  document.querySelector<HTMLElement>(selector)!.click();
}

function choose(selector: string, value: string): void {
  const select = document.querySelector<HTMLSelectElement>(selector)!;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function phrase(control: string): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(`.learn-phrase[data-control="${control}"]`)!;
}

beforeEach(() => {
  store.reset();
  store.setJsonMode('field');
  store.toggleCode(true);
  store.setReducedMotion(false);
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('learn-app', () => {
  it('is registered under the learn- prefix', () => {
    expect(customElements.get('learn-app')).toBe(LearnApp);
  });

  it('renders its shell once, however often it is connected', () => {
    const app = mountApp();
    app.remove();
    document.body.appendChild(app);
    expect(app.querySelectorAll('h1')).toHaveLength(1);
    expect(app.querySelectorAll('learn-stage')).toHaveLength(1);
    expect(app.querySelector('h1')!.textContent).toBe(
      'Learn Interact: Zoom a product photo on hover',
    );
  });

  it('opens on the card scene with its instruction and its sentence', () => {
    mountApp();
    expect(document.querySelector('.learn-instruction')!.textContent).toBe(
      'Hover over the card to zoom its image.',
    );
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'When I hover over Card, scale Image to 108%, and 1 more effect',
    );
    const stage = document.querySelector('learn-stage')!.shadowRoot!;
    expect(stage.querySelector('interact-element[data-interact-key="card"]')).not.toBeNull();
  });

  it('keeps Replay, Full screen and Code outside the scene', () => {
    mountApp();
    const stage = document.querySelector('learn-stage')!.shadowRoot!;
    const scene = stage.querySelector('.stage-content')!;
    for (const id of ['replay', 'fullscreen', 'code']) {
      const button = stage.getElementById(id)!;
      expect(button.getAttribute('aria-label')).toBeTruthy();
      expect(scene.contains(button)).toBe(false);
    }
  });
});

describe('the card lesson', () => {
  it('renders only the current step, so the others stay out of the tab order', () => {
    mountApp();
    expect(lesson().querySelectorAll('.learn-step')).toHaveLength(1);
    expect(lesson().querySelector('[aria-current="step"]')!.textContent).toContain('Trigger');
    expect(lesson().querySelector('#trigger-event')).not.toBeNull();
    expect(lesson().querySelector('#target-element')).toBeNull();
  });

  it('opens the control behind a phrase and focuses it', () => {
    mountApp();
    phrase('target-element').click();
    expect(store.getState().draft.step).toBe('target');
    expect(document.activeElement?.id).toBe('target-element');
    phrase('scale').click();
    expect(store.getState().draft.step).toBe('effect');
    expect(document.activeElement?.id).toBe('scale');
    expect(document.querySelector<HTMLInputElement>('#scale')!.value).toBe('108');
  });

  it('moves the zoom to the title, in the sentence, the stage outline and the JSON', () => {
    mountApp();
    click('#learn-next');
    const stage = document.querySelector('learn-stage')!.shadowRoot!;
    expect(stage.querySelector('[data-learn-mark="target"]')!.className).toBe('media');

    click('#suggested-target');
    expect(document.querySelector('.learn-sentence')!.textContent).toContain('scale Title to');
    expect(stage.querySelector('[data-learn-mark="target"]')!.className).toBe('card-title');
    expect(document.querySelector('#learn-json-caption')!.textContent).toBe(
      'Last change: interactions[0].effects[0].key',
    );
    const changed = [...document.querySelectorAll('learn-json .json-changed')]
      .map((el) => el.textContent)
      .join('');
    expect(changed).toBe('"key": "card-title"');
    expect(document.querySelector('.learn-try')!.textContent).toContain('the title grows');

    choose('#target-element', 'card-photo');
    expect(document.querySelector('.learn-sentence')!.textContent).toContain('scale Image to');
  });

  it('keeps edits through Back, Next and the step indicator', () => {
    mountApp();
    click('#learn-next');
    choose('#target-element', 'card-title');
    click('#learn-next');
    const scale = document.querySelector<HTMLInputElement>('#scale')!;
    scale.value = '120';
    scale.dispatchEvent(new Event('change', { bubbles: true }));
    click('#learn-back');
    click('#learn-back');
    click('[data-goto="effect"]');
    expect(document.querySelector<HTMLInputElement>('#scale')!.value).toBe('120');
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'When I hover over Card, scale Title to 120%, and 1 more effect',
    );
  });

  it('lets every step be reached without the gesture and announces it', () => {
    mountApp();
    for (const step of ['Target', 'Effect', 'Test & export']) {
      click('#learn-next');
      expect(document.querySelector('#learn-step-announcer')!.textContent).toContain(step);
      expect(document.activeElement?.id).toBe('learn-step-title');
    }
    expect(document.querySelector<HTMLElement>('#learn-next')!.hidden).toBe(true);
  });

  it('compares reduced motion on the test step', () => {
    mountApp();
    click('[data-goto="test"]');
    const box = document.querySelector<HTMLInputElement>('#reduced-motion')!;
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(store.getState().forceReducedMotion).toBe(true);
    expect(lesson().textContent).toContain('collapse');
  });

  it('asks before starting blank, then offers to add an interaction', () => {
    mountApp();
    click('#start-blank');
    expect(store.getState().draft.config.interactions).toHaveLength(1);
    click('#confirm-no');
    expect(store.getState().draft.config.interactions).toHaveLength(1);
    click('#start-blank');
    click('#confirm-yes');
    expect(store.getState().draft.config).toEqual({ interactions: [] });
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'No interaction yet. Add one to start.',
    );
    phrase('add-interaction').click();
    click('#add-interaction');
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'When I hover over Card, scale Image to 105%',
    );
  });

  it('adds another interaction and lets the learner switch between them', () => {
    mountApp();
    click('#add-another');
    expect(store.getState().draft.focus.interaction).toBe(1);
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'When I hover over Card, scale Title to 105%',
    );
    choose('#interaction-select', '0');
    expect(document.querySelector('.learn-sentence')!.textContent).toContain('scale Image to 108%');
  });

  it('links Choose another example to the playground gallery', () => {
    mountApp();
    expect(document.querySelector<HTMLAnchorElement>('#choose-example')!.getAttribute('href')).toBe(
      '../playground/#/',
    );
  });
});

describe('the JSON panel', () => {
  it('edits the same draft and keeps invalid text without touching the preview', async () => {
    vi.useFakeTimers();
    try {
      mountApp();
      click('#edit-json');
      const editor = document.querySelector<HTMLTextAreaElement>('#json-editor')!;
      expect(editor.hidden).toBe(false);
      expect(document.activeElement).toBe(editor);
      const before = store.getState().draft.config;

      editor.value = '{ "interactions": [';
      editor.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(500);
      expect(store.getState().draft.config).toBe(before);
      expect(document.querySelector('#learn-json-status')!.textContent).toContain('Not valid JSON');
      expect(editor.value).toBe('{ "interactions": [');

      const next = structuredClone(before);
      next.interactions[0].trigger = 'click';
      editor.value = JSON.stringify(next);
      editor.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(500);
      expect(store.getState().draft.config.interactions[0].trigger).toBe('click');
      expect(editor.value).toBe(JSON.stringify(next));
      expect(document.querySelector('.learn-sentence')!.textContent).toContain('When I click Card');

      click('#json-mode-field');
      expect(editor.hidden).toBe(true);
      expect(store.getState().draft.config.interactions[0].trigger).toBe('click');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers to discard JSON that does not validate', () => {
    store.setJsonText('{ oops');
    mountApp();
    expect(document.querySelector('#learn-json-status')!.textContent).toContain('not applied');
    click('#json-mode-edit');
    expect(document.querySelector('#learn-json-status')!.textContent).toContain('Not valid JSON');
    click('#json-discard');
    expect(store.getState().draft.jsonText).toBeUndefined();
    expect(document.querySelector<HTMLTextAreaElement>('#json-editor')!.value).toBe(
      JSON.stringify(store.getState().draft.config, null, 2),
    );
  });

  it('comes after the lesson and before the ways on from it', () => {
    mountApp();
    const order = [...document.querySelectorAll('learn-lesson, learn-json, learn-actions')].map(
      (el) => el.localName,
    );
    expect(order).toEqual(['learn-lesson', 'learn-json', 'learn-actions']);
  });

  it('hides and shows with Code', () => {
    mountApp();
    const json = document.querySelector<HTMLElement>('learn-json')!;
    const code = document.querySelector('learn-stage')!.shadowRoot!.getElementById('code')!;
    code.click();
    expect(json.hidden).toBe(true);
    expect(code.getAttribute('aria-expanded')).toBe('false');
    code.click();
    expect(json.hidden).toBe(false);
  });
});
