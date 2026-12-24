import type { ComponentDefinition } from '../types';
import { media, photos } from '../media';
import css from './figure.css?inline';

export const figure: ComponentDefinition = {
  id: 'figure',
  name: 'Captioned figure',
  description: 'Feature photograph with numbered caption and credit',
  keys: [
    { key: 'figure', label: 'Figure (root)' },
    { key: 'figure-image', label: 'Image' },
    { key: 'figure-caption', label: 'Caption' },
    { key: 'figure-credit', label: 'Credit', parentKey: 'figure', selector: '.figure-credit' },
  ],
  css,
  html: `
    <interact-element data-interact-key="figure">
      <figure class="scene figure" aria-labelledby="figure-caption-text">
        <interact-element data-interact-key="figure-image">
          ${media(photos.desertPool, {
            clip: 'figure-image',
            alt: 'A rain pool in a hollow between sand dunes, reflecting clouds',
          })}
        </interact-element>
        <interact-element data-interact-key="figure-caption">
          <figcaption class="figure-caption">
            <span class="figure-index">Fig. 3</span>
            <span id="figure-caption-text">A rain pool holds the sky for a few hours after a storm in the Erg Chebbi dunes. By evening the sand has drunk it.</span>
            <span class="figure-credit">Photograph · Mira Okafor, 2026</span>
          </figcaption>
        </interact-element>
      </figure>
    </interact-element>
  `,
};
