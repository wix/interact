import type { InteractConfig, TriggerType } from '@wix/interact';
import type { PlaygroundConfig } from '../types';
import {
  defaultEffect,
  effectKind,
  effectLabel,
  findUsages,
  isRegistryPath,
  nodeKind,
  referenceCount,
  resolveNode,
  SOURCE_KEYS,
  STATE_KEYS,
  TARGET_KEYS,
  triggerDef,
  uniqueId,
  type EffectKind,
  type Obj,
  type Registry,
} from './entities';
import { getAt, insertAt, removeAt, setAt, type ConfigPath } from './paths';

const TRIGGER_PARAMS: Partial<Record<TriggerType, string[]>> = {
  viewEnter: ['threshold', 'inset', 'useSafeViewEnter'],
  pointerMove: ['hitArea', 'axis'],
  animationEnd: ['effectId'],
};

const ANIMATION_KEYS = ['easing', 'iterations', 'alternate', 'fill', 'reversed', 'composite'];

function clone<T>(value: T): T {
  return structuredClone(value);
}

function renameKey(map: Obj, from: string, to: string): Obj {
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [k === from ? to : k, v]));
}

function pruneOptional<T>(config: T, listPath: ConfigPath): T {
  const value = getAt(config, listPath);
  if (Array.isArray(value) && value.length === 0) return setAt(config, listPath, undefined);
  if (value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length)
    return setAt(config, listPath, undefined);
  return config;
}

function pruneRegistries(config: PlaygroundConfig): PlaygroundConfig {
  return pruneOptional(pruneOptional(config, ['sequences']), ['conditions']);
}

export function normalizeConfig(input: InteractConfig): PlaygroundConfig {
  return { ...input, effects: input.effects ?? {} };
}

/** The config as users ship it: runtime ids stripped and empty registries omitted. */
export function toPlainConfig(config: InteractConfig): InteractConfig {
  const plain = clone(config) as InteractConfig & Obj;
  for (const interaction of plain.interactions) {
    for (const effect of interaction.effects ?? []) delete effect.interactionId;
  }
  for (const key of ['effects', 'sequences', 'conditions'] as const) {
    const map = plain[key];
    if (map && !Object.keys(map).length) delete plain[key];
  }
  return plain;
}

/** Renames a registry entry and every reference to it. */
export function renameEntry(
  config: PlaygroundConfig,
  registry: Registry,
  from: string,
  to: string,
): PlaygroundConfig {
  const map = config[registry] as Obj | undefined;
  if (!map || !(from in map) || !to || to in map) return config;
  let next = config;
  for (const usage of findUsages(config, registry, from)) {
    if (usage.field === 'conditions') {
      const list = getAt(next, [...usage.path, 'conditions']) as string[];
      next = setAt(
        next,
        [...usage.path, 'conditions'],
        list.map((c) => (c === from ? to : c)),
      );
    } else {
      next = setAt(next, [...usage.path, ...usage.field.split('.')], to);
    }
  }
  return { ...next, [registry]: renameKey(next[registry] as Obj, from, to) } as PlaygroundConfig;
}

/** Replaces a reference with an inline copy of what it resolves to at that location. */
export function detachNode(config: PlaygroundConfig, path: ConfigPath): PlaygroundConfig {
  const resolved = resolveNode(config, path);
  if (!resolved?.isRef) return config;
  const { effectId: _e, sequenceId: _s, ...inline } = clone(resolved.merged);
  return setAt(config, path, inline);
}

/** Moves an inline effect or sequence into the registry and references it from its location. */
export function shareNode(
  config: PlaygroundConfig,
  path: ConfigPath,
  requestedId?: string,
): { config: PlaygroundConfig; id?: string } {
  const resolved = resolveNode(config, path);
  if (!resolved || resolved.isRef || isRegistryPath(path)) return { config };
  if (resolved.kind === 'effect') {
    const local = resolved.local;
    const id = requestedId || uniqueId(config.effects, effectLabel(local, 'effect'));
    const usage: Obj = { effectId: id };
    const definition: Obj = {};
    for (const [key, value] of Object.entries(local)) {
      if ((TARGET_KEYS as readonly string[]).includes(key)) usage[key] = value;
      else if (key !== 'effectId' && key !== 'interactionId') definition[key] = value;
    }
    const next = setAt(config, path, usage);
    return { config: { ...next, effects: { ...next.effects, [id]: definition } }, id };
  }
  if (resolved.kind === 'sequence') {
    const sequences = (config.sequences ?? {}) as Obj;
    const id = requestedId || uniqueId(sequences, 'sequence');
    const next = setAt(config, path, { sequenceId: id });
    return { config: { ...next, sequences: { ...sequences, [id]: resolved.local } as never }, id };
  }
  return { config };
}

/** Deletes a registry entry without leaving dangling references. */
export function deleteEntry(
  config: PlaygroundConfig,
  registry: Registry,
  id: string,
): PlaygroundConfig {
  let next = config;
  for (const usage of findUsages(config, registry, id)) {
    if (usage.field === 'effectId' || usage.field === 'sequenceId') {
      next = detachNode(next, usage.path);
    } else if (usage.field === 'conditions') {
      const listPath = [...usage.path, 'conditions'];
      const list = getAt(next, listPath) as string[];
      next = pruneOptional(
        setAt(
          next,
          listPath,
          list.filter((c) => c !== id),
        ),
        listPath,
      );
    } else {
      next = setAt(next, [...usage.path, ...usage.field.split('.')], undefined);
    }
  }
  const { [id]: _removed, ...rest } = (next[registry] ?? {}) as Obj;
  return pruneRegistries({ ...next, [registry]: rest } as PlaygroundConfig);
}

/** Removes the node at `path`. A shared definition whose last reference goes with it is removed too. */
export function removeNode(config: PlaygroundConfig, path: ConfigPath): PlaygroundConfig {
  if (isRegistryPath(path)) return deleteEntry(config, path[0] as Registry, path[1] as string);
  const resolved = resolveNode(config, path);
  let next = removeAt(config, path);
  if (path.length === 2) return next;
  if (path.length === 4 && path[0] === 'interactions')
    next = pruneOptional(next, path.slice(0, -1));
  if (resolved?.isRef && resolved.refId) {
    const registry = resolved.kind === 'effect' ? 'effects' : 'sequences';
    if (!findUsages(next, registry, resolved.refId).length)
      next = deleteEntry(next, registry, resolved.refId);
  }
  return next;
}

/** Inserts a copy right after the node and returns the copy's location. */
export function duplicateNode(
  config: PlaygroundConfig,
  path: ConfigPath,
): { config: PlaygroundConfig; path: ConfigPath } {
  const value = clone(getAt(config, path));
  if (isRegistryPath(path)) {
    const registry = path[0] as Registry;
    const id = uniqueId(config[registry] as Obj, `${path[1]}-copy`);
    return {
      config: { ...config, [registry]: { ...(config[registry] as Obj), [id]: value } },
      path: [registry, id],
    };
  }
  const index = (path[path.length - 1] as number) + 1;
  const listPath = path.slice(0, -1);
  return { config: insertAt(config, listPath, index, value), path: [...listPath, index] };
}

/** Rebuilds an effect body for another kind, keeping its identity, targeting and scope fields. */
export function convertEffect(effect: Obj, kind: EffectKind): Obj {
  const kept: Obj = {};
  for (const [key, value] of Object.entries(effect)) {
    const isBody =
      key === 'duration' ||
      key === 'delay' ||
      key === 'triggerType' ||
      key === 'stateAction' ||
      key.startsWith('range') ||
      key.startsWith('transition') ||
      key === 'centeredToTarget' ||
      (SOURCE_KEYS as readonly string[]).includes(key) ||
      (STATE_KEYS as readonly string[]).includes(key) ||
      ANIMATION_KEYS.includes(key);
    if (!isBody) kept[key] = value;
  }
  const body = defaultEffect(kind);
  if (kind !== 'state' && effect.keyframeEffect && effectKind(effect) !== 'state') {
    delete body.namedEffect;
    body.keyframeEffect = effect.keyframeEffect;
  }
  return { ...kept, ...body };
}

export function changeTrigger(
  config: PlaygroundConfig,
  index: number,
  trigger: TriggerType,
): PlaygroundConfig {
  const path = ['interactions', index];
  const interaction = getAt(config, path) as Obj;
  const allowedParams = TRIGGER_PARAMS[trigger] ?? [];
  const params = Object.fromEntries(
    Object.entries((interaction.params as Obj) ?? {}).filter(([k]) => allowedParams.includes(k)),
  );
  const updated: Obj = { ...interaction, trigger, params };
  if (!Object.keys(params).length) delete updated.params;
  let next = setAt(config, path, updated);

  const kinds = triggerDef(trigger)?.kinds ?? ['time'];
  ((interaction.effects as Obj[] | undefined) ?? []).forEach((entry, j) => {
    const entryPath = [...path, 'effects', j];
    const resolved = resolveNode(next, entryPath);
    const kind = effectKind(resolved?.merged);
    if (!resolved || !kind || kinds.includes(kind)) return;
    if (!resolved.isRef) {
      next = setAt(next, entryPath, convertEffect(entry, kinds[0]));
    } else if (resolved.sharedPath && referenceCount(next, 'effects', resolved.refId!) === 1) {
      next = setAt(next, resolved.sharedPath, convertEffect(resolved.shared!, kinds[0]));
    }
  });
  return next;
}

export function isListItem(path: ConfigPath): boolean {
  return typeof path[path.length - 1] === 'number';
}

export function canShare(config: InteractConfig, path: ConfigPath): boolean {
  const kind = nodeKind(path);
  if ((kind !== 'effect' && kind !== 'sequence') || isRegistryPath(path)) return false;
  const resolved = resolveNode(config, path);
  return !!resolved && !resolved.isRef && !resolved.missingRef;
}
