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
  listItemSelector?: string;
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
    // Interact takes the container's children, or only those matching the item selector.
    const items = Array.from(container.children).filter((item) => {
      try {
        return !ref.listItemSelector || item.matches(ref.listItemSelector);
      } catch {
        return false;
      }
    });
    return ref.selector ? items.flatMap((item) => queryAll(item, ref.selector!)) : items;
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

const sceneTemplates = new Map<string, DocumentFragment>();

/** The scene's markup as written, before setup or plugins change it. Parsed once, never live. */
function sceneTemplate(definition: ComponentDefinition): DocumentFragment {
  let fragment = sceneTemplates.get(definition.id);
  if (!fragment) {
    const template = document.createElement('template');
    template.innerHTML = definition.html;
    fragment = template.content;
    sceneTemplates.set(definition.id, fragment);
  }
  return fragment;
}

/** Selectors of parts SplitText creates when the preview runs; the template has none. */
const SPLIT_PART = /\.split-[cwls]\b/;

export type MatchReport =
  | { kind: 'none' }
  | { kind: 'runtime' }
  | { kind: 'matches'; count: number }
  | { kind: 'unmatched' };

/**
 * How an address resolves against an example's markup. Reports, never repairs: an address that
 * matches nothing may still be right for the page the config is written for.
 */
export function matchReport(componentId: string, ref: ElementAddress): MatchReport {
  const definition = getComponent(componentId);
  if (!definition || !ref.key) return { kind: 'none' };
  if (ref.selector && SPLIT_PART.test(ref.selector)) return { kind: 'runtime' };
  const count = resolveElements(sceneTemplate(definition), ref).length;
  return count ? { kind: 'matches', count } : { kind: 'unmatched' };
}

export type { ComponentDefinition, ComponentKey, Thumbnail } from './types';
/** The portfolio grid's addresses and photo zoom, shared by its starter and the playground's "Add hover zoom" shortcut. */
export * as cardGridTargets from './card-grid/targets';
