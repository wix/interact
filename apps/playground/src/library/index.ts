import type { ComponentDefinition, ComponentKey } from './types';
import sceneCss from './scene.css?inline';

import { card } from './card/template';
import { cardList } from './card-list/template';
import { cardGrid } from './card-grid/template';
import { heroSection } from './hero-section/template';
import { figure } from './figure/template';
import { header } from './header/template';
import { navMenu } from './nav-menu/template';
import { carousel } from './carousel/template';

export const components: ComponentDefinition[] = [
  card,
  cardList,
  cardGrid,
  heroSection,
  figure,
  header,
  navMenu,
  carousel,
].map((definition) => ({ ...definition, css: `${sceneCss}\n${definition.css}` }));

export function getComponent(id: string): ComponentDefinition | undefined {
  return components.find((c) => c.id === id);
}

export function address(key?: ComponentKey) {
  return {
    key: key?.parentKey ?? key?.key ?? '',
    listContainer: key?.listContainer,
    listItemSelector: key?.selector ? undefined : key?.listItemSelector,
    selector: key?.selector,
  };
}

export function matchesKey(key: ComponentKey, ref: Partial<ReturnType<typeof address>>) {
  return (
    address(key).key === ref.key &&
    key.listContainer === ref.listContainer &&
    key.selector === ref.selector
  );
}

export interface ElementAddress {
  key?: string;
  listContainer?: string;
  selector?: string;
}

function queryAll(root: ParentNode, selector: string): Element[] {
  try {
    return Array.from(root.querySelectorAll(selector));
  } catch {
    return [];
  }
}

export function keyElement(scope: ParentNode, key: string): Element | undefined {
  return queryAll(
    scope,
    `interact-element[data-interact-key="${key.replace(/["\\]/g, '\\$&')}"]`,
  )[0];
}

/** The elements Interact binds for an address in custom-element mode, in document order. */
export function resolveElements(scope: ParentNode, ref: ElementAddress): Element[] {
  const root = ref.key ? keyElement(scope, ref.key) : undefined;
  if (!root) return [];
  if (ref.listContainer) {
    const container = queryAll(root, ref.listContainer)[0];
    if (!container) return [];
    return ref.selector ? queryAll(container, ref.selector) : Array.from(container.children);
  }
  if (ref.selector) return queryAll(root, ref.selector);
  return root.firstElementChild ? [root.firstElementChild] : [];
}

/** Whether Interact treats the address as a list of elements rather than one element. */
export function isMultiple(ref: ElementAddress): boolean {
  return !!(ref.listContainer || ref.selector);
}

/**
 * The targets a trigger on one source element animates. Interact pairs list sources with list
 * targets by index, so item `index` only moves its own target.
 */
export function targetsForSource(
  scope: ParentNode,
  source: ElementAddress,
  target: ElementAddress,
  index: number,
): Element[] {
  const targets = resolveElements(scope, target);
  if (!isMultiple(source) || !isMultiple(target)) return targets;
  return targets[index] ? [targets[index]] : [];
}

export type { ComponentDefinition, ComponentKey } from './types';
