import type { ComponentDefinition } from '../types';
import css from './nav-menu.css?inline';

const items = {
  isList: true,
  parentKey: 'nav-menu',
  listContainer: '.nav-menu',
  listItemSelector: '.nav-menu-item',
};

function navItem(label: string, hint: string, active = false): string {
  const id = label.toLowerCase().replace(/\s+/g, '-');
  return `
    <a class="nav-menu-item${active ? ' active' : ''}" href="#${id}"${active ? ' aria-current="page"' : ''}>
      <span class="nav-menu-label">${label}</span>
      <span class="nav-menu-hint">${hint}</span>
      <span class="nav-menu-underline" aria-hidden="true"></span>
    </a>
  `;
}

export const navMenu: ComponentDefinition = {
  id: 'nav-menu',
  name: 'Navigation',
  description: 'Primary navigation with hints, active state and a call to action',
  gesture: 'Hover or Tab through the links: each one draws its own underline.',
  tryLabel: 'Try link highlight',
  starter: {
    interactions: [
      {
        key: 'nav-menu',
        listContainer: '.nav-menu',
        listItemSelector: '.nav-menu-item',
        // Interest also answers keyboard focus, so Tab highlights links like hover does.
        trigger: 'interest',
        effects: [
          {
            key: 'nav-menu',
            listContainer: '.nav-menu',
            selector: '.nav-menu-underline',
            triggerType: 'alternate',
            duration: 320,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
            keyframeEffect: {
              name: 'underline-draw',
              keyframes: [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
            },
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'nav-menu', label: 'Nav (root)' },
    { ...items, key: 'nav-menu-item', label: 'Menu Item' },
    {
      ...items,
      key: 'nav-menu-underline',
      label: 'Item underline',
      selector: '.nav-menu-underline',
    },
    { key: 'nav-cta', label: 'CTA Button', parentKey: 'nav-menu', selector: '.nav-cta' },
  ],
  css,
  html: `
    <interact-element data-interact-key="nav-menu">
      <div class="scene nav">
        <a class="nav-brand" href="#home">Strata</a>
        <nav class="nav-menu" aria-label="Main">
          ${navItem('Shop', 'All 24 pieces', true)}
          ${navItem('Collections', 'Shells, stone, wood')}
          ${navItem('Field notes', 'The journal')}
          ${navItem('Archive', 'Past seasons')}
          ${navItem('Visit', 'Lisbon workshop')}
        </nav>
        <a class="nav-cta" href="#newsletter">Join the letter</a>
      </div>
    </interact-element>
  `,
};
