import type { InteractConfig } from '@wix/interact';
import { address, getComponent, matchesKey, type ComponentKey } from '@wix/interact-scenes';
import type { LessonDefinition, StepId } from '../lessons';
import { getAt, isObj, setAt, type ConfigPath, type Obj } from './paths';

/**
 * The interaction and the effect in it that the steps are about. Without `sequence` the effect
 * is `interactions[i].effects[effect]`; with it, `interactions[i].sequences[sequence].effects[effect]`.
 */
export interface Focus {
  interaction: number;
  effect: number;
  sequence?: number;
}

/** A changed config and the fields the change wrote, for the JSON panel to point at. */
export interface Edit {
  config: InteractConfig;
  paths: ConfigPath[];
}

export const ADDRESS_FIELDS = ['key', 'listContainer', 'listItemSelector', 'selector'] as const;

/**
 * The pointer and press triggers, which all drive the same timed effects, so the Trigger step
 * swaps between them freely. Other triggers need other effects and stay as the lesson sets them.
 */
export const LESSON_TRIGGERS = [
  { value: 'hover', label: 'Hover', verb: 'hover over' },
  { value: 'interest', label: 'Interest: hover or keyboard focus', verb: 'point at or focus' },
  { value: 'click', label: 'Click', verb: 'click' },
  { value: 'activate', label: 'Activate: click, Enter or Space', verb: 'activate' },
] as const;

export function isLessonTrigger(trigger: unknown): boolean {
  return LESSON_TRIGGERS.some((t) => t.value === trigger);
}

/** What the triggers outside the swappable four do, for the Trigger step to say. */
export const TRIGGER_INFO: Record<string, string> = {
  viewEnter:
    '`viewEnter`: plays when the source scrolls into view. `params.threshold` is how much of it must show first.',
  viewProgress:
    '`viewProgress`: ties the effect to scrolling, so its progress follows the source through the viewport instead of a clock.',
  pointerMove:
    '`pointerMove`: ties the effect to the pointer, so its progress follows where the pointer is over the source.',
  animationEnd:
    '`animationEnd`: plays when another effect, named by `params.effectId`, finishes on the source.',
};

/** Named timeline ranges a scroll effect can start and end in. */
export const RANGE_NAMES = [
  'cover',
  'contain',
  'entry',
  'exit',
  'entry-crossing',
  'exit-crossing',
] as const;

/** The class SplitText gives each part, by split type. */
export const SPLIT_CLASSES: Record<string, string> = {
  chars: '.split-c',
  words: '.split-w',
  lines: '.split-l',
  sentences: '.split-s',
};

const SPLIT_PART = /\.split-[cwls]\b/g;

export const EASINGS = [
  'ease-out',
  'ease-in-out',
  'ease-in',
  'linear',
  'cubic-bezier(0.22, 1, 0.36, 1)',
] as const;

function interactionPath(focus: Focus): ConfigPath {
  return ['interactions', focus.interaction];
}

export function sequencePath(focus: Focus): ConfigPath | undefined {
  return focus.sequence === undefined
    ? undefined
    : ['interactions', focus.interaction, 'sequences', focus.sequence];
}

export function effectPath(focus: Focus): ConfigPath {
  const sequence = sequencePath(focus);
  return sequence
    ? [...sequence, 'effects', focus.effect]
    : ['interactions', focus.interaction, 'effects', focus.effect];
}

export function sameFocus(a: Focus, b: Focus): boolean {
  return a.interaction === b.interaction && a.effect === b.effect && a.sequence === b.sequence;
}

/**
 * Every effect an interaction runs, by location: its own `effects`, then the effects of each
 * sequence written inline. A sequence referenced by `sequenceId` lives elsewhere and is left to
 * the JSON.
 */
export function effectSlots(config: InteractConfig, interaction: number): Focus[] {
  const node = getAt(config, ['interactions', interaction]);
  if (!isObj(node)) return [];
  const slots: Focus[] = [];
  if (Array.isArray(node.effects))
    node.effects.forEach((_, effect) => slots.push({ interaction, effect }));
  if (Array.isArray(node.sequences)) {
    node.sequences.forEach((sequence, index) => {
      if (isObj(sequence) && Array.isArray(sequence.effects))
        sequence.effects.forEach((_, effect) =>
          slots.push({ interaction, effect, sequence: index }),
        );
    });
  }
  return slots;
}

/** The inline sequence the focused effect belongs to, if it belongs to one. */
export function sequenceAt(config: InteractConfig, focus: Focus): Obj | undefined {
  const path = sequencePath(focus);
  const node = path ? getAt(config, path) : undefined;
  return isObj(node) ? node : undefined;
}

export function interactionAt(config: InteractConfig, focus: Focus): Obj | undefined {
  const node = getAt(config, interactionPath(focus));
  return isObj(node) ? node : undefined;
}

/** The effect entry as the interaction lists it: inline, or a reference by `effectId`. */
export function effectEntry(config: InteractConfig, focus: Focus): Obj | undefined {
  const node = getAt(config, effectPath(focus));
  return isObj(node) ? node : undefined;
}

function registryEntry(config: InteractConfig, entry: Obj | undefined): Obj | undefined {
  const id = entry?.effectId;
  const node = typeof id === 'string' ? config.effects?.[id] : undefined;
  return isObj(node) ? node : undefined;
}

/** The effect as Interact runs it: the registry entry it references, overridden by its own fields. */
export function resolvedEffect(config: InteractConfig, focus: Focus): Obj | undefined {
  const entry = effectEntry(config, focus);
  if (!entry) return undefined;
  return { ...registryEntry(config, entry), ...entry };
}

/**
 * The address the focused effect animates. An effect without its own `key` animates inside the
 * interaction's source, as Interact does, so the source's key fills in.
 */
export function targetRef(config: InteractConfig, focus: Focus): Obj | undefined {
  const entry = effectEntry(config, focus);
  if (!entry) return undefined;
  if (typeof entry.key === 'string' && entry.key) return entry;
  const key = interactionAt(config, focus)?.key;
  return typeof key === 'string' ? { ...entry, key } : entry;
}

/** Whether the focused effect's keyframes and timing live in the config's `effects` map. */
export function sharedEffectId(config: InteractConfig, focus: Focus): string | undefined {
  const entry = effectEntry(config, focus);
  return registryEntry(config, entry) ? (entry!.effectId as string) : undefined;
}

/**
 * Where an effect field is read from, so an edit writes the value that runs: the entry's own
 * field when it sets one, else the field of the registry entry it references.
 */
export function effectFieldPath(config: InteractConfig, focus: Focus, field: string): ConfigPath {
  const entry = effectEntry(config, focus);
  if (entry && field in entry) return [...effectPath(focus), field];
  if (registryEntry(config, entry)) return ['effects', entry!.effectId as string, field];
  return [...effectPath(focus), field];
}

const SCALE = /scale\(\s*(-?[\d.]+)\s*\)/;
const ONLY_SCALE = /^\s*scale\(\s*(-?[\d.]+)\s*\)\s*$/;

/**
 * The scale an effect ends on, in percent, when its last keyframe's transform is nothing but a
 * uniform `scale()`. A photo that also moves (`translateY(7%) scale(1.2)`) is not "a scale".
 */
export function readScale(effect: Obj | undefined): number | undefined {
  const frames = getAt(effect, ['keyframeEffect', 'keyframes']);
  if (!Array.isArray(frames) || !frames.length) return undefined;
  const transform = getAt(frames[frames.length - 1], ['transform']);
  const match = typeof transform === 'string' ? ONLY_SCALE.exec(transform) : null;
  return match ? Math.round(parseFloat(match[1]) * 1000) / 10 : undefined;
}

export function setScale(config: InteractConfig, focus: Focus, percent: number): Edit {
  const framesPath = [...effectFieldPath(config, focus, 'keyframeEffect'), 'keyframes'];
  const frames = getAt(config, framesPath);
  if (!Array.isArray(frames) || !frames.length || !Number.isFinite(percent))
    return { config, paths: [] };
  const path = [...framesPath, frames.length - 1, 'transform'];
  const current = getAt(config, path);
  const scale = `scale(${Math.round(percent * 10) / 1000})`;
  const transform =
    typeof current === 'string' && SCALE.test(current)
      ? current.replace(SCALE, scale)
      : typeof current === 'string' && current && current !== 'none'
        ? `${current} ${scale}`
        : scale;
  return { config: setAt(config, path, transform), paths: [path] };
}

export function setEffectField(
  config: InteractConfig,
  focus: Focus,
  field: 'duration' | 'easing' | 'rangeStart' | 'rangeEnd',
  value: unknown,
): Edit {
  if (!effectEntry(config, focus)) return { config, paths: [] };
  const path = effectFieldPath(config, focus, field);
  return { config: setAt(config, path, value), paths: [path] };
}

/** How far apart a sequence starts its effects, in ms. */
export function setSequenceOffset(config: InteractConfig, focus: Focus, offset: number): Edit {
  const path = sequencePath(focus);
  if (!path || !sequenceAt(config, focus) || !Number.isFinite(offset)) return { config, paths: [] };
  return { config: setAt(config, [...path, 'offset'], offset), paths: [[...path, 'offset']] };
}

export interface RangeValue {
  name: string;
  /** The offset in percent of the range. */
  percent: number;
}

/** A scroll range the Effect step can edit: a named range with a percentage offset, or none. */
export function readRange(
  effect: Obj | undefined,
  field: 'rangeStart' | 'rangeEnd',
): RangeValue | undefined {
  const range = effect?.[field];
  if (!isObj(range) || typeof range.name !== 'string') return undefined;
  const offset = range.offset;
  if (offset === undefined) return { name: range.name, percent: field === 'rangeStart' ? 0 : 100 };
  if (!isObj(offset) || typeof offset.value !== 'number') return undefined;
  if (offset.unit !== undefined && offset.unit !== 'percentage') return undefined;
  return { name: range.name, percent: offset.value };
}

export function setRange(
  config: InteractConfig,
  focus: Focus,
  field: 'rangeStart' | 'rangeEnd',
  range: RangeValue,
): Edit {
  if (!Number.isFinite(range.percent)) return { config, paths: [] };
  return setEffectField(config, focus, field, {
    name: range.name,
    offset: { value: range.percent, unit: 'percentage' },
  });
}

/** The interaction's `$splitText` options, when it splits text with the plugin. */
export function splitTextAt(config: InteractConfig, focus: Focus): Obj | undefined {
  const node = interactionAt(config, focus)?.$splitText;
  return isObj(node) ? node : undefined;
}

/**
 * Splits the interaction's text into other parts. The effects that animate the old parts
 * (`.split-w` for words) are pointed at the new ones too: changing only the type would leave
 * them matching nothing.
 */
export function setSplitType(config: InteractConfig, focus: Focus, type: string): Edit {
  const split = splitTextAt(config, focus);
  const part = SPLIT_CLASSES[type];
  if (!split || !part || split.type === type) return { config, paths: [] };
  const typePath = ['interactions', focus.interaction, '$splitText', 'type'];
  let next = setAt(config, typePath, type);
  const paths: ConfigPath[] = [typePath];
  for (const slot of effectSlots(config, focus.interaction)) {
    const path = effectFieldPath(next, slot, 'selector');
    const selector = getAt(next, path);
    if (typeof selector !== 'string' || !selector.match(SPLIT_PART)) continue;
    next = setAt(next, path, selector.replace(SPLIT_PART, part));
    paths.push(path);
  }
  return { config: next, paths };
}

/** The scene element an address names, if it is one of the scene's own. */
export function sceneKeyFor(componentId: string, ref: Obj | undefined): ComponentKey | undefined {
  if (!ref) return undefined;
  return getComponent(componentId)?.keys.find((key) => matchesKey(key, ref));
}

function sceneKey(componentId: string, id: string): ComponentKey | undefined {
  return getComponent(componentId)?.keys.find((key) => key.key === id);
}

export function labelFor(
  lesson: LessonDefinition | undefined,
  componentId: string,
  ref: Obj | undefined,
): string {
  const key = sceneKeyFor(componentId, ref);
  if (key) return lesson?.labels?.[key.key] ?? key.label;
  // Parts that only exist once the preview runs, such as the words SplitText makes.
  const selector = typeof ref?.selector === 'string' ? ref.selector : '';
  if (selector && lesson?.partLabels?.[selector]) return lesson.partLabels[selector];
  if (!ref?.key) return 'nothing';
  return [ref.key, ref.selector].filter(Boolean).join(' ');
}

/** The address fields of a scene element, in the order the JSON lists them. */
function addressFields(key: ComponentKey): Obj {
  return Object.fromEntries(
    Object.entries(address(key)).filter(([, value]) => value !== undefined && value !== ''),
  );
}

/**
 * Points a node at a scene element. The whole address is replaced: keeping the old `selector`
 * with a new `key` would look for the image's `.media` inside the title and match nothing.
 */
function readdress(node: Obj, key: ComponentKey): Obj {
  const rest = { ...node };
  for (const field of ADDRESS_FIELDS) delete rest[field];
  return { ...addressFields(key), ...rest };
}

function readdressAt(
  config: InteractConfig,
  base: ConfigPath,
  componentId: string,
  keyId: string,
): Edit {
  const node = getAt(config, base);
  const key = sceneKey(componentId, keyId);
  if (!isObj(node) || !key) return { config, paths: [] };
  const next = readdress(node, key);
  const paths = ADDRESS_FIELDS.filter((field) => field in next).map((field) => [...base, field]);
  return { config: setAt(config, base, next), paths };
}

export function setTarget(
  config: InteractConfig,
  focus: Focus,
  componentId: string,
  keyId: string,
): Edit {
  return readdressAt(config, effectPath(focus), componentId, keyId);
}

export function setSource(
  config: InteractConfig,
  focus: Focus,
  componentId: string,
  keyId: string,
): Edit {
  return readdressAt(config, interactionPath(focus), componentId, keyId);
}

/**
 * Changes the event an interaction listens for. The four lesson triggers take no `params`, so
 * any left from another trigger (a `viewEnter` threshold, say) go with it.
 */
export function setTrigger(config: InteractConfig, focus: Focus, trigger: string): Edit {
  const interaction = interactionAt(config, focus);
  if (!interaction || interaction.trigger === trigger) return { config, paths: [] };
  const base = interactionPath(focus);
  let next = setAt(config, [...base, 'trigger'], trigger);
  if ('params' in interaction) next = setAt(next, [...base, 'params'], undefined);
  return { config: next, paths: [[...base, 'trigger']] };
}

function keyframeNames(config: InteractConfig): Set<string> {
  const names = new Set<string>();
  const visit = (effect: unknown) => {
    const name = getAt(effect, ['keyframeEffect', 'name']);
    if (typeof name === 'string') names.add(name);
  };
  Object.values(config.effects ?? {}).forEach(visit);
  config.interactions.forEach((interaction) => interaction.effects?.forEach(visit));
  return names;
}

/** A keyframes name not yet in the config: generated CSS names `@keyframes` after it. */
function freshName(config: InteractConfig, base: string): string {
  const names = keyframeNames(config);
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

function usedTargets(config: InteractConfig, componentId: string): Set<string> {
  const used = new Set<string>();
  config.interactions.forEach((interaction) =>
    interaction.effects?.forEach((effect) => {
      const key = sceneKeyFor(componentId, effect as Obj);
      if (key) used.add(key.key);
    }),
  );
  return used;
}

function newEffect(config: InteractConfig, lesson: LessonDefinition): Obj | undefined {
  const used = usedTargets(config, lesson.id);
  const { targets } = lesson.newInteraction;
  const target = sceneKey(lesson.id, targets.find((id) => !used.has(id)) ?? targets[0]);
  if (!target) return undefined;
  return {
    ...addressFields(target),
    triggerType: 'alternate',
    duration: 400,
    easing: 'ease-out',
    fill: 'both',
    keyframeEffect: {
      name: freshName(config, 'zoom'),
      keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }],
    },
  };
}

/** Appends a hover zoom on the lesson's next unused target. */
export function addInteraction(
  config: InteractConfig,
  lesson: LessonDefinition,
): Edit & { focus: Focus } {
  const source = sceneKey(lesson.id, lesson.newInteraction.source);
  const effect = newEffect(config, lesson);
  const index = config.interactions.length;
  const focus = { interaction: index, effect: 0 };
  if (!source || !effect) return { config, paths: [], focus };
  const interaction = { ...addressFields(source), trigger: 'hover', effects: [effect] };
  return {
    config: setAt(config, ['interactions', index], interaction),
    paths: [['interactions', index]],
    focus,
  };
}

/** Gives an interaction without effects (e.g. one pasted as JSON) a zoom to work on. */
export function addEffect(
  config: InteractConfig,
  focus: Focus,
  lesson: LessonDefinition,
): Edit & { focus: Focus } {
  const interaction = interactionAt(config, focus);
  const effect = newEffect(config, lesson);
  const index = Array.isArray(interaction?.effects) ? interaction.effects.length : 0;
  const next = { interaction: focus.interaction, effect: index };
  if (!interaction || !effect) return { config, paths: [], focus };
  return {
    config: setAt(config, effectPath(next), effect),
    paths: [effectPath(next)],
    focus: next,
  };
}

/** The fields a step reads and writes for the focused interaction and effect. */
export function stepFields(config: InteractConfig, focus: Focus, step: StepId): ConfigPath[] {
  const interaction = interactionAt(config, focus);
  const entry = effectEntry(config, focus);
  const present = (base: ConfigPath, node: Obj | undefined, fields: readonly string[]) =>
    node ? fields.filter((field) => field in node).map((field) => [...base, field]) : [];
  switch (step) {
    case 'trigger':
      return present(interactionPath(focus), interaction, ['key', 'selector', 'trigger']);
    case 'target':
      return present(effectPath(focus), entry, ADDRESS_FIELDS);
    case 'effect': {
      if (!entry) return [];
      const fields = ['keyframeEffect', 'duration', 'easing', 'rangeStart', 'rangeEnd'].map(
        (field) => effectFieldPath(config, focus, field),
      );
      const sequence = sequencePath(focus);
      if (sequence) fields.push([...sequence, 'offset']);
      return fields.filter((path) => getAt(config, path) !== undefined);
    }
    default:
      return [];
  }
}

export interface Phrase {
  text: string;
  step: StepId;
  /** The id of the control the phrase opens, inside the step's panel. */
  control: string;
}

export type SentencePart = string | Phrase;

function effectName(effect: Obj): string {
  return String(
    getAt(effect, ['keyframeEffect', 'name']) ??
      getAt(effect, ['namedEffect', 'type']) ??
      effect.effectId ??
      'an effect',
  );
}

/** How the sentence opens for each trigger: who does what to the source. */
function opening(trigger: string, interaction: Obj, source: Phrase): SentencePart[] {
  const event = (text: string): Phrase => ({ text, step: 'trigger', control: 'trigger-event' });
  const pointerVerb = LESSON_TRIGGERS.find((t) => t.value === trigger)?.verb;
  if (pointerVerb) return ['When I ', event(pointerVerb), ' ', source, ', '];
  switch (trigger) {
    case 'viewEnter':
      return ['When ', source, ' ', event('scrolls into view'), ', '];
    case 'viewProgress':
      return ['As ', source, ' ', event('scrolls past'), ', '];
    case 'pointerMove':
      return ['As I ', event('move the pointer over'), ' ', source, ', '];
    case 'animationEnd': {
      const id = getAt(interaction, ['params', 'effectId']);
      return [
        'When ',
        event(`${typeof id === 'string' ? id : 'an effect'} ends`),
        ' on ',
        source,
        ', ',
      ];
    }
    default:
      return ['When ', event(trigger || 'its trigger'), ' fires on ', source, ', '];
  }
}

function rangeText(range: RangeValue | undefined, fallback: string): string {
  return range ? `${range.name} ${range.percent}%` : fallback;
}

/**
 * The focused interaction as a sentence, every choice in it a phrase that opens its control:
 * "When I hover over Card, scale Image to 108%". Read from the draft, so it always says what runs.
 */
export function sentence(
  config: InteractConfig,
  lesson: LessonDefinition | undefined,
  componentId: string,
  focus: Focus,
): SentencePart[] {
  const interaction = interactionAt(config, focus);
  if (!interaction) {
    return [
      'No interaction yet. ',
      { text: 'Add one', step: 'trigger', control: 'add-interaction' },
      ' to start.',
    ];
  }
  const trigger = String(interaction.trigger ?? '');
  const parts = opening(trigger, interaction, {
    text: labelFor(lesson, componentId, interaction),
    step: 'trigger',
    control: 'trigger-source',
  });
  const effect = resolvedEffect(config, focus);
  if (!effect) {
    parts.push('nothing changes yet. ', {
      text: 'Add an effect',
      step: 'target',
      control: 'add-effect',
    });
    return parts;
  }
  const target: Phrase = {
    text: labelFor(lesson, componentId, targetRef(config, focus)),
    step: 'target',
    control: 'target-element',
  };
  const scale = readScale(effect);
  if (scale !== undefined) {
    parts.push('scale ', target, ' to ', { text: `${scale}%`, step: 'effect', control: 'scale' });
  } else {
    parts.push('animate ', target, ' with ', {
      text: effectName(effect),
      step: 'effect',
      control: typeof effect.duration === 'number' ? 'duration' : 'easing',
    });
  }
  if (trigger === 'viewProgress' && (effect.rangeStart || effect.rangeEnd)) {
    parts.push(
      ' from ',
      {
        text: rangeText(readRange(effect, 'rangeStart'), 'its start'),
        step: 'effect',
        control: 'range-start-name',
      },
      ' to ',
      {
        text: rangeText(readRange(effect, 'rangeEnd'), 'its end'),
        step: 'effect',
        control: 'range-end-name',
      },
    );
  }
  const sequence = sequenceAt(config, focus);
  if (sequence && typeof sequence.offset === 'number' && sequence.offset > 0) {
    parts.push(', ', {
      text: `${sequence.offset} ms apart`,
      step: 'effect',
      control: 'sequence-offset',
    });
  }
  const others = effectSlots(config, focus.interaction).length - 1;
  if (others > 0) {
    parts.push(', ', {
      text: `and ${others} more ${others === 1 ? 'effect' : 'effects'}`,
      step: 'target',
      control: 'effect-select',
    });
  }
  return parts;
}

/**
 * The draft as plain `InteractConfig`: no ids the runtime wrote into it, no empty registries.
 * This is what the preview runs and what Copy exports.
 */
export function plainConfig(config: InteractConfig): InteractConfig {
  const plain = structuredClone(config) as InteractConfig & Obj;
  for (const interaction of plain.interactions ?? []) {
    for (const effect of interaction.effects ?? []) delete effect.interactionId;
  }
  for (const key of ['effects', 'sequences', 'conditions'] as const) {
    const map = plain[key];
    if (map && !Object.keys(map).length) delete plain[key];
  }
  return plain;
}
