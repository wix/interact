import type { ComponentDefinition } from '../types';
import { media, photos } from '../media';
import css from './hero-section.css?inline';

export const heroSection: ComponentDefinition = {
  id: 'hero-section',
  name: 'Campaign hero',
  description: 'Layered background and foreground photos with headline and call to action',
  keys: [
    { key: 'hero', label: 'Hero (root)' },
    { key: 'hero-image', label: 'Background' },
    { key: 'hero-object', label: 'Foreground object' },
    { key: 'hero-title', label: 'Title' },
    { key: 'hero-text', label: 'Text' },
    { key: 'hero-cta', label: 'CTA Button' },
    { key: 'hero-eyebrow', label: 'Eyebrow', parentKey: 'hero', selector: '.hero-eyebrow' },
  ],
  css,
  html: `
    <interact-element data-interact-key="hero">
      <section class="scene hero" aria-labelledby="hero-heading">
        <interact-element data-interact-key="hero-image">
          ${media(photos.ripples, { clip: 'hero-image', alt: '' })}
        </interact-element>
        <div class="hero-scrim"></div>
        <interact-element data-interact-key="hero-object">
          <img class="hero-object" src="${photos.conch.src}" width="${photos.conch.width}" height="${photos.conch.height}" alt="" decoding="async">
        </interact-element>
        <div class="hero-content">
          <p class="hero-eyebrow">Winter collection · 2027</p>
          <interact-element data-interact-key="hero-title">
            <h1 class="hero-title" id="hero-heading">Objects shaped by water</h1>
          </interact-element>
          <interact-element data-interact-key="hero-text">
            <p class="hero-text">Twenty-four pieces of stone, shell and driftwood, gathered along the Atlantic coast and finished by hand in our Lisbon workshop.</p>
          </interact-element>
          <div class="hero-actions">
            <interact-element data-interact-key="hero-cta">
              <a class="hero-cta" href="#collection">Explore the collection</a>
            </interact-element>
            <a class="hero-link" href="#story">Our story</a>
          </div>
        </div>
      </section>
    </interact-element>
  `,
};
