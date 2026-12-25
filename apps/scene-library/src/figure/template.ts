import type { ComponentDefinition } from '../types';
import { media, photos } from '../media';
import css from './figure.css?inline';

export const figure: ComponentDefinition = {
  id: 'figure',
  name: 'Captioned figure',
  description: 'Feature photograph with numbered caption and credit',
  gesture:
    'Scroll past the figure: the photo drifts inside its frame and the caption rises on its own range.',
  tryLabel: 'Try scroll parallax',
  starter: {
    interactions: [
      {
        key: 'figure',
        trigger: 'viewProgress',
        effects: [
          {
            key: 'figure-image',
            selector: '.media-wrapper',
            easing: 'linear',
            fill: 'both',
            rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
            rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
            keyframeEffect: {
              name: 'photo-drift',
              // Scaled up so the frame never shows the photo's edges while it moves.
              keyframes: [
                { transform: 'translateY(-7%) scale(1.2)' },
                { transform: 'translateY(7%) scale(1.2)' },
              ],
            },
          },
          {
            key: 'figure-caption',
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
            rangeStart: { name: 'entry', offset: { value: 40, unit: 'percentage' } },
            rangeEnd: { name: 'cover', offset: { value: 45, unit: 'percentage' } },
            keyframeEffect: {
              name: 'caption-rise',
              keyframes: [
                { opacity: 0, transform: 'translateY(40px)' },
                { opacity: 1, transform: 'none' },
              ],
            },
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'figure', label: 'Figure (root)' },
    { key: 'figure-image', label: 'Image' },
    {
      key: 'figure-photo',
      label: 'Photo (inside its frame)',
      parentKey: 'figure-image',
      selector: '.media-wrapper',
    },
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
