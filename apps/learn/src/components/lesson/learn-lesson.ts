import { getComponent, matchReport, type ElementAddress } from '@wix/interact-scenes';
import { lessons, STEPS, type Exercise, type StepId } from '../../lessons';
import { store, type ChangeDetail, type LearnStore, type PickRole } from '../../store/LearnStore';
import {
  EASINGS,
  RANGE_NAMES,
  SPLIT_CLASSES,
  TRIGGER_INFO,
  effectSlots,
  interactionAt,
  isLessonTrigger,
  labelFor,
  plainConfig,
  readRange,
  readScale,
  resolvedEffect,
  sameFocus,
  sceneKeyFor,
  sentence,
  sequenceAt,
  setEffectField,
  setRange,
  setScale,
  setSequenceOffset,
  effectPath,
  setSource,
  setSplitType,
  setTarget,
  sharedEffectId,
  splitTextAt,
  stepFields,
  targetRef,
} from '../../model/draft';
import { getAt, pathLabel, type Obj } from '../../model/paths';
import {
  TRIGGERS,
  addKeyframeProperty,
  addTransitionRow,
  changeTrigger,
  defineCondition,
  removeKeyframeProperty,
  removeTransitionRow,
  setField,
  setKeyframeValue,
  setMotionSource,
  setPreset,
  setTransitionFormat,
  toggleCondition,
  type MotionSource,
  type TransitionFormat,
  type TriggerChange,
} from '../../model/options';
import type { Edit, Focus } from '../../model/draft';
import { copyText, esc, prose } from '../../utils/dom';
import { readField, readPath } from './fields';
import {
  addressSection,
  conditionsSection,
  motionSection,
  pointerSection,
  policySection,
  sequenceSection,
  setupNote,
  splitTextSection,
  timingSection,
  triggerConfirm,
  triggerParams,
  type SectionContext,
} from './sections';
import { OPEN_CONTROL_EVENT, type OpenControlDetail } from './learn-sentence';
import { routeIssues, type RoutedIssue } from '../../model/routing';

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
  /** Expandable sections the learner opened. A view setting: never saved, never undone. */
  private openSections = new Set<string>();
  /** A trigger switch that replaces more than the trigger, waiting for the learner to confirm. */
  private pendingTrigger: { trigger: string; change: TriggerChange; focus: Focus } | null = null;
  /** Why the last edit was not made: the validator's words, under the control that made it. */
  private editError: { control: string; errors: string[]; value?: string } | null = null;
  private onChange = (event: Event) => {
    const { kind } = (event as CustomEvent<ChangeDetail>).detail;
    if (kind !== 'step') this.copyStatus = '';
    if (kind !== 'view' && kind !== 'runtime') this.editError = null;
    if (kind === 'config' || kind === 'lesson' || kind === 'focus') this.pendingTrigger = null;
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
    const { step, control, focus } = (event as CustomEvent<OpenControlDetail>).detail;
    if (focus) this.store.setFocus(focus);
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
      // `toggle` does not bubble: listen while it passes down to the details element.
      this.addEventListener('toggle', this.onToggle, true);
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
    // A control in a closed section opens it, as the learner would, so it can take focus.
    const section = target?.closest<HTMLDetailsElement>('details[data-section]');
    if (section && !section.open) {
      section.open = true;
      this.openSections.add(section.dataset.section!);
    }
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
    const issueSteps = new Set(this.jsonIssues().map(({ route }) => route?.step));
    // Half-typed rows (a property with no value yet) live in their inputs, never in the config:
    // carry them over the re-render.
    const kept = new Map(
      [...this.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-keep]')].map((el) => [
        el.id,
        el.value,
      ]),
    );

    this.body.innerHTML = `
      <nav class="learn-steps" aria-label="Lesson steps">
        <ol>
          ${STEPS.map(
            (id, i) =>
              `<li><button type="button" class="learn-step-button" data-goto="${id}"${
                id === draft.step ? ' aria-current="step"' : ''
              }><span class="learn-step-number" aria-hidden="true">${i + 1}</span><span class="learn-step-label">${esc(lesson.steps[id].title)}</span>${
                issueSteps.has(id)
                  ? '<span class="learn-step-issue" aria-hidden="true">!</span><span class="learn-visually-hidden">, has a JSON error</span>'
                  : ''
              }</button></li>`,
          ).join('')}
        </ol>
      </nav>
      ${this.interactionPicker()}
      <section class="learn-step" aria-labelledby="learn-step-title">
        <p class="learn-step-count">Step ${index + 1} of ${STEPS.length} · ${esc(step.title)}</p>
        <h2 id="learn-step-title" tabindex="-1">${esc(step.question)}</h2>
        <p class="learn-explain">${prose(step.explanation)}</p>
        ${this.stepControls(draft.step)}
        ${this.errorNote()}
        ${this.jsonIssueNote(draft.step)}
        ${this.writes()}
        <div class="learn-nav">
          <button type="button" class="learn-button learn-button--secondary" id="learn-back"${index === 0 ? ' hidden' : ''}>Back</button>
          <button type="button" class="learn-button" id="learn-next"${index === STEPS.length - 1 ? ' hidden' : ''}>Next: ${esc(lesson.steps[STEPS[Math.min(index + 1, STEPS.length - 1)]].title)}</button>
        </div>
      </section>
    `;
    for (const [id, value] of kept) {
      const el = this.querySelector<HTMLInputElement | HTMLSelectElement>(`[id="${id}"]`);
      if (el) el.value = value;
    }
    // A refused value stays in its control, marked, so the learner can correct it.
    const refused = this.editError;
    const control = refused
      ? this.querySelector<HTMLInputElement | HTMLSelectElement>(`[id="${refused.control}"]`)
      : null;
    if (control) {
      if (refused!.value !== undefined && control.tagName === 'INPUT')
        control.value = refused!.value;
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute(
        'aria-describedby',
        [control.getAttribute('aria-describedby'), 'edit-error'].filter(Boolean).join(' '),
      );
    }
    if (focusedId) this.querySelector<HTMLElement>(`[id="${focusedId}"]`)?.focus();
  }

  private context(): SectionContext {
    const { draft } = this.store.getState();
    return { config: draft.config, focus: draft.focus, open: this.openSections };
  }

  private errorNote(): string {
    if (!this.editError) return '';
    return `<div class="learn-error" role="alert" id="edit-error">
      <p>That change was not made: the config would not validate. The preview keeps the last valid one.</p>
      <ul>${this.editError.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
    </div>`;
  }

  /** The JSON editor's pending problems, each with the step that teaches its field. */
  private jsonIssues(): RoutedIssue[] {
    const { draft } = this.store.getState();
    return routeIssues(draft.jsonText, draft.jsonIssues);
  }

  /**
   * JSON typed in the editor that does not validate, when its problem is in a field this step
   * teaches. The controls still show the running config; the note says what the JSON wants.
   */
  private jsonIssueNote(step: StepId): string {
    const here = this.jsonIssues().filter(({ route }) => route?.step === step);
    if (!here.length) return '';
    return `<div class="learn-error" id="json-issue-note">
      <p>Your JSON edit is not applied: it has a problem in this step. The controls show the config the preview runs.</p>
      <ul>${here.map(({ text }) => `<li>${esc(text)}</li>`).join('')}</ul>
      <button type="button" class="learn-button learn-button--small learn-button--secondary" id="json-issue-edit">Fix it in Edit JSON</button>
    </div>`;
  }

  private interactionPicker(): string {
    const { draft, lesson, lessonId } = this.store.getState();
    const count = draft.config.interactions.length;
    if (count < 2) return '';
    const options = draft.config.interactions.map((_, i) => {
      const first = effectSlots(draft.config, i)[0] ?? { interaction: i, effect: 0 };
      const words = sentence(draft.config, lesson, lessonId, first)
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
        return this.targetControls();
      case 'effect':
        return this.effectControls();
      default:
        return this.testControls();
    }
  }

  private triggerControls(interaction: Obj): string {
    const { lesson, lessonId } = this.store.getState();
    const trigger = String(interaction.trigger ?? '');
    const known = TRIGGERS.some((t) => t.value === trigger);
    const groups = [...new Set(TRIGGERS.map((t) => t.group))]
      .map(
        (group) =>
          `<optgroup label="${esc(group)}">${TRIGGERS.filter((t) => t.group === group)
            .map((t) => option(t.value, t.label, t.value === trigger))
            .join('')}</optgroup>`,
      )
      .join('');
    const pending = this.pendingTrigger;
    // The pointer and press triggers swap freely; switching families asks first.
    const event = `<div class="learn-field">
        <label for="trigger-event">Event</label>
        <select id="trigger-event"${TRIGGER_INFO[trigger] ? ' aria-describedby="trigger-info"' : ''}>${known ? '' : option(trigger, `${trigger} (edit it in the JSON)`, true)}${groups}</select>
        ${TRIGGER_INFO[trigger] ? `<p class="learn-hint" id="trigger-info">${prose(TRIGGER_INFO[trigger])}</p>` : ''}
      </div>
      ${pending ? triggerConfirm(pending.trigger, pending.change.notes, pending.change.blocked) : ''}
      ${triggerParams(this.context())}`;
    const current = sceneKeyFor(lessonId, interaction)?.key;
    const ids = lesson?.sources ?? getComponent(lessonId)?.keys.map((k) => k.key) ?? [];
    const sources = ids.map((id) =>
      option(id, labelFor(lesson, lessonId, keyRef(lessonId, id)), id === current),
    );
    if (!current || !ids.includes(current))
      sources.unshift(option('', labelFor(lesson, lessonId, interaction), true));
    return `
      ${event}
      <div class="learn-field">
        <label for="trigger-source">Source: the element that listens</label>
        <select id="trigger-source" aria-describedby="source-match pick-hint">${sources.join('')}</select>
        ${this.matchNote(interaction, 'source')}
      </div>
      ${this.pickControl('source')}
      ${addressSection(this.context(), 'source', ['interactions', this.store.getState().draft.focus.interaction])}
      ${this.exercises('trigger')}`;
  }

  /**
   * What an address matches in the example's markup, as the playground reports it. Nothing is
   * repaired: an address that matches nothing may be right for the page the config is for.
   */
  private matchNote(ref: Obj | undefined, role: 'source' | 'target'): string {
    const { lessonId } = this.store.getState();
    const report = ref ? matchReport(lessonId, ref as ElementAddress) : { kind: 'none' as const };
    let text = '';
    if (report.kind === 'matches') {
      text =
        report.count === 1
          ? 'Matches 1 element in this example.'
          : `Matches ${report.count} elements in this example${role === 'source' ? ', and each one listens on its own' : ''}.`;
    } else if (report.kind === 'runtime') {
      text =
        'SplitText makes these parts when the preview runs, so the example’s markup has none to count.';
    } else if (report.kind === 'unmatched') {
      text =
        'Matches nothing in this example. That may be right for the page the config is for, so it stays as written; the preview just has nothing to animate here.';
    }
    return `<p class="learn-note learn-match" id="${role}-match">${esc(text)}</p>`;
  }

  /** The lesson's suggested edits on this step, each with the button that makes or undoes it. */
  private exercises(step: StepId): string {
    const { lesson, draft } = this.store.getState();
    return (lesson?.exercises ?? [])
      .filter((exercise) => exercise.step === step)
      .map((exercise) => {
        const done = exercise.done(draft.config);
        const possible = done ? exercise.revert(draft.config) : exercise.apply(draft.config);
        const button = possible
          ? `<button type="button" class="learn-button learn-button--secondary" id="exercise-${esc(exercise.id)}" data-exercise="${esc(exercise.id)}" data-undo="${done}">${esc(done ? exercise.undo : exercise.action)}</button>`
          : '<p class="learn-note">Your config no longer has what this changes. Reset the lesson to try it.</p>';
        return `<div class="learn-try">
          <p>${done ? prose(exercise.expected) : `<strong>Try it:</strong> ${prose(exercise.prompt)}`}</p>
          ${button}
        </div>`;
      })
      .join('');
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

  private targetControls(): string {
    const { draft, lesson, lessonId } = this.store.getState();
    const slots = effectSlots(draft.config, draft.focus.interaction);
    if (!slots.length) {
      return `<p class="learn-note">This interaction has no effect yet.</p>
        <button type="button" class="learn-button" id="add-effect">Add an effect</button>
        ${this.exercises('target')}`;
    }
    const picker =
      slots.length > 1
        ? `<div class="learn-field">
            <label for="effect-select">Effect</label>
            <select id="effect-select">${slots
              .map((slot, i) => {
                const resolved = resolvedEffect(draft.config, slot);
                const name =
                  getAt(resolved, ['keyframeEffect', 'name']) ??
                  getAt(resolved, ['namedEffect', 'type']) ??
                  resolved?.effectId ??
                  'effect';
                const where =
                  slot.sequence === undefined ? '' : ` · in sequence ${slot.sequence + 1}`;
                return option(
                  String(i),
                  `${i + 1}. ${labelFor(lesson, lessonId, targetRef(draft.config, slot))} · ${String(name)}${where}`,
                  sameFocus(slot, draft.focus),
                );
              })
              .join('')}</select>
          </div>`
        : '';
    const ref = targetRef(draft.config, draft.focus)!;
    const current = sceneKeyFor(lessonId, ref)?.key;
    const ids = lesson?.targets ?? getComponent(lessonId)?.keys.map((k) => k.key) ?? [];
    const targets = ids.map((id) =>
      option(id, labelFor(lesson, lessonId, keyRef(lessonId, id)), id === current),
    );
    if (!current || !ids.includes(current))
      targets.unshift(option('', labelFor(lesson, lessonId, ref), true));
    return `${picker}
      ${this.splitControl()}
      ${splitTextSection(this.context())}
      <div class="learn-field">
        <label for="target-element">Target: the element that changes</label>
        <select id="target-element" aria-describedby="target-match pick-hint">${targets.join('')}</select>
        ${this.matchNote(ref, 'target')}
      </div>
      ${this.pickControl('target')}
      ${addressSection(this.context(), 'target', effectPath(draft.focus))}
      ${this.exercises('target')}`;
  }

  /** What SplitText splits the interaction's text into, when it uses the plugin. */
  private splitControl(): string {
    const { draft } = this.store.getState();
    const split = splitTextAt(draft.config, draft.focus);
    if (!split) return '';
    const type = split.type;
    if (typeof type !== 'string' || !SPLIT_CLASSES[type])
      return `<p class="learn-note">${prose('This `$splitText` splits into several types at once; change it in the JSON.')}</p>`;
    const names: Record<string, string> = {
      chars: 'Characters',
      words: 'Words',
      lines: 'Lines',
      sentences: 'Sentences',
    };
    return `<div class="learn-field">
      <label for="split-type">SplitText: split the text into</label>
      <select id="split-type">${Object.keys(SPLIT_CLASSES)
        .map((value) => option(value, names[value], value === type))
        .join('')}</select>
    </div>`;
  }

  private effectControls(): string {
    const { draft } = this.store.getState();
    const effect = resolvedEffect(draft.config, draft.focus);
    if (!effect) {
      return `<p class="learn-note">This interaction has no effect yet.</p>
        <button type="button" class="learn-button" id="add-effect">Add an effect</button>
        ${this.exercises('effect')}`;
    }
    const scale = readScale(effect);
    const duration = effect.duration;
    const easing = typeof effect.easing === 'string' ? effect.easing : '';
    const easings = EASINGS.map((e) => option(e, e, e === easing));
    if (easing && !EASINGS.includes(easing as (typeof EASINGS)[number]))
      easings.unshift(option(easing, easing, true));
    const shared = sharedEffectId(draft.config, draft.focus);
    const sequence = sequenceAt(draft.config, draft.focus);
    const scrub = interactionAt(draft.config, draft.focus)?.trigger === 'viewProgress';
    return `
      ${
        scale !== undefined
          ? `<div class="learn-field">
              <label for="scale">Scale at the end, in %</label>
              <input id="scale" type="number" inputmode="decimal" min="50" max="200" step="1" value="${scale}">
            </div>`
          : ''
      }
      ${
        typeof duration === 'number'
          ? `<div class="learn-field">
              <label for="duration">Duration, in ms</label>
              <input id="duration" type="number" inputmode="numeric" min="0" step="50" value="${duration}">
            </div>`
          : ''
      }
      ${
        typeof duration === 'number' || easing
          ? `<div class="learn-field">
              <label for="easing">Easing</label>
              <select id="easing">${easings.join('')}</select>
            </div>`
          : ''
      }
      ${
        sequence
          ? `<div class="learn-field">
              <label for="sequence-offset">Stagger: ms between one part and the next</label>
              <input id="sequence-offset" type="number" inputmode="numeric" min="0" step="10" value="${typeof sequence.offset === 'number' ? sequence.offset : 0}">
            </div>`
          : ''
      }
      ${scrub ? this.rangeControl(effect, 'rangeStart') + this.rangeControl(effect, 'rangeEnd') : ''}
      ${
        shared
          ? `<p class="learn-note">${prose(`These values live in \`effects["${shared}"]\`, which the interaction references by \`effectId\`. Every interaction that references it changes with them.`)}</p>`
          : ''
      }
      ${this.exercises('effect')}
      <div class="learn-more-group" role="group" aria-label="More options">
        ${[
          motionSection,
          timingSection,
          pointerSection,
          sequenceSection,
          conditionsSection,
          policySection,
        ]
          .map((section) => section(this.context()))
          .join('')}
      </div>`;
  }

  /** One end of a scroll effect's range: a named range and an offset in it. */
  private rangeControl(effect: Obj, field: 'rangeStart' | 'rangeEnd'): string {
    const id = field === 'rangeStart' ? 'range-start' : 'range-end';
    const legend = field === 'rangeStart' ? 'Starts at' : 'Ends at';
    const range = readRange(effect, field);
    if (effect[field] !== undefined && !range)
      return `<p class="learn-note">${prose(`\`${field}\` uses an offset this step cannot show; change it in the JSON.`)}</p>`;
    const value = range ?? { name: 'cover', percent: field === 'rangeStart' ? 0 : 100 };
    return `<fieldset class="learn-range">
      <legend>${legend} <code>${field}</code></legend>
      <div class="learn-field">
        <label for="${id}-name">Range</label>
        <select id="${id}-name">${RANGE_NAMES.map((name) => option(name, name, name === value.name)).join('')}</select>
      </div>
      <div class="learn-field">
        <label for="${id}-offset">Offset, in %</label>
        <input id="${id}-offset" type="number" inputmode="numeric" step="5" value="${value.percent}">
      </div>
    </fieldset>`;
  }

  private testControls(): string {
    const { draft, lesson, lessonId, forceReducedMotion, allowA11yTriggers } =
      this.store.getState();
    const interaction = interactionAt(draft.config, draft.focus);
    const trigger = String(interaction?.trigger ?? '');
    const source = theLabel(labelFor(lesson, lessonId, interaction));
    const waitsFor = getAt(interaction, ['params', 'effectId']);
    const gesture = !interaction
      ? 'Add an interaction to have something to try.'
      : ((
          {
            hover: `Hover over ${source}.`,
            interest: `Hover over ${source}, or move keyboard focus onto it.`,
            click: `Click ${source}. Click again to play it back.`,
            activate: `Click ${source}, or focus it and press Enter or Space.`,
            viewEnter: `Scroll the example until ${source} comes into view.`,
            viewProgress: `Scroll the example up and down past ${source}.`,
            pointerMove: `Move the pointer over ${source}.`,
            animationEnd: `Play what it waits for: ${typeof waitsFor === 'string' ? waitsFor : 'the effect it names'} has to finish first.`,
          } as Record<string, string>
        )[trigger] ?? 'Use the preview as the trigger describes.');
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
      ${isLessonTrigger(trigger) ? this.a11yControl(trigger, allowA11yTriggers) : ''}
      ${this.exercises('test')}
      ${setupNote(draft.config)}
      <div class="learn-row">
        <button type="button" class="learn-button" id="copy-config">Copy config</button>
        <span class="learn-status" role="status">${esc(this.copyStatus)}</span>
      </div>
      ${this.nextLesson()}`;
  }

  /**
   * The page setting the config cannot show. With it off, `hover` and `click` answer only the
   * pointer, while `interest` and `activate` keep answering the keyboard.
   */
  private a11yControl(trigger: string, allow: boolean): string {
    const notes: Record<string, [on: string, off: string]> = {
      hover: [
        'With the default setting, `hover` also answers keyboard focus, as `interest` does.',
        'With `allowA11yTriggers: false`, `hover` answers only the pointer: keyboard focus starts nothing.',
      ],
      click: [
        'With the default setting, `click` also answers Enter and Space, as `activate` does.',
        'With `allowA11yTriggers: false`, `click` answers only the pointer: Enter and Space start nothing.',
      ],
      interest: [
        '`interest` answers keyboard focus whatever the page sets. Turn the setting off to compare.',
        '`interest` still answers keyboard focus: the config itself asks for it.',
      ],
      activate: [
        '`activate` answers Enter and Space whatever the page sets. Turn the setting off to compare.',
        '`activate` still answers Enter and Space: the config itself asks for it.',
      ],
    };
    const [on, off] = notes[trigger];
    return `<div class="learn-row">
        <label class="learn-check"><input type="checkbox" id="a11y-off"${allow ? '' : ' checked'}> <span>Simulate a page that sets <code>allowA11yTriggers: false</code></span></label>
      </div>
      <p class="learn-note">${prose(allow ? on : off)}</p>`;
  }

  private nextLesson(): string {
    const { lessonId } = this.store.getState();
    const next = lessons[lessons.findIndex((l) => l.id === lessonId) + 1];
    return next
      ? `<p class="learn-next-lesson"><a href="#/${esc(next.id)}" data-lesson="${esc(next.id)}">Next lesson: ${esc(next.title)}</a></p>`
      : '<p class="learn-next-lesson">That was the last lesson. The playground has every option, and Open in the playground takes this config there.</p>';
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
    if (target.dataset.action) return this.runAction(target);
    if (target.dataset.exercise)
      return this.runExercise(target.dataset.exercise, target.dataset.undo === 'true');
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
      case 'json-issue-edit':
        this.store.setJsonMode('edit');
        document.getElementById('json-editor')?.focus();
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

  private runExercise(id: string, undo: boolean): void {
    const exercise: Exercise | undefined = this.store
      .getState()
      .lesson?.exercises.find((e) => e.id === id);
    if (!exercise || !this.store.exercise(id, undo)) return;
    // The text beside the button changes to what to look for; say it too.
    this.announce((undo ? `${exercise.undo}: done.` : exercise.expected).replace(/`/g, ''));
    this.querySelector<HTMLElement>(`[id="exercise-${id}"]`)?.focus();
  }

  private changeRange(field: 'rangeStart' | 'rangeEnd'): void {
    const prefix = field === 'rangeStart' ? 'range-start' : 'range-end';
    const name = this.querySelector<HTMLSelectElement>(`#${prefix}-name`)?.value;
    const offset = this.querySelector<HTMLInputElement>(`#${prefix}-offset`)?.value ?? '';
    const percent = Number(offset);
    if (!name || offset === '' || !Number.isFinite(percent)) return;
    const { draft } = this.store.getState();
    this.edit(`${prefix}-name`, setRange(draft.config, draft.focus, field, { name, percent }));
  }

  /** Applies an edit, or keeps the validator's reasons beside the control that asked for it. */
  private edit(control: string, edit: Edit, focus?: Focus): void {
    if (!edit.paths.length && edit.config === this.store.getState().draft.config) return;
    const errors = this.store.apply(edit, focus);
    if (!errors.length) return;
    const el = this.querySelector<HTMLInputElement>(`[id="${control}"]`);
    this.editError = { control, errors, value: el?.value };
    this.render();
    this.announce('That change was not made: the config would not validate.');
  }

  private onToggle = (event: Event): void => {
    const section = event.target as HTMLDetailsElement;
    const id = section.dataset?.section;
    if (!id) return;
    if (section.open) this.openSections.add(id);
    else this.openSections.delete(id);
  };

  /** A trigger switch: made at once when only the trigger changes, confirmed first otherwise. */
  private chooseTrigger(trigger: string): void {
    const { draft, lesson, lessonId } = this.store.getState();
    const change = changeTrigger(
      draft.config,
      draft.focus,
      trigger,
      (slot) =>
        `The effect on ${theLabel(labelFor(lesson, lessonId, targetRef(draft.config, slot)))}`,
    );
    if (change.blocked || change.notes.length) {
      this.pendingTrigger = { trigger, change, focus: draft.focus };
      this.render();
      this.querySelector<HTMLElement>('#trigger-confirm-text')?.setAttribute('tabindex', '-1');
      this.querySelector<HTMLElement>('#trigger-confirm-text')?.focus();
      return;
    }
    this.edit('trigger-event', change);
  }

  /** The structural edits: switching sources, adding and removing rows, conditions. */
  private runAction(control: HTMLElement): void {
    const { draft } = this.store.getState();
    const { config, focus } = draft;
    const value = (id: string) =>
      this.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)?.value ?? '';
    const clear = (...ids: string[]) =>
      ids.forEach((id) => {
        const el = this.querySelector<HTMLInputElement>(`#${id}`);
        if (el) el.value = '';
      });
    switch (control.dataset.action) {
      case 'trigger-apply': {
        const pending = this.pendingTrigger;
        this.pendingTrigger = null;
        if (pending) this.edit('trigger-event', pending.change);
        this.querySelector<HTMLElement>('#trigger-event')?.focus();
        return;
      }
      case 'trigger-cancel':
        this.pendingTrigger = null;
        this.render();
        this.querySelector<HTMLElement>('#trigger-event')?.focus();
        return;
      case 'motion-source':
        return this.edit(
          control.id,
          setMotionSource(config, focus, (control as HTMLInputElement).value as MotionSource),
        );
      case 'preset-type':
        return this.edit(
          control.id,
          setPreset(config, focus, (control as HTMLSelectElement).value),
        );
      case 'transition-format':
        return this.edit(
          control.id,
          setTransitionFormat(
            config,
            focus,
            (control as HTMLInputElement).value as TransitionFormat,
          ),
        );
      case 'kf-value':
        return this.edit(
          control.id,
          setKeyframeValue(
            config,
            focus,
            Number(control.dataset.frame),
            control.dataset.prop ?? '',
            (control as HTMLInputElement).value,
          ),
        );
      case 'kf-remove':
        this.edit(control.id, removeKeyframeProperty(config, focus, control.dataset.prop ?? ''));
        this.querySelector<HTMLElement>('#kf-new-prop')?.focus();
        return;
      case 'kf-add': {
        const edit = addKeyframeProperty(
          config,
          focus,
          value('kf-new-prop'),
          value('kf-new-from'),
          value('kf-new-to'),
        );
        if (!edit.paths.length) return this.announce('Give the property a name and a To value.');
        clear('kf-new-prop', 'kf-new-from', 'kf-new-to');
        return this.edit(control.id, edit);
      }
      case 'style-remove':
        this.edit(control.id, removeTransitionRow(config, focus, Number(control.dataset.index)));
        this.querySelector<HTMLElement>('#style-new-name')?.focus();
        return;
      case 'style-add': {
        const edit = addTransitionRow(
          config,
          focus,
          value('style-new-name'),
          value('style-new-value'),
        );
        if (!edit.paths.length) return this.announce('Give the property a name and a value.');
        clear('style-new-name', 'style-new-value');
        return this.edit(control.id, edit);
      }
      case 'condition-toggle':
        return this.edit(
          control.id,
          toggleCondition(
            config,
            focus,
            control.dataset.name ?? '',
            (control as HTMLInputElement).checked,
          ),
        );
      case 'condition-add': {
        const name = value('condition-new-name');
        if (config.conditions?.[name.trim()])
          return this.announce(`A condition named ${name} exists already: tick it in the list.`);
        const edit = defineCondition(
          config,
          focus,
          name,
          value('condition-new-type'),
          value('condition-new-predicate'),
        );
        if (!edit.paths.length) return this.announce('Give the condition a name and a predicate.');
        clear('condition-new-name', 'condition-new-predicate');
        return this.edit(control.id, edit);
      }
    }
  }

  private onControlChange = (event: Event): void => {
    const control = event.target as HTMLInputElement | HTMLSelectElement;
    const { draft, lessonId } = this.store.getState();
    const { config, focus } = draft;
    // Buttons run their actions on click; radios, checkboxes, selects and cells on change.
    if (control.dataset.action && control.tagName !== 'BUTTON') return this.runAction(control);
    if (control.dataset.path) {
      const path = readPath(control);
      const read = readField(control);
      if (!path) return;
      if (!read.ok) {
        this.editError = { control: control.id, errors: [read.error], value: control.value };
        this.render();
        return;
      }
      return this.edit(control.id, setField(config, path, read.value));
    }
    switch (control.id) {
      case 'interaction-select':
        return this.store.setFocus({ interaction: Number(control.value), effect: 0 });
      case 'effect-select': {
        const slot = effectSlots(config, focus.interaction)[Number(control.value)];
        if (slot) this.store.setFocus(slot);
        return;
      }
      case 'split-type':
        return this.edit(control.id, setSplitType(config, focus, control.value));
      case 'sequence-offset': {
        const value = Number(control.value);
        if (control.value !== '' && Number.isFinite(value) && value >= 0)
          this.edit(control.id, setSequenceOffset(config, focus, value));
        return;
      }
      case 'range-start-name':
      case 'range-start-offset':
      case 'range-end-name':
      case 'range-end-offset':
        return this.changeRange(control.id.startsWith('range-start') ? 'rangeStart' : 'rangeEnd');
      case 'a11y-off':
        return this.store.setA11yTriggers(!(control as HTMLInputElement).checked);
      case 'trigger-event':
        return this.chooseTrigger(control.value);
      case 'trigger-source':
        if (control.value) this.edit(control.id, setSource(config, focus, lessonId, control.value));
        return;
      case 'target-element':
        if (control.value) this.edit(control.id, setTarget(config, focus, lessonId, control.value));
        return;
      case 'scale': {
        const value = Number(control.value);
        if (control.value !== '' && Number.isFinite(value) && value > 0)
          this.edit(control.id, setScale(config, focus, value));
        return;
      }
      case 'duration': {
        const value = Number(control.value);
        if (control.value !== '' && Number.isFinite(value) && value >= 0)
          this.edit(control.id, setEffectField(config, focus, 'duration', value));
        return;
      }
      case 'easing':
        return this.edit(control.id, setEffectField(config, focus, 'easing', control.value));
      case 'reduced-motion':
        return this.store.setReducedMotion((control as HTMLInputElement).checked);
    }
  };
}

/** A label in running text: "the card", but "each link" and "the list" as they are. */
function theLabel(label: string): string {
  return /^(each|the) /.test(label) ? label : `the ${label.toLowerCase()}`;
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
