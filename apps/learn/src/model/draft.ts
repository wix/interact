import type { InteractConfig } from '@wix/interact';
import { address, getComponent, matchesKey, type ComponentKey } from '@wix/interact-scenes';
import type { LessonDefinition, StepId } from '../lessons';
import { getAt, isObj, setAt, type ConfigPath, type Obj } from './paths';

/** The interaction and the effect in it that the steps are about. */
export interface Focus {
  interaction: number;
  effect: number;
}

/** A changed config and the fields the change wrote, for the JSON panel to point at. */
export interface Edit {
  config: InteractConfig;
  paths: ConfigPath[];
}

const ADDRESS_FIELDS = ['key', 'listContainer', 'listItemSelector', 'selector'] as const;

/** The triggers the first lesson offers, with how the sentence says them. */
export const LESSON_TRIGGERS = [
  { value: 'hover', label: 'Hover', verb: 'hover over' },
  { value: 'interest', label: 'Interest: hover or keyboard focus', verb: 'point at or focus' },
  { value: 'click', label: 'Click', verb: 'click' },
  { value: 'activate', label: 'Activate: click, Enter or Space', verb: 'activate' },
] as const;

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

function effectPath(focus: Focus): ConfigPath {
  return ['interactions', focus.interaction, 'effects', focus.effect];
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

/** The scale an effect ends on, in percent, when its last keyframe sets a uniform `scale()`. */
export function readScale(effect: Obj | undefined): number | undefined {
  const frames = getAt(effect, ['keyframeEffect', 'keyframes']);
  if (!Array.isArray(frames) || !frames.length) return undefined;
  const transform = getAt(frames[frames.length - 1], ['transform']);
  const match = typeof transform === 'string' ? SCALE.exec(transform) : null;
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
  field: 'duration' | 'easing',
  value: unknown,
): Edit {
  if (!effectEntry(config, focus)) return { config, paths: [] };
  const path = effectFieldPath(config, focus, field);
  return { config: setAt(config, path, value), paths: [path] };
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
      const fields = ['keyframeEffect', 'duration', 'easing'].map((field) =>
        effectFieldPath(config, focus, field),
      );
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
  const verb = LESSON_TRIGGERS.find((t) => t.value === trigger)?.verb ?? `${trigger} on`;
  const parts: SentencePart[] = [
    'When I ',
    { text: verb, step: 'trigger', control: 'trigger-event' },
    ' ',
    {
      text: labelFor(lesson, componentId, interaction),
      step: 'trigger',
      control: 'trigger-source',
    },
    ', ',
  ];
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
    text: labelFor(lesson, componentId, effectEntry(config, focus)),
    step: 'target',
    control: 'target-element',
  };
  const scale = readScale(effect);
  if (scale !== undefined) {
    parts.push('scale ', target, ' to ', { text: `${scale}%`, step: 'effect', control: 'scale' });
  } else {
    const name =
      getAt(effect, ['keyframeEffect', 'name']) ??
      getAt(effect, ['namedEffect', 'type']) ??
      effect.effectId ??
      'an effect';
    parts.push('animate ', target, ' with ', {
      text: String(name),
      step: 'effect',
      control: 'duration',
    });
  }
  const others = (Array.isArray(interaction.effects) ? interaction.effects.length : 0) - 1;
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
