import type { InteractConfig } from '@wix/interact';
import {
  effectKind,
  ownerInteraction,
  referenceCount,
  resolveNode,
  TARGET_KEYS,
  triggerDef,
  type EditScope,
  type EffectKind,
  type Obj,
  type ResolvedNode,
  type Selection,
  type TriggerDef,
} from './entities';
import type { ConfigPath } from './paths';

/** How the inspector reads and writes the selected node. */
export interface EditContext {
  selection: Selection;
  node: ResolvedNode;
  /** Set for references: edit the shared definition or override it at this location. */
  scope: EditScope | null;
  /** How many places use the shared definition. */
  usages: number;
  /** Where body fields are written. Targeting fields are always written to `node.path`. */
  writePath: ConfigPath;
  /** The values shown: what applies at this location, or the shared definition in shared scope. */
  values: Obj;
  /** Fields set at this location over the shared definition. */
  overridden: string[];
  /** Locations whose issues belong to this node. */
  issueBases: ConfigPath[];
  trigger: TriggerDef | undefined;
  kind: EffectKind | null;
}

export function editContext(config: InteractConfig, selection: Selection): EditContext | null {
  const node = resolveNode(config, selection.path);
  if (!node) return null;
  const owner = ownerInteraction(selection);
  const trigger = owner != null ? triggerDef(config.interactions[owner]?.trigger) : undefined;
  const base = {
    selection,
    node,
    trigger,
    kind: node.kind === 'effect' ? effectKind(node.merged) : null,
  };
  if (!node.isRef || !node.sharedPath || !node.refId) {
    return {
      ...base,
      scope: null,
      usages: 0,
      writePath: node.path,
      values: node.local,
      overridden: [],
      issueBases: [node.path],
    };
  }
  const registry = node.kind === 'effect' ? 'effects' : 'sequences';
  const usages = referenceCount(config, registry, node.refId);
  const scope = selection.scope ?? (usages > 1 ? 'local' : 'shared');
  const targetValues = Object.fromEntries(
    TARGET_KEYS.filter((key) => key in node.local).map((key) => [key, node.local[key]]),
  );
  return {
    ...base,
    scope,
    usages,
    writePath: scope === 'shared' ? node.sharedPath : node.path,
    values: scope === 'shared' ? { ...node.shared, ...targetValues } : node.merged,
    overridden: node.overrides,
    issueBases: [node.path, node.sharedPath],
  };
}

/** Where a field is written: targeting stays at the location, everything else follows the scope. */
export function fieldPath(ctx: EditContext, key: string): ConfigPath {
  const isTarget = (TARGET_KEYS as readonly string[]).includes(key);
  return [...(isTarget ? ctx.node.path : ctx.writePath), key];
}
