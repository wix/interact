import type { InteractConfig } from '@wix/interact';
import { ADDRESS_FIELDS, effectPath, type Focus } from '../model/draft';
import { getAt, isObj, setAt, type ConfigPath, type Obj } from '../model/paths';

/** Config surgery the structural exercises share: they move effects between interactions. */

export function interactionsOf(config: InteractConfig): Obj[] {
  return config.interactions as unknown as Obj[];
}

export function effectsOf(node: Obj | undefined): Obj[] {
  return Array.isArray(node?.effects) ? (node!.effects as Obj[]) : [];
}

/** An address's fields, in JSON order, without the rest of the node. */
export function addressOf(node: Obj): Obj {
  return Object.fromEntries(
    ADDRESS_FIELDS.filter((field) => node[field] !== undefined).map((field) => [
      field,
      node[field],
    ]),
  );
}

/** A node without its address fields and the named others. */
export function without(node: Obj, ...fields: string[]): Obj {
  const drop = new Set<string>([...ADDRESS_FIELDS, ...fields]);
  return Object.fromEntries(Object.entries(node).filter(([field]) => !drop.has(field)));
}

/** The index of the first direct effect of an interaction whose `selector` is `selector`. */
export function effectIndexBySelector(interaction: Obj | undefined, selector: string): number {
  return effectsOf(interaction).findIndex((effect) => effect.selector === selector);
}

export function setInteractions(config: InteractConfig, interactions: Obj[]): InteractConfig {
  return setAt(config, ['interactions'], interactions);
}

/** Names a condition the effect at `focus` must meet, defining it at the root if needed. */
export function addCondition(
  config: InteractConfig,
  focus: Focus,
  name: string,
  condition: { type: string; predicate: string },
): { config: InteractConfig; paths: ConfigPath[] } | undefined {
  const entryPath = effectPath(focus);
  const entry = getAt(config, entryPath);
  const existing = getAt(config, ['conditions', name]);
  if (!isObj(entry) || (existing !== undefined && !isObj(existing))) return undefined;
  const names = Array.isArray(entry.conditions) ? (entry.conditions as string[]) : [];
  if (names.includes(name)) return undefined;
  let next = config;
  const paths: ConfigPath[] = [];
  if (!existing) {
    next = setAt(next, ['conditions', name], condition);
    paths.push(['conditions', name]);
  }
  next = setAt(next, [...entryPath, 'conditions'], [...names, name]);
  paths.push([...entryPath, 'conditions']);
  return { config: next, paths };
}

function conditionUsers(config: InteractConfig, name: string): number {
  let count = 0;
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!isObj(node)) return;
    if (Array.isArray(node.conditions) && node.conditions.includes(name)) count += 1;
    Object.values(node).forEach(visit);
  };
  visit(config.interactions);
  visit(config.effects);
  visit(config.sequences);
  return count;
}

/** Drops a condition from the effect at `focus`, and its definition once nothing uses it. */
export function removeCondition(
  config: InteractConfig,
  focus: Focus,
  name: string,
): { config: InteractConfig; paths: ConfigPath[] } | undefined {
  const entryPath = effectPath(focus);
  const entry = getAt(config, entryPath);
  if (!isObj(entry) || !Array.isArray(entry.conditions) || !entry.conditions.includes(name))
    return undefined;
  const rest = (entry.conditions as string[]).filter((n) => n !== name);
  let next = setAt(config, [...entryPath, 'conditions'], rest.length ? rest : undefined);
  const paths: ConfigPath[] = rest.length ? [[...entryPath, 'conditions']] : [];
  if (!conditionUsers(next, name)) next = setAt(next, ['conditions', name], undefined);
  return { config: next, paths };
}
