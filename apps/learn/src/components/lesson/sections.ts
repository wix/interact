import type { InteractConfig } from '@wix/interact';
import {
  effectEntry,
  effectFieldPath,
  interactionAt,
  resolvedEffect,
  sequenceAt,
  sequencePath,
  splitTextAt,
  type Focus,
} from '../../model/draft';
import {
  CONDITION_TYPES,
  PRESETS,
  effectIds,
  effectKind,
  effectivePolicy,
  getPreset,
  keyframeRows,
  keyframes,
  motionSource,
  pluginUses,
  policyLevels,
  presetCategories,
  transitionFormat,
  transitionRows,
  transitionRowsPath,
  triggerDef,
  usesPresets,
  type PresetParam,
} from '../../model/options';
import { getAt, isObj, type ConfigPath, type Obj } from '../../model/paths';
import { esc, prose } from '../../utils/dom';
import { fieldHtml, type FieldSpec } from './fields';

/**
 * The expandable sections of the guided editor: the options a lesson reaches past its main
 * question. Each renders from the draft, so it always shows what runs; each field writes its own
 * location (see `fields.ts`), and the few structural edits are buttons with `data-action`.
 */
export interface SectionContext {
  config: InteractConfig;
  focus: Focus;
  /** Sections the learner opened, kept across renders. */
  open: ReadonlySet<string>;
}

function details(ctx: SectionContext, id: string, title: string, body: string): string {
  if (!body.trim()) return '';
  return `<details class="learn-more" data-section="${id}"${ctx.open.has(id) ? ' open' : ''}>
    <summary>${esc(title)}</summary>
    <div class="learn-more-body">${body}</div>
  </details>`;
}

function field(spec: FieldSpec, config: InteractConfig, path: ConfigPath): string {
  return fieldHtml(spec, path, getAt(config, path));
}

const EASING_OPTIONS = [
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'cubic-bezier(0.22, 1, 0.36, 1)',
];

/* ------------------------------------------------------------------ trigger */

/** The parameters of the interaction's trigger that the lessons reach. */
export function triggerParams(ctx: SectionContext): string {
  const { config, focus } = ctx;
  const interaction = interactionAt(config, focus);
  const trigger = interaction?.trigger;
  const base: ConfigPath = ['interactions', focus.interaction, 'params'];
  switch (trigger) {
    case 'viewEnter':
      return [
        field(
          {
            id: 'param-threshold',
            label: 'Threshold: how much must show, 0 to 1',
            kind: 'number',
            min: 0,
            max: 1,
            step: 0.05,
            placeholder: '0.2',
            help: '`params.threshold`. 0.4 waits until 40% of the source is in view; left out, it is 0.2.',
          },
          config,
          [...base, 'threshold'],
        ),
        field(
          {
            id: 'param-inset',
            label: 'Inset: shrink the viewport by',
            kind: 'text',
            placeholder: '-10%',
            help: '`params.inset`, a CSS length. A negative inset fires later, further inside the viewport.',
          },
          config,
          [...base, 'inset'],
        ),
      ].join('');
    case 'pointerMove':
      return [
        field(
          {
            id: 'param-hit-area',
            label: 'Hit area: where the pointer counts',
            kind: 'select',
            options: [
              ['self', 'self: over the source only'],
              ['root', 'root: anywhere on the page'],
            ],
            unset: 'Default (root)',
          },
          config,
          [...base, 'hitArea'],
        ),
        field(
          {
            id: 'param-axis',
            label: 'Axis: which pointer movement drives keyframes',
            kind: 'select',
            options: [
              ['x', 'x: left to right'],
              ['y', 'y: top to bottom'],
            ],
            unset: 'Default (y)',
            help: '`params.axis` maps one direction of the pointer onto the keyframes.',
          },
          config,
          [...base, 'axis'],
        ),
      ].join('');
    case 'animationEnd':
      return field(
        {
          id: 'param-effect-id',
          label: 'Waits for the effect',
          kind: 'select',
          options: effectIds(config),
          unset: 'Choose an effect',
          help: '`params.effectId`: the id of the effect whose end starts this interaction.',
        },
        config,
        [...base, 'effectId'],
      );
    default:
      return '';
  }
}

/**
 * What switching triggers will replace, shown before anything is: the learner applies or keeps
 * the current trigger.
 */
export function triggerConfirm(trigger: string, notes: string[], blocked?: string): string {
  const label = triggerDef(trigger)?.label ?? trigger;
  if (blocked)
    return `<div class="learn-confirm" role="group" aria-labelledby="trigger-confirm-text">
      <p id="trigger-confirm-text">${prose(`\`${trigger}\` cannot be used here yet. ${blocked}`)}</p>
      <button type="button" class="learn-button learn-button--secondary" data-action="trigger-cancel" id="trigger-cancel">OK</button>
    </div>`;
  return `<div class="learn-confirm" role="group" aria-labelledby="trigger-confirm-text">
    <p id="trigger-confirm-text">Switch to ${esc(label)}? It changes more than the trigger:</p>
    <ul class="learn-changes">${notes.map((n) => `<li>${prose(n)}</li>`).join('')}</ul>
    <button type="button" class="learn-button" data-action="trigger-apply" id="trigger-apply">Switch</button>
    <button type="button" class="learn-button learn-button--secondary" data-action="trigger-cancel" id="trigger-cancel">Keep the current trigger</button>
  </div>`;
}

/* ------------------------------------------------------------------ address */

/**
 * An address written by hand: a key, a selector inside it, or a list. The scene list above sets
 * all four at once; this is for addresses the scene list does not name.
 */
export function addressSection(
  ctx: SectionContext,
  role: 'source' | 'target',
  path: ConfigPath,
): string {
  const node = getAt(ctx.config, path);
  if (!isObj(node)) return '';
  const spec = (name: string, label: string, help: string, placeholder = ''): string =>
    field(
      { id: `${role}-${name}`, label, kind: 'text', mono: true, placeholder, help },
      ctx.config,
      [...path, name],
    );
  const body = [
    spec(
      'key',
      'key',
      role === 'source'
        ? 'The `data-interact-key` of the element that listens. Required.'
        : 'The `data-interact-key` of the element that changes. Leave it out to use the source.',
    ),
    spec('selector', 'selector', 'A CSS selector inside the keyed element.', '.media'),
    spec(
      'listContainer',
      'listContainer',
      'A list inside the keyed element: each child is a separate item.',
      '.list',
    ),
    spec(
      'listItemSelector',
      'listItemSelector',
      'Which children of the list count as items.',
      '.item',
    ),
  ].join('');
  return details(
    ctx,
    `address-${role}`,
    role === 'source'
      ? 'Address the source by key, selector or list'
      : 'Address the target by key, selector or list',
    body,
  );
}

/* ---------------------------------------------------------------- SplitText */

/** The serializable SplitText options the text lesson needs, under Target. */
export function splitTextSection(ctx: SectionContext): string {
  const split = splitTextAt(ctx.config, ctx.focus);
  if (!split) return '';
  const base: ConfigPath = ['interactions', ctx.focus.interaction, '$splitText'];
  const specs: FieldSpec[] = [
    {
      id: 'split-container',
      label: 'Text container',
      kind: 'text',
      mono: true,
      placeholder: '.title',
      help: 'A selector for the text to split, inside the source.',
    },
    {
      id: 'split-hide',
      label: 'Hide until split',
      kind: 'bool',
      unset: 'Default (no)',
      help: '`hideUntilReady` keeps the text hidden until it is split, so it never flashes whole.',
    },
    {
      id: 'split-aria',
      label: 'Accessibility',
      kind: 'select',
      options: ['auto', 'none'],
      unset: 'Default (auto)',
      help: '`auto` hides the parts from screen readers and keeps the text readable whole.',
    },
    {
      id: 'split-preserve',
      label: 'Keep a hidden copy of the text',
      kind: 'bool',
      unset: 'Default (yes)',
    },
    {
      id: 'split-glue',
      label: 'Punctuation',
      kind: 'select',
      options: [
        ['adjacent', 'adjacent: glued to its word'],
        ['none', 'none: parts of its own'],
      ],
      unset: 'Default (adjacent)',
    },
    {
      id: 'split-nested',
      label: 'Nested markup',
      kind: 'nested',
      mono: true,
      placeholder: 'preserve',
      help: '`preserve`, `flatten`, or how many levels of inline markup to keep.',
    },
    {
      id: 'split-content',
      label: 'data-content attribute',
      kind: 'select',
      options: ['both', 'none', 'attribute-only'],
      unset: 'Default (both)',
    },
    {
      id: 'split-indexing',
      label: 'Index custom properties',
      kind: 'bool',
      unset: 'Default (yes)',
      help: '`partIndexing` sets `--word-index` and the like on each part, for CSS staggers.',
    },
  ];
  const names = [
    'container',
    'hideUntilReady',
    'aria',
    'preserveText',
    'wordGlue',
    'nested',
    'contentAttribute',
    'partIndexing',
  ];
  const body = specs.map((spec, i) => field(spec, ctx.config, [...base, names[i]])).join('');
  return details(ctx, 'splittext', 'SplitText options', body);
}

/* ------------------------------------------------------------------ effect */

function presetParamSpec(param: PresetParam): FieldSpec {
  const fallback =
    param.default === undefined
      ? ''
      : isObj(param.default)
        ? `${param.default.value}${param.default.unit === 'percentage' ? '%' : (param.default.unit ?? '')}`
        : String(param.default);
  const id = `preset-${param.name}`;
  switch (param.type) {
    case 'enum':
      return {
        id,
        label: param.name,
        kind: 'select',
        options: (param.values ?? []).map(String),
        unset: fallback ? `Default (${fallback})` : 'Not set',
      };
    case 'bool':
      return {
        id,
        label: param.name,
        kind: 'bool',
        unset: fallback ? `Default (${fallback === 'true' ? 'yes' : 'no'})` : 'Not set',
      };
    case 'number':
      return {
        id,
        label: param.name,
        kind: 'number',
        min: param.min,
        max: param.max,
        step: param.int ? 1 : 'any',
        placeholder: fallback,
        help:
          param.min !== undefined || param.max !== undefined
            ? `From ${param.min ?? '−∞'} to ${param.max ?? '∞'}.`
            : undefined,
      };
    case 'length':
    case 'lengthObject':
      return {
        id,
        label: param.name,
        kind: 'length',
        placeholder: fallback,
        help: 'A length such as 200px or 50%.',
      };
    case 'angle':
      return {
        id,
        label: param.name,
        kind: 'angle',
        placeholder: fallback,
        help: 'Degrees, or top, right, bottom or left.',
      };
    default:
      return { id, label: param.name, kind: 'text', placeholder: fallback };
  }
}

function presetBody(ctx: SectionContext, effect: Obj, trigger: unknown): string {
  const named = effect.namedEffect as Obj;
  const categories = presetCategories(trigger);
  const current = String(named.type ?? '');
  const groups = categories
    .map((category) => {
      const items = PRESETS.filter((p) => p.category === category);
      return `<optgroup label="${esc(category)}">${items
        .map(
          (p) =>
            `<option value="${esc(p.name)}"${p.name === current ? ' selected' : ''}>${esc(p.name)}</option>`,
        )
        .join('')}</optgroup>`;
    })
    .join('');
  const preset = getPreset(current);
  const fits = preset && categories.includes(preset.category);
  const unknown = !fits
    ? `<option value="${esc(current)}" selected>${esc(current || 'Choose a preset')}</option>`
    : '';
  const path = effectFieldPath(ctx.config, ctx.focus, 'namedEffect');
  const params = (preset?.params ?? [])
    .map((param) => field(presetParamSpec(param), ctx.config, [...path, param.name]))
    .join('');
  return `<div class="learn-field">
      <label for="preset-type">Preset</label>
      <select id="preset-type" data-action="preset-type">${unknown}${groups}</select>
      <p class="learn-hint">${prose(
        fits
          ? `\`namedEffect.type\`. The list holds the ${categories.join(' and ').toLowerCase()} presets, the ones \`${String(trigger)}\` can run. Picking another drops this one’s parameters: presets do not share them.`
          : `\`${current}\` is not a preset \`${String(trigger)}\` runs here. Pick one from the list.`,
      )}</p>
    </div>
    ${params || (preset ? '<p class="learn-hint">This preset has no parameters.</p>' : '')}`;
}

function keyframesBody(ctx: SectionContext): string {
  const frames = keyframes(ctx.config, ctx.focus);
  if (!frames) return '';
  const rows = keyframeRows(frames);
  const namePath = [...effectFieldPath(ctx.config, ctx.focus, 'keyframeEffect'), 'name'];
  const headers = frames
    .map((_, i) => (i === 0 ? 'From' : i === frames.length - 1 ? 'To' : `Keyframe ${i + 1}`))
    .map((h) => `<th scope="col">${h}</th>`)
    .join('');
  const body = rows
    .map(
      (row) => `<tr>
        <th scope="row"><code>${esc(row.property)}</code></th>
        ${row.values
          .map(
            (value, frame) =>
              `<td><input type="text" id="kf-${frame}-${esc(row.property)}" class="learn-mono" spellcheck="false" data-action="kf-value" data-frame="${frame}" data-prop="${esc(row.property)}" aria-label="${esc(row.property)}, ${frame === 0 ? 'from' : frame === frames.length - 1 ? 'to' : `keyframe ${frame + 1}`}" value="${esc(value ?? '')}"></td>`,
          )
          .join('')}
        <td><button type="button" class="learn-icon-button" id="kf-remove-${esc(row.property)}" data-action="kf-remove" data-prop="${esc(row.property)}" aria-label="Stop animating ${esc(row.property)}">Remove</button></td>
      </tr>`,
    )
    .join('');
  return `${field(
    {
      id: 'keyframes-name',
      label: 'Keyframes name',
      kind: 'text',
      mono: true,
      help: 'Generated CSS names its `@keyframes` after it, so keep it unique on the page.',
    },
    ctx.config,
    namePath,
  )}
    <table class="learn-keyframes">
      <caption>Keyframe properties</caption>
      <thead><tr><th scope="col">Property</th>${headers}<td></td></tr></thead>
      <tbody>${body}</tbody>
    </table>
    <fieldset class="learn-add-row">
      <legend>Animate another property</legend>
      <div class="learn-field"><label for="kf-new-prop">Property</label><input id="kf-new-prop" data-keep class="learn-mono" placeholder="rotate" spellcheck="false"></div>
      <div class="learn-field"><label for="kf-new-from">From</label><input id="kf-new-from" data-keep class="learn-mono" placeholder="0deg" spellcheck="false"></div>
      <div class="learn-field"><label for="kf-new-to">To</label><input id="kf-new-to" data-keep class="learn-mono" placeholder="8deg" spellcheck="false"></div>
      <button type="button" class="learn-button learn-button--secondary learn-button--small" data-action="kf-add" id="kf-add">Add property</button>
    </fieldset>`;
}

function transitionBody(ctx: SectionContext, effect: Obj): string {
  const format = transitionFormat(effect);
  const rows = transitionRows(effect);
  const rowsPath = transitionRowsPath(ctx.config, ctx.focus)!;
  const actionPath = effectFieldPath(ctx.config, ctx.focus, 'stateAction');
  const perProperty = format === 'transitionProperties';
  const timingPath = effectFieldPath(ctx.config, ctx.focus, 'transition');
  const timing = (prefix: string, base: ConfigPath, label = '') =>
    [
      field(
        {
          id: `${prefix}-duration`,
          label: `${label}Duration, in ms`,
          kind: 'number',
          min: 0,
          step: 50,
        },
        ctx.config,
        [...base, 'duration'],
      ),
      field(
        { id: `${prefix}-delay`, label: `${label}Delay, in ms`, kind: 'number', min: 0, step: 50 },
        ctx.config,
        [...base, 'delay'],
      ),
      field(
        {
          id: `${prefix}-easing`,
          label: `${label}Easing`,
          kind: 'select',
          options: EASING_OPTIONS,
        },
        ctx.config,
        [...base, 'easing'],
      ),
    ].join('');
  const list = rows
    .map(
      (row, i) => `<li class="learn-style-row">
        ${field({ id: `style-${i}-name`, label: 'Property', kind: 'text', mono: true }, ctx.config, [...rowsPath, i, 'name'])}
        ${field({ id: `style-${i}-value`, label: 'Value', kind: 'text', mono: true }, ctx.config, [...rowsPath, i, 'value'])}
        ${perProperty ? timing(`style-${i}`, [...rowsPath, i]) : ''}
        <button type="button" class="learn-icon-button" id="style-${i}-remove" data-action="style-remove" data-index="${i}" aria-label="Remove ${esc(row.name)}">Remove</button>
      </li>`,
    )
    .join('');
  return `${field(
    {
      id: 'state-action',
      label: 'State action: what the trigger does to the styles',
      kind: 'select',
      options: [
        ['toggle', 'toggle: on, then off again'],
        ['add', 'add: turn them on'],
        ['remove', 'remove: turn them off'],
        ['clear', 'clear: drop every state'],
      ],
      unset: 'Default (toggle)',
    },
    ctx.config,
    actionPath,
  )}
    <fieldset class="learn-choice">
      <legend>Timing format</legend>
      <label><input type="radio" name="transition-format" id="format-transition" value="transition" data-action="transition-format"${perProperty ? '' : ' checked'}> One timing for every property <code>transition</code></label>
      <label><input type="radio" name="transition-format" id="format-properties" value="transitionProperties" data-action="transition-format"${perProperty ? ' checked' : ''}> A timing per property <code>transitionProperties</code></label>
    </fieldset>
    <p class="learn-hint">${prose(
      perProperty
        ? rows.length > 1
          ? 'Going back to one timing keeps the first property’s duration, delay and easing; the others lose theirs.'
          : 'Going back to one timing keeps this property’s timing for all.'
        : 'A timing per property copies this timing to each property.',
    )}</p>
    ${perProperty ? '' : timing('transition', timingPath)}
    <ul class="learn-style-rows">${list}</ul>
    <fieldset class="learn-add-row">
      <legend>Transition another property</legend>
      <div class="learn-field"><label for="style-new-name">Property</label><input id="style-new-name" data-keep class="learn-mono" placeholder="opacity" spellcheck="false"></div>
      <div class="learn-field"><label for="style-new-value">Value</label><input id="style-new-value" data-keep class="learn-mono" placeholder="0.6" spellcheck="false"></div>
      <button type="button" class="learn-button learn-button--secondary learn-button--small" data-action="style-add" id="style-add">Add property</button>
    </fieldset>`;
}

/** What moves: keyframes, a preset, or styles a state transition sets. */
export function motionSection(ctx: SectionContext): string {
  const effect = resolvedEffect(ctx.config, ctx.focus);
  const source = motionSource(effect);
  if (!effect || !source) return '';
  const trigger = interactionAt(ctx.config, ctx.focus)?.trigger;
  const kinds = triggerDef(trigger)?.kinds ?? [];
  const choice = (value: string, label: string, code: string) =>
    `<label><input type="radio" name="motion-source" id="motion-${value}" value="${value}" data-action="motion-source"${source === value ? ' checked' : ''}> ${label} <code>${code}</code></label>`;
  const body = `<fieldset class="learn-choice">
      <legend>Say what moves with</legend>
      ${choice('keyframes', 'Keyframes', 'keyframeEffect')}
      ${choice('preset', 'A preset', 'namedEffect')}
      ${kinds.includes('state') || source === 'transition' ? choice('transition', 'Styles to transition to', 'transition') : ''}
      <p class="learn-hint">Switching replaces what the effect has now; Undo brings it back.</p>
    </fieldset>
    ${source === 'keyframes' ? keyframesBody(ctx) : source === 'preset' ? presetBody(ctx, effect, trigger) : transitionBody(ctx, effect)}`;
  return details(ctx, 'motion', 'Keyframes, preset or transition', body);
}

/** The clock of a time effect, past its duration and easing. */
export function timingSection(ctx: SectionContext): string {
  const effect = resolvedEffect(ctx.config, ctx.focus);
  if (effectKind(effect) !== 'time') return '';
  const at = (name: string) => effectFieldPath(ctx.config, ctx.focus, name);
  const body = [
    field(
      {
        id: 'trigger-type',
        label: 'Each time the trigger fires',
        kind: 'select',
        options: [
          ['once', 'once: play the first time only'],
          ['repeat', 'repeat: play from the start'],
          ['alternate', 'alternate: play forward, then back'],
          ['state', 'state: play, then pause'],
        ],
        unset: 'Default (once for scrolling into view or another effect ending, else alternate)',
        help: '`triggerType`.',
      },
      ctx.config,
      at('triggerType'),
    ),
    field(
      { id: 'delay', label: 'Delay, in ms', kind: 'number', min: 0, step: 50 },
      ctx.config,
      at('delay'),
    ),
    field(
      { id: 'iterations', label: 'Iterations', kind: 'number', min: 1, step: 1, placeholder: '1' },
      ctx.config,
      at('iterations'),
    ),
    field(
      {
        id: 'alternate',
        label: 'Alternate direction each iteration',
        kind: 'bool',
        unset: 'Default (no)',
      },
      ctx.config,
      at('alternate'),
    ),
    field(
      { id: 'reversed', label: 'Play reversed', kind: 'bool', unset: 'Default (no)' },
      ctx.config,
      at('reversed'),
    ),
    field(
      {
        id: 'fill',
        label: 'Fill: keep the keyframes before and after',
        kind: 'select',
        options: ['none', 'forwards', 'backwards', 'both'],
      },
      ctx.config,
      at('fill'),
    ),
  ].join('');
  return details(ctx, 'timing', 'Timing', body);
}

/** How a pointer effect follows: centered on the target, and smoothed. */
export function pointerSection(ctx: SectionContext): string {
  if (interactionAt(ctx.config, ctx.focus)?.trigger !== 'pointerMove') return '';
  if (!effectEntry(ctx.config, ctx.focus)) return '';
  const at = (name: string) => effectFieldPath(ctx.config, ctx.focus, name);
  const body = [
    field(
      {
        id: 'smooth-duration',
        label: 'Smoothing, in ms',
        kind: 'number',
        min: 0,
        step: 50,
        help: '`transitionDuration`: how long the effect takes to catch up with the pointer.',
      },
      ctx.config,
      at('transitionDuration'),
    ),
    field(
      {
        id: 'smooth-easing',
        label: 'Smoothing easing',
        kind: 'select',
        options: ['linear', 'easeOut', 'hardBackOut', 'elastic', 'bounce'],
      },
      ctx.config,
      at('transitionEasing'),
    ),
    field(
      {
        id: 'centered',
        label: 'Centered on the target',
        kind: 'bool',
        unset: 'Default (no)',
        help: '`centeredToTarget`: progress is 50% with the pointer over the target’s center, not the source’s.',
      },
      ctx.config,
      at('centeredToTarget'),
    ),
  ].join('');
  return details(ctx, 'pointer', 'Pointer smoothing', body);
}

/** The sequence the focused effect plays in, past its stagger. */
export function sequenceSection(ctx: SectionContext): string {
  const path = sequencePath(ctx.focus);
  if (!path || !sequenceAt(ctx.config, ctx.focus)) return '';
  const body = [
    field(
      {
        id: 'sequence-delay',
        label: 'Delay before the first, in ms',
        kind: 'number',
        min: 0,
        step: 50,
      },
      ctx.config,
      [...path, 'delay'],
    ),
    field(
      {
        id: 'sequence-offset-easing',
        label: 'Stagger easing',
        kind: 'select',
        options: ['linear', 'ease-in', 'ease-out', 'ease-in-out'],
        help: '`offsetEasing` spreads the offsets: `ease-out` bunches the first parts together.',
      },
      ctx.config,
      [...path, 'offsetEasing'],
    ),
    field(
      {
        id: 'sequence-trigger-type',
        label: 'Each time the trigger fires',
        kind: 'select',
        options: ['once', 'repeat', 'alternate', 'state'],
        unset: 'Default (from the trigger)',
      },
      ctx.config,
      [...path, 'triggerType'],
    ),
  ].join('');
  return details(ctx, 'sequence', 'Sequence', body);
}

/** Named conditions the effect must meet: a media query or a selector. */
export function conditionsSection(ctx: SectionContext): string {
  const entry = effectEntry(ctx.config, ctx.focus);
  if (!entry) return '';
  const applied = Array.isArray(entry.conditions) ? (entry.conditions as string[]) : [];
  const defined = Object.entries(ctx.config.conditions ?? {});
  const list = defined.length
    ? `<ul class="learn-checks">${defined
        .map(
          ([name, condition], i) =>
            `<li><label class="learn-check"><input type="checkbox" id="condition-${i}" data-action="condition-toggle" data-name="${esc(name)}"${applied.includes(name) ? ' checked' : ''}> <code>${esc(name)}</code> <span class="learn-hint">${esc(condition.type)}: <code>${esc(condition.predicate)}</code></span></label></li>`,
        )
        .join('')}</ul>`
    : '<p class="learn-hint">The config defines no conditions yet.</p>';
  const body = `${list}
    <fieldset class="learn-add-row">
      <legend>Define a condition and apply it</legend>
      <div class="learn-field"><label for="condition-new-name">Name</label><input id="condition-new-name" data-keep class="learn-mono" placeholder="desktop" spellcheck="false"></div>
      <div class="learn-field"><label for="condition-new-type">Type</label><select id="condition-new-type" data-keep>${CONDITION_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')}</select></div>
      <div class="learn-field"><label for="condition-new-predicate">Predicate</label><input id="condition-new-predicate" data-keep class="learn-mono" placeholder="(min-width: 1000px)" spellcheck="false"></div>
      <button type="button" class="learn-button learn-button--secondary learn-button--small" data-action="condition-add" id="condition-add">Add condition</button>
    </fieldset>
    <p class="learn-hint">${prose('A `media` condition is a media query on the window; a `selector` condition is a selector the element must match. There is no `container` choice: Interact does not evaluate container conditions yet, so one would never limit the motion.')}</p>`;
  return details(ctx, 'conditions', 'Conditions', body);
}

/** Where the reduced-motion policy is set, and which one applies. */
export function policySection(ctx: SectionContext): string {
  const levels = policyLevels(ctx.config, ctx.focus);
  if (!effectEntry(ctx.config, ctx.focus)) return '';
  const ids = Object.keys(ctx.config.effects ?? {});
  const options: [string, string][] = [
    ['collapse', 'collapse: jump to the end state'],
    ['ignore', 'ignore: animate anyway'],
    ['cancel', 'cancel: do not run it'],
    ...ids.map((id) => [id, `replace with effects["${id}"]`] as [string, string]),
  ];
  const fields = levels
    .map((level) =>
      fieldHtml(
        {
          id: `policy-${level.level}`,
          label: level.label,
          kind: 'select',
          options: options.filter(([v]) => v !== sharedId(ctx, level.level)),
          unset: 'Not set here',
        },
        level.path,
        level.value,
      ),
    )
    .join('');
  const applies = effectivePolicy(levels);
  const meaning: Record<string, string> = {
    collapse: 'it jumps straight to its end state',
    ignore: 'it animates as usual',
    cancel: 'it does not run at all',
  };
  const body = `${fields}
    <p class="learn-hint">${prose(
      `For people who ask for less motion, \`${applies.value}\` applies, from ${applies.from}: ${
        meaning[applies.value] ?? `\`effects["${applies.value}"]\` runs instead`
      }. The most specific level that sets one wins. Turn on Simulate reduced motion in Test & export to see it.`,
    )}</p>`;
  return details(ctx, 'policy', 'Reduced motion', body);
}

/** An effect cannot be its own reduced-motion replacement. */
function sharedId(ctx: SectionContext, level: string): string | undefined {
  if (level !== 'effect') return undefined;
  const entry = effectEntry(ctx.config, ctx.focus);
  return typeof entry?.effectId === 'string' ? entry.effectId : undefined;
}

/* --------------------------------------------------------------------- test */

/** What a page needs besides the config: presets registered, plugins installed. */
export function setupNote(config: InteractConfig): string {
  const lines: string[] = [];
  if (usesPresets(config))
    lines.push(
      `<li>${prose("Presets: `Interact.registerEffects(presets)`, with `import * as presets from '@wix/motion-presets'`.")}</li>`,
    );
  for (const use of pluginUses(config)) {
    lines.push(
      `<li>${prose(`\`$${use.name}\`: ${use.runs ? '' : 'kept as written, but this preview cannot run it. '}the page needs`)}<pre class="learn-snippet"><code>${esc(use.setup)}</code></pre></li>`,
    );
  }
  if (!lines.length) return '';
  return `<div class="learn-setup">
    <p>Besides <code>Interact.create(config)</code>, this config needs:</p>
    <ul>${lines.join('')}</ul>
  </div>`;
}
