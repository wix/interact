import type { ComponentDefinition } from '../types';
import css from './card-grid.css?inline';
import { cards, images } from './targets';

function gridItem(title: string, text: string): string {
  return `
    <div class="card-grid-item" tabindex="0">
      <div class="frame"><div class="card-grid-item-image"></div></div>
      <div class="card-grid-item-body">
        <h4 class="card-grid-item-title">${title}</h4>
        <p class="card-grid-item-text">${text}</p>
      </div>
    </div>
  `;
}

export const cardGrid: ComponentDefinition = {
  id: 'card-grid',
  name: 'Card Grid',
  description: '3-column responsive grid of cards',
  keys: [
    { key: 'card-grid', label: 'Grid (root)' },
    {
      ...cards,
      key: 'card-grid-item',
      label: 'Grid Item',
      isList: true,
      parentKey: cards.key,
    },
    {
      ...images,
      key: 'card-grid-image',
      label: 'Card image',
      isList: true,
      parentKey: images.key,
    },
  ],
  css,
  html: `
    <interact-element data-interact-key="card-grid">
      <div class="card-grid">
        ${gridItem('Orbit', 'Study 01')}
        ${gridItem('Afterglow', 'Study 02')}
        ${gridItem('Tidal', 'Study 03')}
        ${gridItem('Solstice', 'Study 04')}
        ${gridItem('Ember', 'Study 05')}
        ${gridItem('Glacier', 'Study 06')}
      </div>
    </interact-element>
  `,
};
