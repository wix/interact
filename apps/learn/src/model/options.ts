import type { InteractConfig } from '@wix/interact';
import * as presets from '@wix/motion-presets';
import {
  effectEntry,
  effectFieldPath,
  effectPath,
  effectSlots,
  interactionAt,
  resolvedEffect,
  sequencePath,
  sharedEffectId,
  type Edit,
  type Focus,
} from './draft';
import { getAt, isObj, setAt, type ConfigPath, type Obj } from './paths';

/**
 * The config options the lessons teach beyond the four swappable triggers: every trigger with
 * the parameters a lesson reaches, the three kinds of effect, presets from their schemas,
 * conditions and the reduced-motion policy. Everything else stays editable as JSON.
 */

/** Time effects run on a clock, scrub effects follow scroll or the pointer, state effects set styles. */
export type EffectKind = 'time' | 'scrub' | 'state';

export interface TriggerDef {
  value: string;
  label: string;
  group: string;
  /** The effect kinds the trigger runs. The first is what an incompatible effect becomes. */
  kinds: EffectKind[];
  /** Whether the trigger runs sequences. */
  sequences: boolean;
  /** The `params` it takes. Anything else is dropped when switching to it. */
  params: string[];
}

/** The triggers the app edits. `scrollState` and `params.eventConfig` are left to the JSON. */
export const TRIGGERS: TriggerDef[] = [
  {
    value: 'hover',
    label: 'Hover',
    group: 'Pointer and keyboard',
    kinds: ['time', 'state'],
    sequences: true,
    params: [],
  },
  {
    value: 'interest',
    label: 'Interest: hover or keyboard focus',
    group: 'Pointer and keyboard',
    kinds: ['time', 'state'],
    sequences: true,
    params: [],
  },
  {
    value: 'click',
    label: 'Click',
    group: 'Pointer and keyboard',
    kinds: ['time', 'state'],
    sequences: true,
    params: [],
  },
  {
    value: 'activate',
    label: 'Activate: click, Enter or Space',
    group: 'Pointer and keyboard',
    kinds: ['time', 'state'],
    sequences: true,
    params: [],
  },
  {
    value: 'viewEnter',
    label: 'Scrolls into view',
    group: 'Scrolling',
    kinds: ['time'],
    sequences: true,
    params: ['threshold', 'inset', 'useSafeViewEnter'],
  },
  {
    value: 'viewProgress',
    label: 'Scroll position (scrubbed)',
    group: 'Scrolling',
    kinds: ['scrub'],
    sequences: false,
    params: [],
  },
  {
    value: 'pointerMove',
    label: 'Pointer position (scrubbed)',
    group: 'Pointer position',
    kinds: ['scrub'],
    sequences: false,
    params: ['hitArea', 'axis'],
  },
  {
    value: 'animationEnd',
    label: 'Another effect ends',
    group: 'After another effect',
    kinds: ['time'],
    sequences: true,
    params: ['effectId'],
  },
];

export function triggerDef(trigger: unknown): TriggerDef | undefined {
  return TRIGGERS.find((t) => t.value === trigger);
}

const SOURCE_FIELDS = ['keyframeEffect', 'namedEffect', 'customEffect'] as const;
const STATE_FIELDS = ['transition', 'transitionProperties', 'stateAction'] as const;
const ADDRESS = ['key', 'listContainer', 'listItemSelector', 'selector'];
/** Fields any effect may carry whatever its kind. */
const COMMON = new Set([...ADDRESS, 'conditions', 'effectId', 'reducedMotionPolicy']);
/** Animation fields time and scrub effects share. */
const ANIMATION = ['easing', 'iterations', 'alternate', 'fill', 'reversed', 'composite'];

export function effectKind(effect: Obj | undefined): EffectKind | null {
  if (!effect) return null;
  if (effect.transition || effect.transitionProperties) return 'state';
  if ('duration' in effect) return 'time';
  if (SOURCE_FIELDS.some((field) => effect[field])) return 'scrub';
  return null;
}

/** Which way the effect says what moves: keyframes, a preset, or styles to transition to. */
export type MotionSource = 'keyframes' | 'preset' | 'transition';

export function motionSource(effect: Obj | undefined): MotionSource | null {
  if (!effect) return null;
  if (effect.transition || effect.transitionProperties) return 'transition';
  if (isObj(effect.namedEffect)) return 'preset';
  if (isObj(effect.keyframeEffect)) return 'keyframes';
  return null;
}

/* ------------------------------------------------------------------ presets */

export type PresetCategory = 'Entrance' | 'Ongoing' | 'Scroll' | 'Mouse';

export interface PresetParam {
  name: string;
  type: string;
  values?: readonly unknown[];
  min?: number;
  max?: number;
  int?: boolean;
  default?: unknown;
}

export interface PresetEntry {
  name: string;
  category: PresetCategory;
  params: PresetParam[];
}

function categoryOf(name: string): PresetCategory | undefined {
  // Background presets are experimental and CustomMouse needs a function: neither is JSON.
  if (/^Bg|^ImageParallax$|^CustomMouse$/.test(name)) return undefined;
  if (name.endsWith('Mouse')) return 'Mouse';
  if (name.endsWith('Scroll')) return 'Scroll';
  if (name.endsWith('In')) return 'Entrance';
  return 'Ongoing';
}

type PresetModule = { schema?: Record<string, Omit<PresetParam, 'name'>>; web?: unknown };

/** The presets the lessons' triggers can run, with their parameters from each preset's `schema`. */
export const PRESETS: PresetEntry[] = Object.entries(
  presets as unknown as Record<string, PresetModule>,
)
  .filter(([, module]) => isObj(module) && 'schema' in module)
  .flatMap(([name, module]) => {
    const category = categoryOf(name);
    if (!category) return [];
    const params = Object.entries(module.schema ?? {}).map(([param, def]) => ({
      name: param,
      ...def,
    }));
    return [{ name, category, params }];
  })
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

export function getPreset(name: unknown): PresetEntry | undefined {
  return PRESETS.find((preset) => preset.name === name);
}

/** The preset categories an interaction's trigger can run. */
export function presetCategories(trigger: unknown): PresetCategory[] {
  if (trigger === 'viewProgress') return ['Scroll'];
  if (trigger === 'pointerMove') return ['Mouse'];
  return ['Entrance', 'Ongoing'];
}

/** The preset a new or converted effect starts with, by trigger. */
function defaultPreset(trigger: unknown): string {
  if (trigger === 'viewProgress') return 'FadeScroll';
  if (trigger === 'pointerMove') return 'TrackMouse';
  return 'FadeIn';
}

/* ------------------------------------------------------------ trigger change */

/** A converted effect body for a kind, keeping the keyframes where the new kind can use them. */
function convertEffect(effect: Obj, kind: EffectKind, trigger: string): Obj {
  const kept: Obj = {};
  for (const [field, value] of Object.entries(effect)) {
    if (COMMON.has(field) || field.startsWith('$')) kept[field] = value;
  }
  const motion = effect.keyframeEffect ?? keyframesFromState(effect);
  const named = isObj(effect.namedEffect) ? defaultPreset(trigger) : undefined;
  const source = named
    ? { namedEffect: { type: named } }
    : { keyframeEffect: motion ?? { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] } };
  switch (kind) {
    case 'time':
      return {
        ...kept,
        duration: typeof effect.duration === 'number' ? effect.duration : 500,
        easing: typeof effect.easing === 'string' ? effect.easing : 'ease-out',
        fill: 'both',
        ...source,
      };
    case 'scrub':
      return {
        ...kept,
        easing: 'linear',
        fill: 'both',
        ...(trigger === 'viewProgress'
          ? {
              rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
              rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
            }
          : {}),
        ...source,
      };
    case 'state':
      return {
        ...kept,
        stateAction: 'toggle',
        transition: {
          duration: 300,
          easing: 'ease-out',
          styleProperties: [{ name: 'transform', value: 'scale(1.05)' }],
        },
      };
  }
}

/** Keyframes that end on a state effect's styles, so switching kinds keeps what it changed. */
function keyframesFromState(effect: Obj): Obj | undefined {
  const rows = isObj(effect.transition)
    ? effect.transition.styleProperties
    : effect.transitionProperties;
  if (!Array.isArray(rows) || !rows.length) return undefined;
  const end = Object.fromEntries(
    rows.filter(isObj).map((row) => [camelProperty(String(row.name)), row.value]),
  );
  return { name: 'state-change', keyframes: [end] };
}

function listFields(fields: string[]): string {
  return fields.map((f) => `\`${f}\``).join(', ');
}

/** What converting an effect did, in the words the confirmation shows. */
function describeConversion(before: Obj, after: Obj, label: string): string | undefined {
  const removed = Object.keys(before).filter((field) => !(field in after));
  const added = Object.keys(after).filter((field) => !(field in before));
  const replaced = Object.keys(after).filter(
    (field) =>
      field in before &&
      !COMMON.has(field) &&
      JSON.stringify(before[field]) !== JSON.stringify(after[field]),
  );
  const parts = [
    removed.length ? `drops ${listFields(removed)}` : '',
    added.length ? `gains ${listFields(added)}` : '',
    replaced.length ? `resets ${listFields(replaced)}` : '',
  ].filter(Boolean);
  return parts.length ? `${label} ${parts.join(', ')}.` : undefined;
}

export interface TriggerChange extends Edit {
  /**
   * What changes besides the trigger, for the learner to confirm first. Empty when the switch
   * keeps every effect as it is.
   */
  notes: string[];
  /** Why the switch cannot be made, when it cannot. */
  blocked?: string;
}

/** Effect ids `animationEnd` can wait for: those defined in `effects`, then those named inline. */
export function effectIds(config: InteractConfig): string[] {
  const ids = new Set(Object.keys(config.effects ?? {}));
  config.interactions.forEach((interaction) =>
    interaction.effects?.forEach((effect) => {
      if (typeof effect.effectId === 'string') ids.add(effect.effectId);
    }),
  );
  return [...ids];
}

/**
 * Switches an interaction to another trigger. Parameters the new trigger does not take go;
 * effects of a kind it cannot run become the kind it runs, keeping their keyframes; sequences go
 * where the trigger runs none, their effects kept as plain effects. `notes` lists each of these
 * so the learner can confirm before anything is replaced.
 */
export function changeTrigger(
  config: InteractConfig,
  focus: Focus,
  trigger: string,
  labelOf: (slot: Focus) => string = (slot) => `Effect ${slot.effect + 1}`,
): TriggerChange {
  const def = triggerDef(trigger);
  const interaction = interactionAt(config, focus);
  const base: ConfigPath = ['interactions', focus.interaction];
  if (!def || !interaction || interaction.trigger === trigger)
    return { config, paths: [], notes: [] };

  const notes: string[] = [];
  const oldParams = isObj(interaction.params) ? interaction.params : {};
  const params = Object.fromEntries(
    Object.entries(oldParams).filter(([name]) => def.params.includes(name)),
  );
  const dropped = Object.keys(oldParams).filter((name) => !(name in params));
  if (dropped.length)
    notes.push(
      `The interaction drops ${listFields(dropped.map((n) => `params.${n}`))}: \`${trigger}\` does not use ${dropped.length === 1 ? 'it' : 'them'}.`,
    );
  if (trigger === 'animationEnd' && typeof params.effectId !== 'string') {
    const ids = effectIds(config);
    if (!ids.length)
      return {
        config,
        paths: [],
        notes: [],
        blocked:
          '`animationEnd` waits for an effect by its id, and no effect in this config has one. Give one an `effectId` in the JSON first.',
      };
    params.effectId = ids[0];
    notes.push(
      `The interaction gains \`params.effectId: "${ids[0]}"\`: it plays when that effect ends. Pick another below after switching.`,
    );
  }

  let updated: Obj = { ...interaction, trigger };
  if (Object.keys(params).length) updated.params = params;
  else delete updated.params;

  // Sequences cannot run on a scrubbed trigger: their effects stay, as the interaction's own.
  if (!def.sequences && Array.isArray(interaction.sequences)) {
    const inline = interaction.sequences.filter(
      (s): s is Obj => isObj(s) && Array.isArray(s.effects),
    );
    const moved = inline.flatMap((s) => s.effects as Obj[]);
    const referenced = interaction.sequences.length - inline.length;
    updated = {
      ...updated,
      effects: [...((updated.effects as Obj[] | undefined) ?? []), ...moved],
    };
    delete updated.sequences;
    notes.push(
      `\`${trigger}\` runs no sequences: ${moved.length === 1 ? 'the effect' : `the ${moved.length} effects`} in \`sequences\` become the interaction's own \`effects\`, without their stagger.${referenced ? ` ${referenced} sequence${referenced === 1 ? '' : 's'} referenced by \`sequenceId\` ${referenced === 1 ? 'is' : 'are'} dropped.` : ''}`,
    );
  }

  let next = setAt(config, base, updated);
  const paths: ConfigPath[] = [[...base, 'trigger']];
  for (const slot of effectSlots(next, focus.interaction)) {
    const resolved = resolvedEffect(next, slot);
    const kind = effectKind(resolved);
    if (!resolved || !kind || def.kinds.includes(kind)) continue;
    const label = labelOf(slot);
    const shared = sharedEffectId(next, slot);
    if (shared) {
      if (usesOf(next, shared) > 1) {
        notes.push(
          `${label} uses \`effects["${shared}"]\`, which other interactions share, so it is not converted; the result will not validate until it is.`,
        );
        continue;
      }
      const before = next.effects![shared] as Obj;
      const after = convertEffect(before, def.kinds[0], trigger);
      next = setAt(next, ['effects', shared], after);
      paths.push(['effects', shared]);
      const note = describeConversion(before, after, `${label}, in \`effects["${shared}"]\`,`);
      if (note) notes.push(note);
      continue;
    }
    const path = effectPath(slot);
    const before = getAt(next, path) as Obj;
    const after = convertEffect(before, def.kinds[0], trigger);
    next = setAt(next, path, after);
    paths.push(path);
    const note = describeConversion(before, after, label);
    if (note) notes.push(note);
  }
  return { config: next, paths, notes };
}

function usesOf(config: InteractConfig, effectId: string): number {
  let count = 0;
  const visit = (effects: unknown) => {
    if (Array.isArray(effects))
      effects.forEach((e) => {
        if (isObj(e) && e.effectId === effectId) count += 1;
      });
  };
  config.interactions.forEach((interaction) => {
    visit(interaction.effects);
    interaction.sequences?.forEach((s) => visit((s as Obj).effects));
  });
  Object.values(config.sequences ?? {}).forEach((s) => visit(s.effects));
  return count;
}

/* -------------------------------------------------------------- field edits */

/**
 * Writes one field, or removes it with `undefined`. An object left empty by the removal goes
 * too, so clearing the last of `params` leaves no `params: {}` behind.
 */
export function setField(config: InteractConfig, path: ConfigPath, value: unknown): Edit {
  let next = setAt(config, path, value);
  if (value === undefined) {
    for (let end = path.length - 1; end > 1; end -= 1) {
      const parent = path.slice(0, end);
      const node = getAt(next, parent);
      if (!isObj(node) || Object.keys(node).length) break;
      if (typeof parent[parent.length - 1] === 'number') break;
      next = setAt(next, parent, undefined);
    }
  }
  return { config: next, paths: value === undefined ? [] : [path] };
}

/* ---------------------------------------------------------------- keyframes */

const FRAME_META = new Set(['offset', 'easing', 'composite']);

export function camelProperty(name: string): string {
  const trimmed = name.trim();
  if (trimmed.startsWith('--')) return trimmed;
  return trimmed.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** A keyframe value as written: numbers stay numbers, so `opacity: 0` is not `"0"`. */
export function frameValue(text: string, previous?: unknown): string | number {
  const trimmed = text.trim();
  if (/^-?\d*\.?\d+$/.test(trimmed) && (previous === undefined || typeof previous === 'number'))
    return Number(trimmed);
  return trimmed;
}

export interface KeyframeRow {
  property: string;
  /** The value in each keyframe, `undefined` where the keyframe leaves the property out. */
  values: unknown[];
}

function framesPath(config: InteractConfig, focus: Focus): ConfigPath {
  return [...effectFieldPath(config, focus, 'keyframeEffect'), 'keyframes'];
}

export function keyframes(config: InteractConfig, focus: Focus): Obj[] | undefined {
  const frames = getAt(config, framesPath(config, focus));
  return Array.isArray(frames) && frames.every(isObj) ? (frames as Obj[]) : undefined;
}

/** The keyframes as a table: one row per animated property, one column per keyframe. */
export function keyframeRows(frames: Obj[]): KeyframeRow[] {
  const properties: string[] = [];
  for (const frame of frames)
    for (const property of Object.keys(frame))
      if (!FRAME_META.has(property) && !properties.includes(property)) properties.push(property);
  return properties.map((property) => ({
    property,
    values: frames.map((frame) => frame[property]),
  }));
}

export function setKeyframeValue(
  config: InteractConfig,
  focus: Focus,
  frame: number,
  property: string,
  text: string,
): Edit {
  const frames = keyframes(config, focus);
  if (!frames?.[frame]) return { config, paths: [] };
  const path = [...framesPath(config, focus), frame, property];
  const value = text.trim() === '' ? undefined : frameValue(text, frames[frame][property]);
  return { config: setAt(config, path, value), paths: value === undefined ? [] : [path] };
}

export function removeKeyframeProperty(
  config: InteractConfig,
  focus: Focus,
  property: string,
): Edit {
  const frames = keyframes(config, focus);
  if (!frames) return { config, paths: [] };
  const path = framesPath(config, focus);
  const next = frames.map((frame) => {
    const { [property]: _gone, ...rest } = frame;
    return rest;
  });
  return { config: setAt(config, path, next), paths: [] };
}

/** Animates one more property, from its value in the first keyframe to the one in the last. */
export function addKeyframeProperty(
  config: InteractConfig,
  focus: Focus,
  property: string,
  from: string,
  to: string,
): Edit {
  const frames = keyframes(config, focus);
  const name = camelProperty(property);
  if (!frames?.length || !name || !to.trim()) return { config, paths: [] };
  const path = framesPath(config, focus);
  const last = frames.length - 1;
  const next = frames.map((frame, i) => {
    if (i === last) return { ...frame, [name]: frameValue(to) };
    if (i === 0 && from.trim()) return { ...frame, [name]: frameValue(from) };
    return frame;
  });
  const paths = [[...path, last, name]];
  if (from.trim() && last > 0) paths.unshift([...path, 0, name]);
  return { config: setAt(config, path, next), paths };
}

/* ------------------------------------------------------------- motion source */

/**
 * Says what moves another way: keyframes, a preset, or styles to transition to. The fields of
 * the old way go, and the timing a state effect has no use for goes with them.
 */
export function setMotionSource(config: InteractConfig, focus: Focus, source: MotionSource): Edit {
  const entry = effectEntry(config, focus);
  const effect = resolvedEffect(config, focus);
  const trigger = interactionAt(config, focus)?.trigger;
  if (!entry || !effect || motionSource(effect) === source) return { config, paths: [] };
  const shared = sharedEffectId(config, focus);
  const path: ConfigPath = shared ? ['effects', shared] : effectPath(focus);
  const node = getAt(config, path) as Obj;
  const rest = Object.fromEntries(
    Object.entries(node).filter(
      ([field]) =>
        !(SOURCE_FIELDS as readonly string[]).includes(field) &&
        !(STATE_FIELDS as readonly string[]).includes(field),
    ),
  );
  let next: Obj;
  if (source === 'transition') {
    next = convertEffect(node, 'state', String(trigger));
    for (const field of ANIMATION) delete next[field];
  } else {
    const kind = effectKind(effect) === 'state' ? (triggerDef(trigger)?.kinds[0] ?? 'time') : null;
    const timed = kind ? convertEffect({ ...rest }, kind, String(trigger)) : rest;
    const body =
      source === 'preset'
        ? { namedEffect: { type: defaultPreset(trigger) } }
        : {
            keyframeEffect: keyframesFromState(node) ?? {
              name: 'fade',
              keyframes: [{ opacity: 0 }, { opacity: 1 }],
            },
          };
    next = { ...timed, ...body };
    delete next.keyframeEffect;
    delete next.namedEffect;
    Object.assign(next, body);
  }
  const field =
    source === 'keyframes' ? 'keyframeEffect' : source === 'preset' ? 'namedEffect' : 'transition';
  return { config: setAt(config, path, next), paths: [[...path, field]] };
}

/** Picks another preset. Parameters of the old one go: presets do not share them. */
export function setPreset(config: InteractConfig, focus: Focus, type: string): Edit {
  const path = effectFieldPath(config, focus, 'namedEffect');
  const current = getAt(config, path);
  if (!getPreset(type) || !isObj(current) || current.type === type) return { config, paths: [] };
  return { config: setAt(config, path, { type }), paths: [[...path, 'type']] };
}

/** A length parameter typed as `200px` or `50%`, as presets take it: `{ value, unit }`. */
export function parseLength(text: string): { value: number; unit: string } | undefined {
  const match = /^\s*(-?\d*\.?\d+)\s*(px|%|em|rem|vh|vw|vmin|vmax)?\s*$/.exec(text);
  if (!match) return undefined;
  const unit = match[2] === '%' ? 'percentage' : (match[2] ?? 'px');
  return { value: Number(match[1]), unit };
}

export function formatLength(value: unknown): string {
  if (!isObj(value) || typeof value.value !== 'number') return '';
  return `${value.value}${value.unit === 'percentage' ? '%' : (value.unit ?? 'px')}`;
}

/* --------------------------------------------------------------- transitions */

export type TransitionFormat = 'transition' | 'transitionProperties';

export function transitionFormat(effect: Obj | undefined): TransitionFormat | undefined {
  if (isObj(effect?.transition)) return 'transition';
  if (Array.isArray(effect?.transitionProperties)) return 'transitionProperties';
  return undefined;
}

/** The style rows of a state effect, wherever its format keeps them. */
export function transitionRows(effect: Obj | undefined): Obj[] {
  const rows = isObj(effect?.transition)
    ? effect.transition.styleProperties
    : effect?.transitionProperties;
  return Array.isArray(rows) ? rows.filter(isObj) : [];
}

export function transitionRowsPath(config: InteractConfig, focus: Focus): ConfigPath | undefined {
  const format = transitionFormat(resolvedEffect(config, focus));
  if (!format) return undefined;
  const base = effectFieldPath(config, focus, format);
  return format === 'transition' ? [...base, 'styleProperties'] : base;
}

const TIMING = ['duration', 'delay', 'easing'] as const;

/**
 * Moves a state effect between its two formats. One `transition` gives every property the same
 * timing; `transitionProperties` gives each its own. Going to one timing keeps the first row's.
 */
export function setTransitionFormat(
  config: InteractConfig,
  focus: Focus,
  format: TransitionFormat,
): Edit {
  const effect = resolvedEffect(config, focus);
  const current = transitionFormat(effect);
  if (!effect || !current || current === format) return { config, paths: [] };
  const rows = transitionRows(effect);
  const removeFrom = effectFieldPath(config, focus, current);
  let next = setAt(config, removeFrom, undefined);
  const owner = removeFrom.slice(0, -1);
  if (format === 'transitionProperties') {
    const timing = effect.transition as Obj;
    const value = rows.map((row) => ({
      name: row.name,
      value: row.value,
      ...Object.fromEntries(
        TIMING.filter((t) => timing[t] !== undefined).map((t) => [t, timing[t]]),
      ),
    }));
    next = setAt(next, [...owner, 'transitionProperties'], value);
    return { config: next, paths: [[...owner, 'transitionProperties']] };
  }
  const first = rows[0] ?? {};
  const value = {
    ...Object.fromEntries(TIMING.filter((t) => first[t] !== undefined).map((t) => [t, first[t]])),
    styleProperties: rows.map((row) => ({ name: row.name, value: row.value })),
  };
  next = setAt(next, [...owner, 'transition'], value);
  return { config: next, paths: [[...owner, 'transition']] };
}

export function addTransitionRow(
  config: InteractConfig,
  focus: Focus,
  name: string,
  value: string,
): Edit {
  const path = transitionRowsPath(config, focus);
  const rows = path ? getAt(config, path) : undefined;
  if (!path || !Array.isArray(rows) || !name.trim() || !value.trim()) return { config, paths: [] };
  const row: Obj = { name: name.trim(), value: value.trim() };
  const index = rows.length;
  return { config: setAt(config, [...path, index], row), paths: [[...path, index]] };
}

export function removeTransitionRow(config: InteractConfig, focus: Focus, index: number): Edit {
  const path = transitionRowsPath(config, focus);
  const rows = path ? getAt(config, path) : undefined;
  if (!path || !Array.isArray(rows) || !rows[index]) return { config, paths: [] };
  return {
    config: setAt(
      config,
      path,
      rows.filter((_, i) => i !== index),
    ),
    paths: [],
  };
}

/* ---------------------------------------------------------------- conditions */

/** Condition types the app offers. `container` is missing: Interact does not evaluate it yet. */
export const CONDITION_TYPES = ['media', 'selector'] as const;

export function conditionsPath(focus: Focus): ConfigPath {
  return [...effectPath(focus), 'conditions'];
}

/** Applies a defined condition to the effect, or stops applying it. The definition stays. */
export function toggleCondition(
  config: InteractConfig,
  focus: Focus,
  name: string,
  on: boolean,
): Edit {
  const path = conditionsPath(focus);
  const entry = getAt(config, effectPath(focus));
  if (!isObj(entry) || !config.conditions?.[name]) return { config, paths: [] };
  const names = Array.isArray(entry.conditions) ? (entry.conditions as string[]) : [];
  if (names.includes(name) === on) return { config, paths: [] };
  const list = on ? [...names, name] : names.filter((n) => n !== name);
  return setField(config, path, list.length ? list : undefined);
}

/** Defines a condition at the root and applies it to the effect. */
export function defineCondition(
  config: InteractConfig,
  focus: Focus,
  name: string,
  type: string,
  predicate: string,
): Edit {
  const id = name.trim();
  if (!id || !predicate.trim() || config.conditions?.[id] || !effectEntry(config, focus))
    return { config, paths: [] };
  const defined = setAt(config, ['conditions', id], { type, predicate: predicate.trim() });
  const applied = toggleCondition(defined, focus, id, true);
  return { config: applied.config, paths: [['conditions', id], ...applied.paths] };
}

/* ----------------------------------------------------------- reduced motion */

export const POLICIES = ['collapse', 'ignore', 'cancel'] as const;

export interface PolicyLevel {
  level: 'effect' | 'sequence' | 'interaction';
  label: string;
  path: ConfigPath;
  value: unknown;
}

/** Where a policy can be set for the focused effect, most specific first. Never the config root. */
export function policyLevels(config: InteractConfig, focus: Focus): PolicyLevel[] {
  const levels: PolicyLevel[] = [];
  if (effectEntry(config, focus)) {
    const path = effectFieldPath(config, focus, 'reducedMotionPolicy');
    levels.push({ level: 'effect', label: 'This effect', path, value: getAt(config, path) });
  }
  const sequence = sequencePath(focus);
  if (sequence) {
    const path = [...sequence, 'reducedMotionPolicy'];
    levels.push({ level: 'sequence', label: 'Its sequence', path, value: getAt(config, path) });
  }
  const path: ConfigPath = ['interactions', focus.interaction, 'reducedMotionPolicy'];
  levels.push({
    level: 'interaction',
    label: 'The interaction',
    path,
    value: getAt(config, path),
  });
  return levels;
}

/** The policy that applies, and where it comes from: the most specific level that sets one. */
export function effectivePolicy(levels: PolicyLevel[]): { value: string; from: string } {
  const set = levels.find((l) => typeof l.value === 'string' && l.value);
  return set
    ? { value: String(set.value), from: set.label.toLowerCase() }
    : { value: 'collapse', from: 'the default' };
}

/* ------------------------------------------------------------------- plugins */

export interface PluginUse {
  name: string;
  /** The `Interact.use()` call a page needs for the field, when the app knows it. */
  setup: string;
  /** Whether the preview here runs it. */
  runs: boolean;
}

const KNOWN_PLUGINS: Record<string, string> = {
  splitText:
    "import { splitTextPlugin } from '@wix/splittext/plugin';\nInteract.use('splitText', splitTextPlugin);",
};

/** The `$<name>` fields a config uses, with the registration each needs. Nothing is run. */
export function pluginUses(config: InteractConfig): PluginUse[] {
  const names = new Set<string>();
  const visit = (node: unknown) => {
    if (!isObj(node)) return;
    for (const field of Object.keys(node))
      if (field.length > 1 && field.startsWith('$')) names.add(field.slice(1));
  };
  config.interactions.forEach((interaction) => {
    visit(interaction);
    interaction.effects?.forEach(visit);
    interaction.sequences?.forEach(
      (s) => (s as Obj).effects && (s as { effects: unknown[] }).effects.forEach(visit),
    );
  });
  Object.values(config.effects ?? {}).forEach(visit);
  return [...names].map((name) => ({
    name,
    setup: KNOWN_PLUGINS[name] ?? `Interact.use('${name}', yourPlugin);`,
    runs: name in KNOWN_PLUGINS,
  }));
}

/** Whether the config names presets, which a page registers with `Interact.registerEffects()`. */
export function usesPresets(config: InteractConfig): boolean {
  return JSON.stringify(config).includes('"namedEffect"');
}
