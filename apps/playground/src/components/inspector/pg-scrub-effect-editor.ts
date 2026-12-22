import { SubEditor, type EditorBinding } from './binding';
import { mountForm, options, type FieldSpec } from './form';
import { playbackSpecs } from './pg-time-effect-editor';

const RANGE_NAMES = ['cover', 'contain', 'entry', 'exit', 'entry-crossing', 'exit-crossing'];
const SCRUB_EASINGS = ['linear', 'hardBackOut', 'easeOut', 'elastic', 'bounce'];

function rangeSpecs(
  key: 'rangeStart' | 'rangeEnd',
  label: string,
  defaultOffset: string,
): FieldSpec[] {
  return [
    {
      type: 'select',
      key: [key, 'name'],
      label: `${label} range`,
      unset: 'Default (cover)',
      options: options(RANGE_NAMES),
    },
    {
      type: 'length',
      key: [key, 'offset'],
      label: `${label} offset`,
      placeholder: defaultOffset,
    },
  ];
}

/** Progress-driven effects: the scroll range for viewProgress, centering and smoothing for pointerMove. */
export class PgScrubEffectEditor extends SubEditor {
  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.firstElementChild) root.innerHTML = '<div class="form"></div>';
    const trigger = binding.ctx.trigger?.value;
    const scroll = trigger !== 'pointerMove';
    const pointer = trigger !== 'viewProgress';
    const keyframePayload = !binding.ctx.values.namedEffect;

    const specs: FieldSpec[] = [];
    if (scroll)
      specs.push(
        { type: 'heading', label: 'Scroll range' },
        ...rangeSpecs('rangeStart', 'Start', '0%'),
        ...rangeSpecs('rangeEnd', 'End', '100%'),
        {
          type: 'note',
          html: 'Ranges are relative to the element crossing the viewport, like CSS <code>animation-range</code>.',
        },
      );
    if (pointer)
      specs.push(
        { type: 'heading', label: 'Pointer' },
        {
          type: 'bool',
          key: 'centeredToTarget',
          label: 'Center on target',
          defaultValue: false,
          help: 'Progress 0.5 is the center of the target element.',
          wide: true,
        },
        {
          type: 'number',
          key: 'transitionDuration',
          label: 'Smoothing',
          unit: 'ms',
          min: 0,
          step: 50,
          placeholder: '0',
          disabled: !keyframePayload,
          help: keyframePayload ? undefined : 'Presets apply their own smoothing.',
        },
        {
          type: 'select',
          key: 'transitionEasing',
          label: 'Smoothing easing',
          unset: 'Default (linear)',
          options: options(SCRUB_EASINGS),
          disabled: !keyframePayload,
        },
      );
    specs.push({ type: 'heading', label: 'Playback' }, ...playbackSpecs());
    mountForm(root.firstElementChild as HTMLElement, specs, binding.form());
  }
}

customElements.define('pg-scrub-effect-editor', PgScrubEffectEditor);
