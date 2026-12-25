import { getComponent } from '@wix/interact-scenes';
import { STEPS, type StepId } from '../../lessons';
import { store, type ChangeDetail, type LearnStore, type PickRole } from '../../store/LearnStore';
import {
  EASINGS,
  LESSON_TRIGGERS,
  effectEntry,
  interactionAt,
  labelFor,
  readScale,
  resolvedEffect,
  sceneKeyFor,
  sentence,
  setEffectField,
  setScale,
  setSource,
  setTarget,
  setTrigger,
  sharedEffectId,
  stepFields,
} from '../../model/draft';
import { pathLabel, type Obj } from '../../model/paths';
import { copyText, esc, prose } from '../../utils/dom';
import { plainConfig } from '../../model/draft';
import { OPEN_CONTROL_EVENT, type OpenControlDetail } from './learn-sentence';

function option(value: string, label: string, selected: boolean): string {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
}

/**
 * The current question beside the preview: a step indicator, one step's controls, Back and Next,
 * and the ways out of the lesson. Only the current step is rendered, so the others stay out of
 * the tab order; every step can be revisited and none waits for a gesture.
 */
export class LearnLesson extends HTMLElement {
  store: LearnStore = store;
  private copyStatus = '';
  private body!: HTMLElement;
  private announcer!: HTMLElement;
  private picking: PickRole | null = null;
  private onChange = (event: Event) => {
    const { kind } = (event as CustomEvent<ChangeDetail>).detail;
    if (kind !== 'step') this.copyStatus = '';
    this.render();
    if (kind === 'step' || kind === 'lesson') this.announceStep();
    const { picking } = this.store.getState();
    if (picking !== this.picking) {
      this.picking = picking;
      if (picking)
        this.announce(
          `Picking the ${picking}. Select an element in the preview, or press Escape to stop.`,
        );
      else if (kind === 'view') this.announce('Stopped picking.');
    }
  };
  private onOpenControl = (event: Event) => {
    const { step, control } = (event as CustomEvent<OpenControlDetail>).detail;
    this.openControl(step as StepId, control);
  };

  connectedCallback(): void {
    if (!this.body) {
      this.innerHTML = `<div class="learn-lesson-body"></div>
        <p class="learn-visually-hidden" aria-live="polite" id="learn-step-announcer"></p>`;
      this.body = this.querySelector('.learn-lesson-body')!;
      this.announcer = this.querySelector('#learn-step-announcer')!;
      this.addEventListener('click', this.onClick);
      this.addEventListener('change', this.onControlChange);
    }
    this.store.addEventListener('change', this.onChange);
    document.addEventListener(OPEN_CONTROL_EVENT, this.onOpenControl);
    this.render();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener('change', this.onChange);
    document.removeEventListener(OPEN_CONTROL_EVENT, this.onOpenControl);
  }

  /** Opens a step and focuses one of its controls, or the step's question if it has none. */
  openControl(step: StepId, control: string): void {
    this.store.goTo(step);
    const target = this.querySelector<HTMLElement>(`[id="${control}"]`);
    (target ?? this.querySelector<HTMLElement>('#learn-step-title'))?.focus();
    // Focus skipped the heading, so the question is announced with the step instead.
    if (target) this.announceStep(true);
  }

  private goTo(step: StepId): void {
    this.store.goTo(step);
    this.querySelector<HTMLElement>('#learn-step-title')?.focus();
  }

  /**
   * Names the step that opened. The question itself is the heading that receives focus, so it is
   * not repeated here, where a screen reader would read it twice.
   */
  private announceStep(withQuestion = false): void {
    const { draft, lesson } = this.store.getState();
    const index = STEPS.indexOf(draft.step);
    const step = lesson?.steps[draft.step];
    if (step)
      this.announce(
        `Step ${index + 1} of ${STEPS.length}: ${step.title}.${withQuestion ? ` ${step.question}` : ''}`,
      );
  }

  private announce(text: string): void {
    this.announcer.textContent = text;
  }

  private render(): void {
    const { draft, lesson } = this.store.getState();
    if (!lesson) {
      this.body.innerHTML = '<p>This example has no lesson yet.</p>';
      return;
    }
    const focusedId =
      (document.activeElement as HTMLElement | null)?.closest?.('learn-lesson') === this
        ? document.activeElement!.id
        : '';
    const index = STEPS.indexOf(draft.step);
    const step = lesson.steps[draft.step];

    this.body.innerHTML = `
      <nav class="learn-steps" aria-label="Lesson steps">
        <ol>
          ${STEPS.map(
            (id, i) =>
              `<li><button type="button" class="learn-step-button" data-goto="${id}"${
                id === draft.step ? ' aria-current="step"' : ''
              }><span class="learn-step-number" aria-hidden="true">${i + 1}</span><span class="learn-step-label">${esc(lesson.steps[id].title)}</span></button></li>`,
          ).join('')}
        </ol>
      </nav>
      ${this.interactionPicker()}
      <section class="learn-step" aria-labelledby="learn-step-title">
        <p class="learn-step-count">Step ${index + 1} of ${STEPS.length} · ${esc(step.title)}</p>
        <h2 id="learn-step-title" tabindex="-1">${esc(step.question)}</h2>
        <p class="learn-explain">${prose(step.explanation)}</p>
        ${this.stepControls(draft.step)}
        ${this.writes()}
        <div class="learn-nav">
          <button type="button" class="learn-button learn-button--secondary" id="learn-back"${index === 0 ? ' hidden' : ''}>Back</button>
          <button type="button" class="learn-button" id="learn-next"${index === STEPS.length - 1 ? ' hidden' : ''}>Next: ${esc(lesson.steps[STEPS[Math.min(index + 1, STEPS.length - 1)]].title)}</button>
        </div>
      </section>
    `;
    if (focusedId) this.querySelector<HTMLElement>(`[id="${focusedId}"]`)?.focus();
  }

  private interactionPicker(): string {
    const { draft, lesson, lessonId } = this.store.getState();
    const count = draft.config.interactions.length;
    if (count < 2) return '';
    const options = draft.config.interactions.map((_, i) => {
      const words = sentence(draft.config, lesson, lessonId, { interaction: i, effect: 0 })
        .map((part) => (typeof part === 'string' ? part : part.text))
        .join('');
      return option(String(i), `${i + 1}. ${words}`, i === draft.focus.interaction);
    });
    return `<div class="learn-field learn-interaction-picker">
      <label for="interaction-select">Interaction</label>
      <select id="interaction-select">${options.join('')}</select>
    </div>`;
  }

  private stepControls(step: StepId): string {
    const { draft } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    if (!interaction && step !== 'test') {
      return `<p class="learn-note">There is no interaction to edit yet.</p>
        <button type="button" class="learn-button" id="add-interaction">Add an interaction</button>`;
    }
    switch (step) {
      case 'trigger':
        return this.triggerControls(interaction!);
      case 'target':
        return this.targetControls(interaction!);
      case 'effect':
        return this.effectControls();
      default:
        return this.testControls();
    }
  }

  private triggerControls(interaction: Obj): string {
    const { lesson, lessonId } = this.store.getState();
    const trigger = String(interaction.trigger ?? '');
    const events = LESSON_TRIGGERS.map((t) => option(t.value, t.label, t.value === trigger));
    if (!LESSON_TRIGGERS.some((t) => t.value === trigger))
      events.unshift(option(trigger, `${trigger} (edit in JSON)`, true));
    const current = sceneKeyFor(lessonId, interaction)?.key;
    const ids = lesson?.sources ?? getComponent(lessonId)?.keys.map((k) => k.key) ?? [];
    const sources = ids.map((id) =>
      option(id, labelFor(lesson, lessonId, keyRef(lessonId, id)), id === current),
    );
    if (!current || !ids.includes(current))
      sources.unshift(option('', labelFor(lesson, lessonId, interaction), true));
    return `
      <div class="learn-field">
        <label for="trigger-event">Event</label>
        <select id="trigger-event">${events.join('')}</select>
      </div>
      <div class="learn-field">
        <label for="trigger-source">Source: the element that listens</label>
        <select id="trigger-source" aria-describedby="pick-hint">${sources.join('')}</select>
      </div>
      ${this.pickControl('source')}`;
  }

  /**
   * Picking on the preview, beside the list that makes the same choice. The list is the keyboard
   * way to pick and needs no pointer; Pick is a shortcut for those who have one.
   */
  private pickControl(role: PickRole): string {
    const on = this.store.getState().picking === role;
    const what = role === 'source' ? 'the element that listens' : 'the element that changes';
    return `<div class="learn-pick">
      <button type="button" class="learn-button learn-button--secondary learn-button--small" id="pick" data-role="${role}" aria-pressed="${on}">${on ? 'Stop picking' : 'Pick on the preview'}</button>
      <p class="learn-note" id="pick-hint">${
        on
          ? `Click ${what} in the preview. Esc stops; the preview plays again after.`
          : 'Or point at it: Pick pauses the preview and lets you click an element. The list above does the same from the keyboard.'
      }</p>
    </div>`;
  }

  private targetControls(interaction: Obj): string {
    const { draft, lesson, lessonId } = this.store.getState();
    const effects = Array.isArray(interaction.effects) ? (interaction.effects as Obj[]) : [];
    if (!effects.length) {
      return `<p class="learn-note">This interaction has no effect yet.</p>
        <button type="button" class="learn-button" id="add-effect">Add an effect</button>`;
    }
    const picker =
      effects.length > 1
        ? `<div class="learn-field">
            <label for="effect-select">Effect</label>
            <select id="effect-select">${effects
              .map((effect, i) => {
                const resolved = resolvedEffect(draft.config, {
                  interaction: draft.focus.interaction,
                  effect: i,
                });
                const name =
                  (resolved?.keyframeEffect as Obj | undefined)?.name ??
                  (resolved?.namedEffect as Obj | undefined)?.type ??
                  effect.effectId ??
                  'effect';
                return option(
                  String(i),
                  `${i + 1}. ${labelFor(lesson, lessonId, effect)} · ${String(name)}`,
                  i === draft.focus.effect,
                );
              })
              .join('')}</select>
          </div>`
        : '';
    const entry = effectEntry(draft.config, draft.focus)!;
    const current = sceneKeyFor(lessonId, entry)?.key;
    const ids = lesson?.targets ?? getComponent(lessonId)?.keys.map((k) => k.key) ?? [];
    const targets = ids.map((id) =>
      option(id, labelFor(lesson, lessonId, keyRef(lessonId, id)), id === current),
    );
    if (!current || !ids.includes(current))
      targets.unshift(option('', labelFor(lesson, lessonId, entry), true));

    const suggestion = lesson?.suggestedTarget;
    let suggest = '';
    if (suggestion && draft.focus.interaction === 0 && draft.focus.effect === 0) {
      const toLabel = labelFor(lesson, lessonId, keyRef(lessonId, suggestion.to));
      const fromLabel = labelFor(lesson, lessonId, keyRef(lessonId, suggestion.from));
      suggest =
        current === suggestion.to
          ? `<div class="learn-try">
              <p>${prose(suggestion.expected)}</p>
              <button type="button" class="learn-button learn-button--secondary" id="suggested-target" data-key="${esc(suggestion.from)}">Back to the ${esc(fromLabel)}</button>
            </div>`
          : `<div class="learn-try">
              <p><strong>Try it:</strong> point this effect at the ${esc(toLabel)}. The card still listens; only the element that moves changes.</p>
              <button type="button" class="learn-button learn-button--secondary" id="suggested-target" data-key="${esc(suggestion.to)}">Target the ${esc(toLabel)}</button>
            </div>`;
    }
    return `${picker}
      <div class="learn-field">
        <label for="target-element">Target: the element that changes</label>
        <select id="target-element" aria-describedby="pick-hint">${targets.join('')}</select>
      </div>
      ${this.pickControl('target')}
      ${suggest}`;
  }

  private effectControls(): string {
    const { draft } = this.store.getState();
    const effect = resolvedEffect(draft.config, draft.focus);
    if (!effect) {
      return `<p class="learn-note">This interaction has no effect yet.</p>
        <button type="button" class="learn-button" id="add-effect">Add an effect</button>`;
    }
    const scale = readScale(effect);
    const duration = effect.duration;
    const easing = typeof effect.easing === 'string' ? effect.easing : '';
    const easings = EASINGS.map((e) => option(e, e, e === easing));
    if (easing && !EASINGS.includes(easing as (typeof EASINGS)[number]))
      easings.unshift(option(easing, easing, true));
    const shared = sharedEffectId(draft.config, draft.focus);
    return `
      ${
        scale !== undefined
          ? `<div class="learn-field">
              <label for="scale">Scale at the end, in %</label>
              <input id="scale" type="number" inputmode="decimal" min="50" max="200" step="1" value="${scale}">
            </div>`
          : '<p class="learn-note">These keyframes do more than scale; change them in the JSON.</p>'
      }
      ${
        typeof duration === 'number'
          ? `<div class="learn-field">
              <label for="duration">Duration, in ms</label>
              <input id="duration" type="number" inputmode="numeric" min="0" step="50" value="${duration}">
            </div>
            <div class="learn-field">
              <label for="easing">Easing</label>
              <select id="easing">${easings.join('')}</select>
            </div>`
          : ''
      }
      ${
        shared
          ? `<p class="learn-note">${prose(`These values live in \`effects["${shared}"]\`, which the interaction references by \`effectId\`. Every interaction that references it changes with them.`)}</p>`
          : ''
      }`;
  }

  private testControls(): string {
    const { draft, lesson, lessonId, forceReducedMotion } = this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    const source = labelFor(lesson, lessonId, interaction).toLowerCase();
    const gesture = !interaction
      ? 'Add an interaction to have something to try.'
      : ((
          {
            hover: `Hover over the ${source}.`,
            interest: `Hover over the ${source}, or move keyboard focus onto it.`,
            click: `Click the ${source}. Click again to play it back.`,
            activate: `Click the ${source}, or focus it and press Enter or Space.`,
          } as Record<string, string>
        )[String(interaction.trigger)] ?? 'Use the preview as the trigger describes.');
    return `
      <p class="learn-gesture">${esc(gesture)} Or press Replay.</p>
      <div class="learn-row">
        <button type="button" class="learn-button learn-button--secondary" id="replay-test">Replay</button>
        <label class="learn-check"><input type="checkbox" id="reduced-motion"${forceReducedMotion ? ' checked' : ''}> Simulate reduced motion</label>
      </div>
      <p class="learn-note">${
        forceReducedMotion
          ? prose(
              'Reduced motion is on: with the default `collapse` policy the effect skips to its end state instead of animating.',
            )
          : 'Turn on reduced motion to see what people who ask their system for less motion get.'
      }</p>
      <div class="learn-row">
        <button type="button" class="learn-button" id="copy-config">Copy config</button>
        <span class="learn-status" role="status">${esc(this.copyStatus)}</span>
      </div>`;
  }

  /** Names the config fields the current step reads and writes. */
  private writes(): string {
    const { draft } = this.store.getState();
    const fields = stepFields(draft.config, draft.focus, draft.step);
    if (!fields.length) return '';
    return `<p class="learn-writes">In the JSON: ${fields.map((path) => `<code>${esc(pathLabel(path))}</code>`).join(', ')}</p>`;
  }

  private onClick = (event: Event): void => {
    const target = (event.target as Element).closest<HTMLElement>('button');
    if (!target || !this.contains(target)) return;
    const state = this.store.getState();
    const goto = target.dataset.goto as StepId | undefined;
    if (goto) return this.goTo(goto);
    switch (target.id) {
      case 'pick': {
        const role = target.dataset.role as PickRole;
        this.store.setPicking(state.picking === role ? null : role);
        this.querySelector<HTMLElement>('#pick')?.focus();
        return;
      }
      case 'learn-back':
        return this.goTo(STEPS[Math.max(0, STEPS.indexOf(state.draft.step) - 1)]);
      case 'learn-next':
        return this.goTo(STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(state.draft.step) + 1)]);
      case 'add-interaction':
        this.store.addInteraction();
        this.querySelector<HTMLElement>('#learn-step-title')?.focus();
        return;
      case 'add-effect':
        this.store.addEffect();
        this.querySelector<HTMLElement>('#target-element')?.focus();
        return;
      case 'suggested-target':
        this.store.apply(
          setTarget(state.draft.config, state.draft.focus, state.lessonId, target.dataset.key!),
        );
        this.querySelector<HTMLElement>('#suggested-target')?.focus();
        return;
      case 'replay-test':
        document.querySelector<HTMLElement & { replay(): void }>('learn-stage')?.replay();
        return;
      case 'copy-config':
        void copyText(JSON.stringify(plainConfig(state.draft.config), null, 2)).then((ok) => {
          this.copyStatus = ok ? 'Copied.' : 'Copy failed: open Code and copy the JSON from there.';
          this.render();
        });
        return;
    }
  };

  private onControlChange = (event: Event): void => {
    const control = event.target as HTMLInputElement | HTMLSelectElement;
    const { draft, lessonId } = this.store.getState();
    const { config, focus } = draft;
    switch (control.id) {
      case 'interaction-select':
        return this.store.setFocus({ interaction: Number(control.value), effect: 0 });
      case 'effect-select':
        return this.store.setFocus({
          interaction: focus.interaction,
          effect: Number(control.value),
        });
      case 'trigger-event':
        return this.store.apply(setTrigger(config, focus, control.value));
      case 'trigger-source':
        if (control.value) this.store.apply(setSource(config, focus, lessonId, control.value));
        return;
      case 'target-element':
        if (control.value) this.store.apply(setTarget(config, focus, lessonId, control.value));
        return;
      case 'scale': {
        const value = Number(control.value);
        if (control.value !== '' && Number.isFinite(value) && value > 0)
          this.store.apply(setScale(config, focus, value));
        return;
      }
      case 'duration': {
        const value = Number(control.value);
        if (control.value !== '' && Number.isFinite(value) && value >= 0)
          this.store.apply(setEffectField(config, focus, 'duration', value));
        return;
      }
      case 'easing':
        return this.store.apply(setEffectField(config, focus, 'easing', control.value));
      case 'reduced-motion':
        return this.store.setReducedMotion((control as HTMLInputElement).checked);
    }
  };
}

/** The address object of a scene key id, for labelling it. */
function keyRef(componentId: string, id: string): Obj | undefined {
  const key = getComponent(componentId)?.keys.find((k) => k.key === id);
  if (!key) return undefined;
  return {
    key: key.parentKey ?? key.key,
    listContainer: key.listContainer,
    selector: key.selector,
  };
}

if (!customElements.get('learn-lesson')) customElements.define('learn-lesson', LearnLesson);
