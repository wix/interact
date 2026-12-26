// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The preview runs Interact, which needs a real browser; these tests check the lesson around it.
const runs = vi.hoisted(() => [] as unknown[]);
const runOptions = vi.hoisted(() => [] as { allowA11yTriggers?: boolean }[]);
const stops = vi.hoisted(() => ({ count: 0 }));
vi.mock('./preview/Preview', () => ({
  Preview: class {
    run(config: unknown, options: { allowA11yTriggers?: boolean }) {
      runs.push(config);
      runOptions.push(options);
    }
    stop() {
      stops.count += 1;
    }
  },
}));

const { LearnApp } = await import('./components/app/learn-app');
const { store } = await import('./store/LearnStore');
const { setTarget } = await import('./model/draft');
const { getComponent } = await import('@wix/interact-scenes');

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
  history.replaceState(null, '', '#/card');
  store.openLesson('card');
  store.reset();
  store.setJsonMode('field');
  store.toggleCode(true);
  store.setReducedMotion(false);
  store.setPicking(null);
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
    expect(document.querySelector('#learn-step-announcer')!.textContent).toBe(
      'Step 2 of 4: Target. Which element changes?',
    );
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

    click('#exercise-source-target');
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

describe('the shell', () => {
  it('skips to the current question without changing the URL', () => {
    mountApp();
    const skip = document.querySelector<HTMLAnchorElement>('.learn-skip')!;
    expect(skip.compareDocumentPosition(document.querySelector('learn-stage')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    skip.click();
    expect(document.activeElement?.id).toBe('learn-step-title');
    expect(location.hash).toBe('#/card');
  });

  it('lets the keyboard scroll the example and names it', () => {
    mountApp();
    const viewport = document
      .querySelector('learn-stage')!
      .shadowRoot!.querySelector<HTMLElement>('.viewport')!;
    expect(viewport.tabIndex).toBe(0);
    expect(viewport.getAttribute('aria-label')).toBe('Live example');
  });

  it('keeps every step name for screen readers in the compact indicator', () => {
    mountApp();
    const names = [...document.querySelectorAll('.learn-step-button')].map(
      (b) => b.querySelector('.learn-step-label')?.textContent,
    );
    expect(names).toEqual(['Trigger', 'Target', 'Effect', 'Test & export']);
  });
});

describe('picking on the preview', () => {
  function stage(): ShadowRoot {
    return document.querySelector('learn-stage')!.shadowRoot!;
  }

  function scene(selector: string): HTMLElement {
    return stage().querySelector<HTMLElement>(selector)!;
  }

  function marked(state: string): string[] {
    return [...stage().querySelectorAll(`[data-learn-pick="${state}"]`)].map((el) => el.className);
  }

  it('picks the target with a click, then plays the result', () => {
    mountApp();
    click('[data-goto="target"]');
    const pick = document.querySelector<HTMLButtonElement>('#pick')!;
    expect(pick.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('#target-element')!.getAttribute('aria-describedby')).toBe(
      'target-match pick-hint',
    );
    expect(document.querySelector('#target-match')!.textContent).toBe(
      'Matches 1 element in this example.',
    );

    const stopped = stops.count;
    pick.click();
    expect(store.getState().picking).toBe('target');
    expect(stops.count).toBeGreaterThan(stopped);
    expect(document.querySelector('#pick')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement?.id).toBe('pick');
    expect(document.querySelector('#learn-step-announcer')!.textContent).toContain(
      'Picking the target',
    );
    expect(stage().querySelector('.stage-content')!.classList.contains('picking')).toBe(true);
    expect(marked('current')).toEqual(['media']);
    expect(marked('candidate')).toContain('card-title');
    // The step's own outline gives way to Pick's.
    expect(stage().querySelector('[data-learn-mark]')).toBeNull();

    scene('.card-title').dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    expect(marked('hover')).toEqual(['card-title']);

    const ran = runs.length;
    scene('.card-title').click();
    expect(store.getState().picking).toBeNull();
    expect(store.getState().draft.config.interactions[0].effects![0]).toMatchObject({
      key: 'card-title',
    });
    expect(document.querySelector('#learn-json-caption')!.textContent).toBe(
      'Last change: interactions[0].effects[0].key',
    );
    expect(runs.length).toBeGreaterThan(ran);
    expect(JSON.stringify(runs.at(-1))).toContain('"key":"card-title"');
    expect(document.activeElement?.id).toBe('target-element');
    expect(stage().querySelector('[data-learn-pick]')).toBeNull();
    expect(stage().querySelector('[data-learn-mark="target"]')!.className).toBe('card-title');
  });

  it('picks the innermost candidate, so the photo wins over its frame', () => {
    store.apply(
      setTarget(store.getState().draft.config, { interaction: 0, effect: 0 }, 'card', 'card-title'),
    );
    mountApp();
    click('[data-goto="target"]');
    click('#pick');
    scene('img.media').click();
    expect(store.getState().draft.config.interactions[0].effects![0]).toMatchObject({
      key: 'card-image',
      selector: '.media',
    });
  });

  it('offers only the lesson sources on the Trigger step', () => {
    mountApp();
    click('#pick');
    expect(store.getState().picking).toBe('source');
    expect(scene('.card-price').hasAttribute('data-learn-pick')).toBe(false);
    expect(scene('.card-title').getAttribute('data-learn-pick')).toBe('candidate');
    scene('.card-title').click();
    expect(store.getState().draft.config.interactions[0].key).toBe('card-title');
    expect(document.activeElement?.id).toBe('trigger-source');
  });

  it('ignores clicks that land on nothing it can pick', () => {
    mountApp();
    click('[data-goto="target"]');
    click('#pick');
    const before = store.getState().draft.config;
    stage().querySelector<HTMLElement>('.stage-content')!.click();
    expect(store.getState().draft.config).toBe(before);
    expect(store.getState().picking).toBe('target');
  });

  it('keeps the preview paused while the list changes during Pick', async () => {
    mountApp();
    click('[data-goto="target"]');
    click('#pick');
    const ran = runs.length;
    choose('#target-element', 'card-cta');
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(runs.length).toBe(ran);
    expect(store.getState().picking).toBe('target');
    expect(marked('current')).toEqual(['card-cta']);
  });

  it('stops with Escape, with the button, on another step and on Replay', () => {
    mountApp();
    click('[data-goto="target"]');
    click('#pick');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(store.getState().picking).toBeNull();
    expect(document.querySelector('#learn-step-announcer')!.textContent).toBe('Stopped picking.');

    click('#pick');
    click('#pick');
    expect(store.getState().picking).toBeNull();

    click('#pick');
    click('#learn-next');
    expect(store.getState().picking).toBeNull();
    expect(document.querySelector('#pick')).toBeNull();

    click('[data-goto="target"]');
    click('#pick');
    stage().getElementById('replay')!.click();
    expect(store.getState().picking).toBeNull();

    click('#pick');
    const bar = stage().querySelector<HTMLElement>('.pick-bar')!;
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toContain('Picking the target');
    stage().getElementById('stop-pick')!.click();
    expect(store.getState().picking).toBeNull();
    expect(bar.hidden).toBe(true);
  });

  it('is not offered on the Effect and Test steps', () => {
    mountApp();
    for (const step of ['effect', 'test']) {
      click(`[data-goto="${step}"]`);
      expect(document.querySelector('#pick')).toBeNull();
    }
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

/** jsdom follows fragment links some tasks later; wait for the hashchange inside the test that made it. */
const navigated = () =>
  new Promise((resolve) => {
    window.addEventListener('hashchange', resolve, { once: true });
    setTimeout(resolve, 1000);
  });

describe('the lesson index', () => {
  it('lists every lesson in its pair and opens one from its link', async () => {
    mountApp();
    const links = [...document.querySelectorAll<HTMLAnchorElement>('learn-lessons a[data-lesson]')];
    expect(links).toHaveLength(8);
    expect(
      [...document.querySelectorAll('.learn-lessons-group')].map((h) => h.textContent),
    ).toEqual(['Card and navigation', 'Header and carousel', 'List and grid', 'Hero and figure']);
    expect(document.querySelector('learn-lessons summary')!.textContent).toBe('Lessons · 1 of 8');
    expect(
      document.querySelector('learn-lessons [aria-current="page"]')!.getAttribute('href'),
    ).toBe('#/card');

    links.find((a) => a.dataset.lesson === 'figure')!.click();
    await navigated();
    expect(document.querySelector('h1')!.textContent).toBe(
      'Learn Interact: Drift a photo as the page scrolls',
    );
    expect(location.hash).toBe('#/figure');
    expect(document.querySelector('learn-lessons summary')!.textContent).toBe('Lessons · 8 of 8');
    expect(document.querySelector('learn-stage')!.classList.contains('scroll-mode')).toBe(true);
  });

  it('opens the lesson a link names, and follows the address as it changes', async () => {
    history.replaceState(null, '', '#/header');
    mountApp();
    expect(store.getState().lessonId).toBe('header');
    expect(document.querySelector('.learn-sentence')!.textContent).toBe(
      'When I click Menu button, animate Menu panel with panel-unfold, 40 ms apart, and 1 more effect',
    );
    location.hash = '#/nav-menu';
    await navigated();
    expect(store.getState().lessonId).toBe('nav-menu');
  });

  it('offers the next lesson at the end of each one', async () => {
    mountApp();
    click('[data-goto="test"]');
    click('.learn-next-lesson a');
    await navigated();
    expect(location.hash).toBe('#/nav-menu');
    expect(store.getState().lessonId).toBe('nav-menu');
  });
});

describe('lesson exercises', () => {
  it('switches the menu to activate, says what to look for and puts it back', () => {
    history.replaceState(null, '', '#/header');
    mountApp();
    click('#exercise-click-activate');
    expect(document.querySelector('.learn-sentence')!.textContent).toMatch(/^When I activate Menu/);
    expect(document.querySelector('#learn-step-announcer')!.textContent).toMatch(
      /^Tab to Menu and press Enter/,
    );
    expect(document.activeElement!.id).toBe('exercise-click-activate');
    expect(document.activeElement!.textContent).toBe('Back to click');
    expect(document.querySelector('#learn-json-caption')!.textContent).toBe(
      'Last change: interactions[0].trigger',
    );
    click('#exercise-click-activate');
    expect(store.getState().draft.config).toEqual(getComponent('header')!.starter);
    store.openLesson('card');
  });

  it('says when the draft no longer has what an exercise changes', () => {
    mountApp();
    store.apply(
      setTarget(store.getState().draft.config, store.getState().draft.focus, 'card', 'card-cta'),
    );
    click('[data-goto="target"]');
    expect(document.querySelector('#exercise-source-target')).toBeNull();
    expect(document.querySelector('.learn-try')!.textContent).toContain(
      'Reset the lesson to try it',
    );
  });

  it('reports an address the example does not have, without changing it', () => {
    mountApp();
    const config = structuredClone(store.getState().draft.config);
    config.interactions[0].key = 'not-in-this-example';
    store.setJsonText(JSON.stringify(config));
    click('[data-goto="trigger"]');
    expect(document.querySelector('#source-match')!.textContent).toMatch(
      /^Matches nothing in this example/,
    );
    expect(store.getState().draft.config.interactions[0].key).toBe('not-in-this-example');
  });

  it('simulates allowA11yTriggers: false in the preview only', async () => {
    mountApp();
    click('[data-goto="test"]');
    const box = document.querySelector<HTMLInputElement>('#a11y-off')!;
    box.click();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(runOptions.at(-1)).toMatchObject({ allowA11yTriggers: false });
    expect(JSON.stringify(store.getState().draft.config)).not.toContain('allowA11yTriggers');
    expect(lesson().textContent).toContain(
      'With allowA11yTriggers: false, hover answers only the pointer: keyboard focus starts nothing.',
    );
    document.querySelector<HTMLInputElement>('#a11y-off')!.click();
    expect(store.getState().allowA11yTriggers).toBe(true);
  });
});

describe('the guided editor', () => {
  function type(selector: string, value: string): void {
    const input = document.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** Opens an expandable section as a click on its summary would. */
  function open(section: string): void {
    const details = document.querySelector<HTMLDetailsElement>(`[data-section="${section}"]`)!;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
  }

  function config() {
    return store.getState().draft.config;
  }

  /** The card's photo zoom, which lives in the config's `effects` map. */
  function photo() {
    return config().effects!['photo-zoom'] as unknown as {
      rangeStart?: unknown;
      delay?: number;
      namedEffect?: unknown;
      keyframeEffect: { keyframes: Record<string, unknown>[] };
    };
  }

  it('switches between pointer and press triggers at once', () => {
    mountApp();
    choose('#trigger-event', 'click');
    expect(config().interactions[0].trigger).toBe('click');
    expect(document.querySelector('#trigger-confirm-text')).toBeNull();
  });

  it('explains what a switch to scrolling replaces before making it', () => {
    mountApp();
    const before = config();
    choose('#trigger-event', 'viewProgress');
    const confirm = document.querySelector('#trigger-confirm-text')!;
    expect(confirm.textContent).toContain('Switch to Scroll position');
    expect(document.querySelector('.learn-changes')!.textContent).toMatch(/drops .*duration/);
    expect(document.activeElement).toBe(confirm);
    expect(config()).toBe(before);

    click('#trigger-cancel');
    expect(config()).toBe(before);
    expect(document.querySelector<HTMLSelectElement>('#trigger-event')!.value).toBe('hover');

    choose('#trigger-event', 'viewProgress');
    click('#trigger-apply');
    expect(config().interactions[0].trigger).toBe('viewProgress');
    expect(photo().rangeStart).toBeDefined();
    expect(document.activeElement?.id).toBe('trigger-event');
  });

  it('edits trigger parameters, refusing values that do not validate', () => {
    history.replaceState(null, '', '#/carousel');
    mountApp();
    click('[data-goto="trigger"]');
    type('#param-threshold', '0.8');
    expect(config().interactions[0].params).toEqual({ threshold: 0.8 });
    type('#param-threshold', '5');
    expect(config().interactions[0].params).toEqual({ threshold: 0.8 });
    expect(document.querySelector('#edit-error')!.textContent).toContain('would not validate');
    // The refused value stays where it was typed, marked as invalid.
    const threshold = document.querySelector<HTMLInputElement>('#param-threshold')!;
    expect(threshold.value).toBe('5');
    expect(threshold.getAttribute('aria-invalid')).toBe('true');
    expect(threshold.getAttribute('aria-describedby')).toContain('edit-error');
    type('#param-threshold', '');
    expect(config().interactions[0].params).toBeUndefined();
    expect(document.querySelector('#edit-error')).toBeNull();
  });

  it('keeps sections open and half-typed rows filled across edits', () => {
    mountApp();
    click('[data-goto="effect"]');
    open('timing');
    open('motion');
    const prop = document.querySelector<HTMLInputElement>('#kf-new-prop')!;
    prop.value = 'rotate';
    type('#delay', '120');
    expect(photo().delay).toBe(120);
    expect(document.querySelector<HTMLDetailsElement>('[data-section="timing"]')!.open).toBe(true);
    expect(document.querySelector<HTMLInputElement>('#kf-new-prop')!.value).toBe('rotate');
    expect(JSON.stringify(config())).not.toContain('rotate');
  });

  it('adds, edits and removes keyframe properties', () => {
    mountApp();
    click('[data-goto="effect"]');
    open('motion');
    document.querySelector<HTMLInputElement>('#kf-new-prop')!.value = 'filter';
    document.querySelector<HTMLInputElement>('#kf-new-from')!.value = 'blur(2px)';
    document.querySelector<HTMLInputElement>('#kf-new-to')!.value = 'blur(0)';
    click('#kf-add');
    const frames = () => photo().keyframeEffect.keyframes;
    expect(frames().map((f) => f.filter)).toEqual(['blur(2px)', 'blur(0)']);
    expect(document.querySelector<HTMLInputElement>('#kf-new-prop')!.value).toBe('');
    type('[id="kf-1-filter"]', 'blur(1px)');
    expect(frames()[1].filter).toBe('blur(1px)');
    click('[id="kf-remove-filter"]');
    expect(frames().some((f) => 'filter' in f)).toBe(false);
  });

  it('switches to a preset and edits its parameters from the schema', () => {
    mountApp();
    click('[data-goto="effect"]');
    open('motion');
    document.querySelector<HTMLInputElement>('#motion-preset')!.click();
    expect(photo().namedEffect).toEqual({ type: 'FadeIn' });
    choose('#preset-type', 'SlideIn');
    choose('#preset-from', 'top');
    expect(photo().namedEffect).toEqual({ type: 'SlideIn', from: 'top' });
    // Only presets the trigger runs are offered.
    const offered = [...document.querySelectorAll('#preset-type optgroup')].map((g) =>
      g.getAttribute('label'),
    );
    expect(offered).toEqual(['Entrance', 'Ongoing']);
  });

  it('defines a media condition and applies it to the effect', () => {
    mountApp();
    click('[data-goto="effect"]');
    open('conditions');
    document.querySelector<HTMLInputElement>('#condition-new-name')!.value = 'wide';
    document.querySelector<HTMLInputElement>('#condition-new-predicate')!.value =
      '(min-width: 900px)';
    click('#condition-add');
    expect(config().conditions).toEqual({
      wide: { type: 'media', predicate: '(min-width: 900px)' },
    });
    expect(config().interactions[0].effects![0].conditions).toEqual(['wide']);
    const types = [...document.querySelectorAll('#condition-new-type option')].map(
      (o) => o.textContent,
    );
    expect(types).toEqual(['media', 'selector']);
    document.querySelector<HTMLInputElement>('#condition-0')!.click();
    expect(config().interactions[0].effects![0].conditions).toBeUndefined();
  });

  it('sets the reduced-motion policy on the levels that take one and names the one that applies', () => {
    mountApp();
    click('[data-goto="effect"]');
    open('policy');
    choose('#policy-interaction', 'cancel');
    expect(config().interactions[0].reducedMotionPolicy).toBe('cancel');
    expect('reducedMotionPolicy' in config()).toBe(false);
    expect(lesson().textContent).toContain('cancel applies, from the interaction');
  });

  it('edits SplitText options under Target', () => {
    history.replaceState(null, '', '#/hero-section');
    mountApp();
    click('[data-goto="target"]');
    open('splittext');
    choose('#split-aria', 'none');
    expect(config().interactions[0].$splitText).toMatchObject({ type: 'words', aria: 'none' });
  });

  it('names the setup a plugin field needs on the test step', () => {
    history.replaceState(null, '', '#/hero-section');
    mountApp();
    click('[data-goto="test"]');
    expect(document.querySelector('.learn-setup')!.textContent).toContain(
      "Interact.use('splitText', splitTextPlugin);",
    );
  });

  it('undoes from the button and the keyboard, but leaves typing in fields alone', () => {
    mountApp();
    const before = config();
    choose('#trigger-event', 'click');
    click('#undo');
    expect(config()).toBe(before);
    expect(document.querySelector('#learn-actions-status')!.textContent).toBe('Undone.');
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true }),
    );
    expect(config().interactions[0].trigger).toBe('click');
    const field = document.querySelector<HTMLSelectElement>('#trigger-event')!;
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true, composed: true }),
    );
    expect(config().interactions[0].trigger).toBe('click');
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', metaKey: true, bubbles: true }),
    );
    expect(config()).toBe(before);
  });

  it('hands the config to the playground editor on the same scene', () => {
    mountApp();
    choose('#trigger-event', 'click');
    const link = document.querySelector<HTMLAnchorElement>('#open-playground')!;
    expect(link.getAttribute('href')).toMatch(/^\.\.\/playground\/#\/edit\/card\?config=[\w-]+$/);
  });
});
