import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Interact } from '../src/web';
import { InteractionController } from '../src/core/InteractionController';
import { generate } from '../src/core/css';
import { createTransitionCSS } from '../src/utils';
import type { Effect, InteractConfig, IInteractElement, Interaction } from '../src/types';

const KEY = 'gallery';
const LIST = '.list';

const openEffect = { transitionProperties: [{ name: '--open', value: '1' }] };

const configOf = (
  interaction: Omit<Interaction, 'key' | 'effects'>,
  effect: Partial<Effect> = {},
) =>
  ({
    interactions: [
      {
        key: KEY,
        listContainer: LIST,
        ...interaction,
        effects: [{ key: KEY, listContainer: LIST, effectId: 'open', ...effect }],
      },
    ],
    effects: { open: openEffect },
  }) as InteractConfig;

function renderList(itemCount: number) {
  const root = document.createElement('interact-element') as IInteractElement;
  const list = document.createElement('div');
  list.className = 'list';
  const items = Array.from({ length: itemCount }, () => {
    const item = document.createElement('div');
    const media = document.createElement('img');
    media.className = 'media';
    item.append(media);
    list.append(item);
    return item;
  });
  root.append(list);
  document.body.append(root);
  new InteractionController(root, KEY, { useFirstChild: true }).connect(KEY);
  return { root, items };
}

const statesOf = (element: HTMLElement) => element.dataset.interactEffect ?? '';

describe('a state effect on list items', () => {
  let renderedRules: string[];

  beforeEach(() => {
    renderedRules = [];
    (window as any).CSSStyleSheet = class CSSStyleSheet {
      constructor() {
        return {
          cssRules: [],
          replaceSync: (css: string) => renderedRules.push(css),
          insertRule: (rule: string) => renderedRules.push(rule),
        };
      }
    };
  });

  afterEach(() => {
    Interact.destroy();
    document.body.innerHTML = '';
  });

  it('writes the state on the hovered item and clears it on leave', () => {
    Interact.create(configOf({ trigger: 'hover' }), { useCustomElement: true });
    const { root, items } = renderList(3);

    items[1].dispatchEvent(new MouseEvent('mouseenter'));
    expect(items.map(statesOf)).toEqual(['', 'open', '']);
    expect(statesOf(root)).toBe('');

    items[1].dispatchEvent(new MouseEvent('mouseleave'));
    expect(items.map(statesOf)).toEqual(['', '', '']);
  });

  it('toggles the state of the clicked item on and off', () => {
    Interact.create(configOf({ trigger: 'click' }, { stateAction: 'toggle' }), {
      useCustomElement: true,
    });
    const { items } = renderList(2);

    items[0].dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(items.map(statesOf)).toEqual(['open', '']);

    items[1].dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(items.map(statesOf)).toEqual(['open', 'open']);

    items[0].dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(items.map(statesOf)).toEqual(['', 'open']);
  });

  it('writes the state on the item that holds a selected target', () => {
    Interact.create(configOf({ trigger: 'hover' }, { selector: '.media' }), {
      useCustomElement: true,
    });
    const { items } = renderList(2);

    items[1].dispatchEvent(new MouseEvent('mouseenter'));
    expect(items.map(statesOf)).toEqual(['', 'open']);
    expect(statesOf(items[1].querySelector('.media')!)).toBe('');
  });

  it('leaves an item that does not match listItemSelector alone', () => {
    Interact.create(
      {
        interactions: [
          {
            key: KEY,
            listContainer: LIST,
            trigger: 'hover',
            effects: [
              {
                key: KEY,
                listContainer: LIST,
                listItemSelector: ':nth-child(2)',
                effectId: 'open',
              },
            ],
          },
        ],
        effects: { open: openEffect },
      } as InteractConfig,
      { useCustomElement: true },
    );
    const { items } = renderList(2);

    items[0].dispatchEvent(new MouseEvent('mouseenter'));
    items[1].dispatchEvent(new MouseEvent('mouseenter'));
    expect(items.map(statesOf)).toEqual(['', 'open']);
  });

  it('renders the state rule on the item', () => {
    Interact.create(configOf({ trigger: 'hover' }), { useCustomElement: true });
    renderList(1);

    expect(renderedRules.join('\n')).toContain(
      `[data-interact-key="${KEY}"] ${LIST} > *[data-interact-effect~="open"] {`,
    );
  });
});

describe('createTransitionCSS for list item states', () => {
  it('reads the state on the item, for the item and for targets inside it', () => {
    const [rule] = createTransitionCSS({
      key: KEY,
      effectId: 'open',
      transitionProperties: [{ name: '--open', value: '1' }],
      itemStateSelectors: [
        `${LIST} > *[data-interact-effect~="open"] :is(.media)`,
        `${LIST} > *[data-interact-effect~="open"]:is(.media)`,
      ],
    });

    expect(rule).toContain(
      `[data-interact-key="${KEY}"] ${LIST} > *[data-interact-effect~="open"] :is(.media),`,
    );
    expect(rule).toContain(
      `[data-interact-key="${KEY}"] ${LIST} > *[data-interact-effect~="open"]:is(.media) {`,
    );
    expect(rule).not.toContain(':state(open)');
  });
});

describe('generate for list item states', () => {
  it('puts the state on the item instead of the keyed element', () => {
    const css = generate(configOf({ trigger: 'interest' }));

    expect(css).toContain(
      `[data-interact-key="${KEY}"] ${LIST} > *[data-interact-effect~="open"] {\n  --open: 1;`,
    );
    expect(css).not.toContain(':state(open)');
  });

  it('keeps the listItemSelector and the target selector', () => {
    const css = generate(
      configOf({ trigger: 'click' }, { listItemSelector: '.item', selector: '.media' }),
    );

    expect(css).toContain(`${LIST} > .item[data-interact-effect~="open"] :is(.media)`);
    expect(css).toContain(`${LIST} > .item[data-interact-effect~="open"]:is(.media)`);
  });

  it('keeps the state on the keyed element outside a list', () => {
    const css = generate({
      interactions: [{ key: KEY, trigger: 'click', effects: [{ key: KEY, effectId: 'open' }] }],
      effects: { open: openEffect },
    } as InteractConfig);

    expect(css).toContain(
      `[data-interact-key="${KEY}"]:is(:state(open), :--open, [data-interact-effect~="open"])`,
    );
  });
});
