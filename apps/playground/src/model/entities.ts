import type { InteractConfig, TriggerType } from '@wix/interact';
import { getAt, type ConfigPath } from './paths';

export type Obj = Record<string, unknown>;
export type NodeKind = 'interaction' | 'effect' | 'sequence' | 'condition';
export type EffectKind = 'time' | 'scrub' | 'state';
export type Registry = 'effects' | 'sequences' | 'conditions';
export type EditScope = 'shared' | 'local';

/** What the inspector edits: a node at an exact config location. */
export interface Selection {
  path: ConfigPath;
  /** The sequence entry a shared sequence was opened through, for effects inside it. */
  via?: ConfigPath;
  /** For references: edit the shared definition, or override it at this location. */
  scope?: EditScope;
}

export interface TriggerDef {
  value: TriggerType;
  label: string;
  kinds: EffectKind[];
  sequences: boolean;
  scroll?: boolean;
}

export const TRIGGERS: TriggerDef[] = [
  { value: 'hover', label: 'Hover', kinds: ['time', 'state'], sequences: true },
  { value: 'click', label: 'Click', kinds: ['time', 'state'], sequences: true },
  {
    value: 'interest',
    label: 'Interest (hover + focus)',
    kinds: ['time', 'state'],
    sequences: true,
  },
  {
    value: 'activate',
    label: 'Activate (click + keys)',
    kinds: ['time', 'state'],
    sequences: true,
  },
  { value: 'viewEnter', label: 'View enter', kinds: ['time'], sequences: true, scroll: true },
  {
    value: 'viewProgress',
    label: 'View progress (scroll)',
    kinds: ['scrub'],
    sequences: false,
    scroll: true,
  },
  { value: 'pointerMove', label: 'Pointer move', kinds: ['scrub'], sequences: false },
  { value: 'animationEnd', label: 'Animation end', kinds: ['time'], sequences: true },
];

export const EFFECT_KIND_LABELS: Record<EffectKind, string> = {
  time: 'Time',
  scrub: 'Scrub',
  state: 'State',
};

export function triggerDef(trigger: unknown): TriggerDef | undefined {
  return TRIGGERS.find((t) => t.value === trigger);
}

export const IDENTITY_KEYS = new Set(['effectId', 'sequenceId', 'interactionId']);
export const TARGET_KEYS = ['key', 'selector', 'listContainer', 'listItemSelector'] as const;
export const SOURCE_KEYS = ['namedEffect', 'keyframeEffect', 'customEffect'] as const;
export const STATE_KEYS = ['transition', 'transitionProperties'] as const;

export function nodeKind(path: ConfigPath): NodeKind | null {
  switch (path[path.length - 2]) {
    case 'interactions':
      return 'interaction';
    case 'effects':
      return 'effect';
    case 'sequences':
      return 'sequence';
    case 'conditions':
      return path.length === 2 ? 'condition' : null;
    default:
      return null;
  }
}

export function isRegistryPath(path: ConfigPath): boolean {
  return path.length === 2 && ['effects', 'sequences', 'conditions'].includes(path[0] as string);
}

export function ownerInteraction(selection: Selection | null): number | null {
  if (!selection) return null;
  const path = selection.path[0] === 'interactions' ? selection.path : selection.via;
  return path?.[0] === 'interactions' ? (path[1] as number) : null;
}

/** The sequence node that contains an effect, or null for effects outside sequences. */
export function parentSequencePath(path: ConfigPath): ConfigPath | null {
  return path[path.length - 4] === 'sequences' ? path.slice(0, -2) : null;
}

export function effectKind(effect: Obj | undefined): EffectKind | null {
  if (!effect) return null;
  if (effect.transition || effect.transitionProperties) return 'state';
  if ('duration' in effect) return 'time';
  if (SOURCE_KEYS.some((key) => effect[key])) return 'scrub';
  return null;
}

export function hasBody(kind: 'effect' | 'sequence', node: Obj): boolean {
  if (kind === 'sequence') return Array.isArray(node.effects);
  return [...SOURCE_KEYS, ...STATE_KEYS].some((key) => node[key]);
}

export interface ResolvedNode {
  path: ConfigPath;
  kind: NodeKind;
  local: Obj;
  refId?: string;
  sharedPath?: ConfigPath;
  shared?: Obj;
  /** The values that apply at this location: shared definition plus local overrides. */
  merged: Obj;
  /** Local keys that override the shared definition (identity and targeting excluded). */
  overrides: string[];
  isRef: boolean;
  missingRef: boolean;
}

export function resolveNode(config: InteractConfig, path: ConfigPath): ResolvedNode | null {
  const kind = nodeKind(path);
  const local = getAt(config, path) as Obj | undefined;
  if (!kind || !local || typeof local !== 'object') return null;
  const base = { path, kind, local, merged: local, overrides: [], isRef: false, missingRef: false };
  if ((kind !== 'effect' && kind !== 'sequence') || isRegistryPath(path)) return base;

  const registry = kind === 'effect' ? 'effects' : 'sequences';
  const refId = local[kind === 'effect' ? 'effectId' : 'sequenceId'];
  if (typeof refId !== 'string' || !refId) return base;
  const shared = (config[registry] as Record<string, Obj> | undefined)?.[refId];
  if (!shared) return { ...base, refId, missingRef: !hasBody(kind, local) };

  return {
    ...base,
    refId,
    shared,
    sharedPath: [registry, refId],
    merged: { ...shared, ...local },
    overrides: Object.keys(local).filter(
      (key) => !IDENTITY_KEYS.has(key) && !(TARGET_KEYS as readonly string[]).includes(key),
    ),
    isRef: true,
  };
}

export interface NodeVisit {
  path: ConfigPath;
  node: Obj;
  kind: 'interaction' | 'effect' | 'sequence';
  interaction: number | null;
}

export function forEachNode(config: InteractConfig, visit: (v: NodeVisit) => void): void {
  config.interactions.forEach((interaction, i) => {
    const ip = ['interactions', i];
    visit({ path: ip, node: interaction as Obj, kind: 'interaction', interaction: i });
    interaction.effects?.forEach((effect, j) =>
      visit({ path: [...ip, 'effects', j], node: effect as Obj, kind: 'effect', interaction: i }),
    );
    interaction.sequences?.forEach((sequence, j) => {
      const sp = [...ip, 'sequences', j];
      visit({ path: sp, node: sequence as Obj, kind: 'sequence', interaction: i });
      ((sequence as Obj).effects as Obj[] | undefined)?.forEach((effect, k) =>
        visit({ path: [...sp, 'effects', k], node: effect, kind: 'effect', interaction: i }),
      );
    });
  });
  for (const [id, sequence] of Object.entries(config.sequences ?? {})) {
    visit({ path: ['sequences', id], node: sequence as Obj, kind: 'sequence', interaction: null });
    sequence.effects?.forEach((effect, k) =>
      visit({
        path: ['sequences', id, 'effects', k],
        node: effect as Obj,
        kind: 'effect',
        interaction: null,
      }),
    );
  }
  for (const [id, effect] of Object.entries(config.effects ?? {})) {
    visit({ path: ['effects', id], node: effect as Obj, kind: 'effect', interaction: null });
  }
}

export interface Usage {
  path: ConfigPath;
  field: 'effectId' | 'sequenceId' | 'reducedMotionPolicy' | 'params.effectId' | 'conditions';
  interaction: number | null;
}

/** Every place that refers to a registry entry by id. */
export function findUsages(config: InteractConfig, registry: Registry, id: string): Usage[] {
  const usages: Usage[] = [];
  forEachNode(config, ({ path, node, kind, interaction }) => {
    if (registry === 'conditions') {
      if ((node.conditions as string[] | undefined)?.includes(id))
        usages.push({ path, field: 'conditions', interaction });
      return;
    }
    if (registry === 'sequences') {
      if (kind === 'sequence' && !isRegistryPath(path) && node.sequenceId === id)
        usages.push({ path, field: 'sequenceId', interaction });
      return;
    }
    if (kind === 'effect' && !isRegistryPath(path) && node.effectId === id)
      usages.push({ path, field: 'effectId', interaction });
    if (node.reducedMotionPolicy === id)
      usages.push({ path, field: 'reducedMotionPolicy', interaction });
    if (
      kind === 'interaction' &&
      node.trigger === 'animationEnd' &&
      (node.params as Obj | undefined)?.effectId === id
    )
      usages.push({ path, field: 'params.effectId', interaction });
  });
  return usages;
}

export function referenceCount(config: InteractConfig, registry: Registry, id: string): number {
  return findUsages(config, registry, id).filter((u) => u.field !== 'reducedMotionPolicy').length;
}

export function effectLabel(effect: Obj | undefined, fallback = 'Effect'): string {
  if (!effect) return fallback;
  const named = effect.namedEffect as Obj | undefined;
  if (named?.type) return String(named.type);
  const keyframes = effect.keyframeEffect as Obj | undefined;
  if (keyframes?.name) return String(keyframes.name);
  const properties =
    (effect.transitionProperties as Obj[] | undefined) ??
    ((effect.transition as Obj | undefined)?.styleProperties as Obj[] | undefined);
  if (properties?.length) return properties.map((p) => p.name).join(', ');
  if (effect.customEffect) return 'Custom code';
  if (typeof effect.effectId === 'string') return effect.effectId;
  return fallback;
}

export interface PolicyLevel {
  label: string;
  path?: ConfigPath;
  value?: string;
}

/** Reduced-motion policy levels from most to least specific; the first value set wins. */
export function policyChain(
  config: InteractConfig,
  selection: Selection,
  instanceDefault: string,
): PolicyLevel[] {
  const levels: PolicyLevel[] = [];
  const add = (label: string, path: ConfigPath) =>
    levels.push({
      label,
      path,
      value: getAt(config, [...path, 'reducedMotionPolicy']) as string | undefined,
    });
  const addNode = (path: ConfigPath, label: string) => {
    add(label, path);
    const resolved = resolveNode(config, path);
    if (resolved?.sharedPath)
      add(`Shared ${resolved.kind} “${resolved.refId}”`, resolved.sharedPath);
  };

  const { path } = selection;
  const kind = nodeKind(path);
  if (kind === 'effect') {
    addNode(path, isRegistryPath(path) ? `Shared effect “${path[1]}”` : 'This effect');
    const sequencePath = parentSequencePath(path);
    if (sequencePath) {
      if (isRegistryPath(sequencePath)) {
        if (selection.via) add('Sequence usage', selection.via);
        add(`Shared sequence “${sequencePath[1]}”`, sequencePath);
      } else addNode(sequencePath, 'Sequence');
    }
  } else if (kind === 'sequence') {
    addNode(path, isRegistryPath(path) ? `Shared sequence “${path[1]}”` : 'This sequence');
  }
  const owner = ownerInteraction(selection);
  if (owner != null) add('Interaction', ['interactions', owner]);
  levels.push({ label: 'Instance default', value: instanceDefault });
  return levels;
}

export interface PolicySummary {
  effective: string;
  from: string;
  replacement?: { id: string; exists: boolean; compatible: boolean };
}

export function summarizePolicy(
  config: InteractConfig,
  levels: PolicyLevel[],
  kind: EffectKind | null,
): PolicySummary {
  const level = levels.find((l) => l.value) ?? levels[levels.length - 1];
  const effective = level.value ?? 'collapse';
  const summary: PolicySummary = { effective, from: level.label };
  if (!['collapse', 'ignore', 'cancel'].includes(effective)) {
    const replacement = config.effects?.[effective] as Obj | undefined;
    summary.replacement = {
      id: effective,
      exists: !!replacement,
      compatible: !!replacement && (!kind || effectKind(replacement) === kind),
    };
  }
  return summary;
}

export function uniqueId(taken: Record<string, unknown> | undefined, base: string): string {
  const stem = base.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
  let id = stem;
  for (let i = 2; taken && id in taken; i++) id = `${stem}-${i}`;
  return id;
}

export function defaultEffect(kind: EffectKind): Obj {
  switch (kind) {
    case 'time':
      return {
        duration: 500,
        easing: 'ease-out',
        fill: 'both',
        namedEffect: { type: 'FadeIn' },
      };
    case 'scrub':
      return { fill: 'both', namedEffect: { type: 'FadeScroll' } };
    case 'state':
      return {
        stateAction: 'toggle',
        transition: {
          duration: 300,
          easing: 'ease',
          styleProperties: [{ name: 'transform', value: 'scale(1.05)' }],
        },
      };
  }
}
