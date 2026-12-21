import type { ComponentDefinition, ComponentKey } from './types';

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
];

export function getComponent(id: string): ComponentDefinition | undefined {
  return components.find((c) => c.id === id);
}

export function address(key?: ComponentKey) {
  return {
    key: key?.parentKey ?? key?.key ?? '',
    listContainer: key?.listContainer,
    listItemSelector: key?.listItemSelector,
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

export type { ComponentDefinition, ComponentKey } from './types';
