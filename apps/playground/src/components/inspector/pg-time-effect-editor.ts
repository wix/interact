import { SubEditor, type EditorBinding } from './binding';
import { mountForm, options, type FieldSpec } from './form';

export const FILL_OPTIONS = options(['none', 'forwards', 'backwards', 'both']);
export const COMPOSITE_OPTIONS = options(['replace', 'add', 'accumulate']);

export const TRIGGER_TYPE_OPTIONS = [
  { value: 'once', label: 'once: play the first time only' },
  { value: 'repeat', label: 'repeat: restart every time' },
  { value: 'alternate', label: 'alternate: play, then reverse' },
  { value: 'state', label: 'state: play and pause' },
];

export function defaultTriggerType(trigger: string | undefined): string {
  return trigger === 'viewEnter' || trigger === 'animationEnd' ? 'once' : 'alternate';
}

/** Shared playback fields of time and scrub effects. */
export function playbackSpecs(): FieldSpec[] {
  return [
    { type: 'easing', key: 'easing', label: 'Easing', placeholder: 'linear', wide: true },
    {
      type: 'number',
      key: 'iterations',
      label: 'Iterations',
      min: 0,
      step: 1,
      placeholder: '1',
      help: '0 repeats forever.',
    },
    { type: 'select', key: 'fill', label: 'Fill', unset: 'Default (none)', options: FILL_OPTIONS },
    { type: 'bool', key: 'alternate', label: 'Alternate direction', defaultValue: false },
    { type: 'bool', key: 'reversed', label: 'Reversed', defaultValue: false },
    {
      type: 'select',
      key: 'composite',
      label: 'Composite',
      unset: 'Default (replace)',
      options: COMPOSITE_OPTIONS,
      help: 'How this effect combines with others on the same property.',
    },
  ];
}

/** How a time effect or sequence responds each time its trigger fires (`triggerType`). */
export function playsSpec(trigger: string | undefined, help?: string): FieldSpec {
  return {
    type: 'select',
    key: 'triggerType',
    label: 'Plays',
    unset: trigger ? `Default (${defaultTriggerType(trigger)})` : 'Default',
    options: TRIGGER_TYPE_OPTIONS,
    wide: true,
    help:
      help ??
      (trigger === 'animationEnd'
        ? 'Starts after the effect named in the trigger ends.'
        : 'How it responds when the trigger fires again.'),
  };
}

/** Timing of a time effect: duration, delay and playback. How the trigger plays it is under Trigger. */
export class PgTimeEffectEditor extends SubEditor {
  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.firstElementChild) root.innerHTML = '<div class="form"></div>';
    const specs: FieldSpec[] = [
      { type: 'number', key: 'duration', label: 'Duration', unit: 'ms', min: 0, step: 50 },
      { type: 'number', key: 'delay', label: 'Delay', unit: 'ms', step: 50, placeholder: '0' },
      ...playbackSpecs(),
    ];
    mountForm(root.firstElementChild as HTMLElement, specs, binding.form());
  }
}

customElements.define('pg-time-effect-editor', PgTimeEffectEditor);
