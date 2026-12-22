import { SubEditor, type EditorBinding } from './binding';
import { mountForm, options, type FieldSpec } from './form';
import { store } from '../../store/PlaygroundStore';
import { setScrollPreview } from '../../store/actions';
import { EFFECT_KIND_LABELS, effectKind, type Obj } from '../../model/entities';

function paramSpecs(trigger: string, binding: EditorBinding): FieldSpec[] {
  switch (trigger) {
    case 'viewEnter':
      return [
        {
          type: 'number',
          key: 'threshold',
          label: 'Visible amount',
          min: 0,
          max: 1,
          step: 0.05,
          placeholder: '0',
          help: '0 to 1: how much of the element must be visible.',
        },
        {
          type: 'text',
          key: 'inset',
          label: 'Viewport inset',
          placeholder: '-10% 0px',
          mono: true,
          help: 'Like IntersectionObserver rootMargin.',
        },
        {
          type: 'bool',
          key: 'useSafeViewEnter',
          label: 'Safe for tall elements',
          defaultValue: false,
          help: 'Also fires when the element is taller than the viewport.',
          wide: true,
        },
      ];
    case 'pointerMove':
      return [
        {
          type: 'select',
          key: 'hitArea',
          label: 'Tracks the pointer over',
          unset: 'Default (self)',
          options: [
            { value: 'self', label: 'self: the element' },
            { value: 'root', label: 'root: the whole page' },
          ],
        },
        {
          type: 'select',
          key: 'axis',
          label: 'Axis',
          unset: 'Both (x and y)',
          options: options(['x', 'y']),
          help: 'Keyframe effects follow one axis; presets use both.',
        },
      ];
    case 'animationEnd': {
      const effects = binding.state.config.effects ?? {};
      return [
        {
          type: 'select',
          key: 'effectId',
          label: 'After this shared effect ends',
          unset: 'Choose an effect',
          options: Object.keys(effects).map((id) => {
            const kind = effectKind(effects[id] as Obj);
            return {
              value: id,
              label: `${id}${kind ? ` (${EFFECT_KIND_LABELS[kind].toLowerCase()})` : ''}`,
            };
          }),
          wide: true,
          help: Object.keys(effects).length
            ? undefined
            : 'Make an effect shared first, so it has an id to wait for.',
        },
      ];
    }
    default:
      return [];
  }
}

/** Trigger parameters, plus preview settings for scroll triggers. */
export class PgTriggerEditor extends SubEditor {
  protected update(binding: EditorBinding): void {
    const root = this.shadowRoot!;
    if (!root.querySelector('.params')) {
      root.innerHTML = `
        <div class="form params"></div>
        <div class="card scroll" style="margin-top: var(--pg-space-3)">
          <div class="section-title">Scroll preview</div>
          <div class="form preview"></div>
        </div>`;
    }
    const values = binding.ctx.values;
    const trigger = String(values.trigger ?? '');
    const params = (values.params as Obj | undefined) ?? {};
    const specs = paramSpecs(trigger, binding);
    mountForm(
      root.querySelector('.params')!,
      specs.length
        ? specs
        : [
            {
              type: 'note',
              html: 'This trigger has no parameters. Playback is set on each effect.',
            },
          ],
      {
        ...binding.form(params, ['params']),
        onChange: (key, value) => {
          const next: Obj = { ...params, [key[0]]: value };
          if (value === undefined) delete next[key[0]];
          binding.write(['params'], Object.keys(next).length ? next : undefined);
        },
      },
    );

    const scroll = root.querySelector<HTMLElement>('.scroll')!;
    scroll.hidden = trigger !== 'viewEnter' && trigger !== 'viewProgress';
    if (scroll.hidden) return;
    const preview = binding.state.scrollPreview;
    mountForm(
      root.querySelector('.preview')!,
      [
        {
          type: 'number',
          key: 'stageHeight',
          label: 'Stage height',
          unit: '×',
          min: 1,
          max: 10,
          step: 0.5,
        },
        {
          type: 'select',
          key: 'stick',
          label: 'Stick content',
          unset: 'No',
          options: [
            { value: 'top', label: 'To the top' },
            { value: 'bottom', label: 'To the bottom' },
          ],
        },
        {
          type: 'number',
          key: 'offset',
          label: 'Sticky offset',
          unit: 'px',
          step: 10,
          disabled: preview.stickyTop == null && preview.stickyBottom == null,
        },
      ],
      {
        values: {
          stageHeight: preview.stageHeight,
          stick:
            preview.stickyTop != null ? 'top' : preview.stickyBottom != null ? 'bottom' : undefined,
          offset: preview.stickyTop ?? preview.stickyBottom,
        },
        onChange: ([key], value) => {
          const offset = preview.stickyTop ?? preview.stickyBottom ?? 0;
          if (key === 'stageHeight')
            store.dispatch(setScrollPreview({ stageHeight: Number(value ?? 3) }));
          else if (key === 'stick')
            store.dispatch(
              setScrollPreview({
                stickyTop: value === 'top' ? offset : undefined,
                stickyBottom: value === 'bottom' ? offset : undefined,
              }),
            );
          else if (preview.stickyTop != null)
            store.dispatch(setScrollPreview({ stickyTop: Number(value ?? 0) }));
          else store.dispatch(setScrollPreview({ stickyBottom: Number(value ?? 0) }));
        },
      },
    );
  }
}

customElements.define('pg-trigger-editor', PgTriggerEditor);
