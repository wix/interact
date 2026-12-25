import type { ComponentDefinition } from '../types';
import { media, photos, type Photo } from '../media';
import css from './card-grid.css?inline';
import { cards, imageZoom, images, titles } from './targets';

function gridItem(id: string, image: Photo, alt: string, title: string, text: string): string {
  return `
    <a class="card-grid-item" href="#${id}">
      ${media(image, { clip: 'frame', wrapper: 'card-grid-item-image', alt })}
      <div class="card-grid-item-body">
        <h3 class="card-grid-item-title">${title}</h3>
        <p class="card-grid-item-text">${text}</p>
      </div>
    </a>
  `;
}

export const cardGrid: ComponentDefinition = {
  id: 'card-grid',
  name: 'Portfolio grid',
  description: 'Responsive grid of collection pieces with photos and captions',
  gesture: 'Hover a piece and only its photo zooms.',
  tryLabel: 'Try image zoom',
  starter: {
    effects: { zoom: imageZoom },
    interactions: [{ ...cards, trigger: 'hover', effects: [{ ...images, effectId: 'zoom' }] }],
  },
  keys: [
    { key: 'card-grid', label: 'Grid (root)' },
    { ...cards, key: 'card-grid-item', label: 'Grid Item', isList: true, parentKey: cards.key },
    { ...images, key: 'card-grid-image', label: 'Card image', isList: true, parentKey: images.key },
    { ...titles, key: 'card-grid-title', label: 'Card title', isList: true, parentKey: titles.key },
  ],
  css,
  html: `
    <interact-element data-interact-key="card-grid">
      <section class="scene portfolio" aria-labelledby="portfolio-heading">
        <header class="portfolio-header">
          <div>
            <p class="scene-eyebrow">Collection</p>
            <h2 class="portfolio-heading" id="portfolio-heading">Forms from the shoreline</h2>
          </div>
          <p class="portfolio-count">6 of 24 pieces</p>
        </header>
        <div class="card-grid">
          ${gridItem('ammonite', photos.ammonite, 'Ribbed spiral of an ammonite fossil in rock', 'Ammonite', 'Jurassic · Dorset')}
          ${gridItem('conch', photos.conch, 'Spined conch shell lit against black', 'Fighting conch', 'Shell · Florida Keys')}
          ${gridItem('mask', photos.stoneMask, 'Oval stone with two notched sides', 'Net weight', 'Granite · Galicia')}
          ${gridItem('horse', photos.horse, 'Small clay horse figurine', 'Votive horse', 'Clay · Cyprus')}
          ${gridItem('scallop', photos.scallop, 'Fan-shaped ribbed scallop shell', 'Scallop', 'Shell · Brittany')}
          ${gridItem('snail', photos.snail, 'Coiled land-snail shell', 'Banded snail', 'Shell · Azores')}
        </div>
      </section>
    </interact-element>
  `,
};
