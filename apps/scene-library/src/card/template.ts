import type { ComponentDefinition } from '../types';
import { media, photos } from '../media';
import css from './card.css?inline';

export const card: ComponentDefinition = {
  id: 'card',
  name: 'Product card',
  description: 'Product photo, details, price and an add-to-bag button',
  gesture: 'Hover the card: the photo eases closer and the button lifts.',
  tryLabel: 'Try photo zoom',
  starter: {
    effects: {
      'photo-zoom': {
        triggerType: 'alternate',
        duration: 700,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
        keyframeEffect: {
          name: 'photo-zoom',
          keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }],
        },
      },
    },
    interactions: [
      {
        key: 'card',
        trigger: 'hover',
        effects: [
          { key: 'card-image', selector: '.media', effectId: 'photo-zoom' },
          {
            key: 'card-cta',
            triggerType: 'alternate',
            duration: 300,
            easing: 'ease-out',
            fill: 'both',
            keyframeEffect: {
              name: 'cta-lift',
              keyframes: [
                { transform: 'none', boxShadow: '0 0 0 rgb(169 71 31 / 0)' },
                {
                  transform: 'translateY(-2px)',
                  boxShadow: '0 10px 20px -8px rgb(169 71 31 / 0.6)',
                },
              ],
            },
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'card', label: 'Card (root)' },
    { key: 'card-image', label: 'Image' },
    {
      key: 'card-photo',
      label: 'Photo (inside its frame)',
      parentKey: 'card-image',
      selector: '.media',
    },
    { key: 'card-title', label: 'Title' },
    { key: 'card-cta', label: 'CTA Button' },
    { key: 'card-badge', label: 'Badge', parentKey: 'card', selector: '.card-badge' },
    { key: 'card-price', label: 'Price', parentKey: 'card', selector: '.card-price' },
  ],
  css,
  html: `
    <interact-element data-interact-key="card">
      <article class="scene card">
        <interact-element data-interact-key="card-image">
          ${media(photos.pendant, {
            clip: 'card-image',
            alt: 'Dark basalt pendant with a drilled hole, photographed on white',
          })}
        </interact-element>
        <span class="card-badge">New in</span>
        <div class="card-body">
          <p class="scene-eyebrow">Basalt · Hand-finished</p>
          <interact-element data-interact-key="card-title">
            <h3 class="card-title">Tidewater Pendant</h3>
          </interact-element>
          <p class="card-text">Cut from a river-worn basalt pebble and oiled by hand. Every stone keeps its own grain, so no two pendants are alike.</p>
          <ul class="card-specs">
            <li>42 × 31 mm</li>
            <li>Waxed cotton cord</li>
            <li>Ships in 2 days</li>
          </ul>
          <div class="card-footer">
            <p class="card-price">€68 <span>incl. VAT</span></p>
            <interact-element data-interact-key="card-cta">
              <a class="card-cta" href="#bag">Add to bag</a>
            </interact-element>
          </div>
        </div>
      </article>
    </interact-element>
  `,
};
