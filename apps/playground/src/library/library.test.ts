// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { address, components, matchReport, resolveElements, targetsForSource } from './index';
import type { ComponentKey } from './types';

function render(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

function listOf(keys: ComponentKey[], key: ComponentKey): ComponentKey | undefined {
  return keys.find(
    (k) =>
      k.listContainer === key.listContainer &&
      !k.selector &&
      (k.parentKey ?? k.key) === (key.parentKey ?? key.key),
  );
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('matchReport', () => {
  it('counts what an address matches in the scene template', () => {
    expect(matchReport('card-list', { key: 'card-list', listContainer: '.card-list' })).toEqual({
      kind: 'matches',
      count: 4,
    });
  });

  it('reports an unmatched imported address without changing it', () => {
    const ref = { key: 'card', selector: '.price-tag' };
    expect(matchReport('card', ref)).toEqual({ kind: 'unmatched' });
    expect(matchReport('card', { key: 'checkout' })).toEqual({ kind: 'unmatched' });
    expect(ref).toEqual({ key: 'card', selector: '.price-tag' });
  });

  it('applies the list item selector the way Interact does', () => {
    const items = { key: 'nav-menu', listContainer: '.nav-menu' };
    expect(matchReport('nav-menu', { ...items, listItemSelector: '.nav-menu-item' })).toEqual({
      kind: 'matches',
      count: 5,
    });
    expect(matchReport('nav-menu', { ...items, listItemSelector: '.typo' })).toEqual({
      kind: 'unmatched',
    });
    expect(
      matchReport('nav-menu', {
        ...items,
        listItemSelector: '.typo',
        selector: '.nav-menu-underline',
      }),
    ).toEqual({ kind: 'unmatched' });
  });

  it('defers SplitText parts to the running preview and ignores addresses without a key', () => {
    expect(matchReport('hero-section', { key: 'hero', selector: '.split-w' })).toEqual({
      kind: 'runtime',
    });
    expect(matchReport('hero-section', { selector: '.hero-title' })).toEqual({ kind: 'none' });
  });
});

it('declares the carousel slide titles as a per-slide target', () => {
  const carousel = components.find((c) => c.id === 'carousel')!;
  const title = carousel.keys.find((k) => k.key === 'carousel-title')!;
  const root = render(carousel.html);
  const titles = resolveElements(root, address(title));
  expect(titles.map((t) => t.textContent)).toEqual([
    'Lily studies',
    'Volcanic stone',
    'Leaf skeletons',
    'Spiral carvings',
  ]);
});

describe.each(components.map((c) => [c.id, c] as const))('%s scene', (_id, component) => {
  it('has unique interact keys', () => {
    const root = render(component.html);
    const keys = Array.from(root.querySelectorAll('interact-element')).map((el) =>
      el.getAttribute('data-interact-key'),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(component.keys.map((k) => [k.key, k] as const))('resolves the %s target', (_key, key) => {
    const root = render(component.html);
    const elements = resolveElements(root, address(key));
    expect(elements.length).toBeGreaterThan(0);
    if (!key.listContainer && !key.selector) {
      expect(root.querySelector(`[data-interact-key="${key.key}"]`)!.children).toHaveLength(1);
    }
  });

  it.each(component.keys.filter((k) => k.listContainer).map((k) => [k.key, k] as const))(
    'lines up the %s list with its items',
    (_key, key) => {
      const root = render(component.html);
      const list = listOf(component.keys, key);
      expect(list).toBeDefined();
      const items = resolveElements(root, address(list));
      if (list!.listItemSelector) {
        for (const item of items) expect(item.matches(list!.listItemSelector)).toBe(true);
      }
      if (key !== list) {
        const parts = resolveElements(root, address(key));
        expect(parts).toHaveLength(items.length);
        parts.forEach((part, i) => expect(items[i].contains(part)).toBe(true));
        items.forEach((_, i) =>
          expect(targetsForSource(root, address(list), address(key), i)).toEqual([parts[i]]),
        );
      }
    },
  );

  it('sets up and cleans up behaviour without errors', () => {
    const root = render(component.html);
    const cleanup = component.setup?.(root);
    expect(() => cleanup?.()).not.toThrow();
  });
});
