import type { ComponentDefinition } from '../types';
import { media, photos, type Photo } from '../media';
import css from './carousel.css?inline';

const slides = {
  isList: true,
  parentKey: 'carousel',
  listContainer: '.carousel-track',
  listItemSelector: '.carousel-slide',
};

interface Slide {
  image: Photo;
  alt: string;
  kicker: string;
  title: string;
  text: string;
}

const SLIDES: Slide[] = [
  {
    image: photos.lily,
    alt: 'A lily flower seen from below, petals curling back',
    kicker: 'Collection 01',
    title: 'Lily studies',
    text: 'Pressed and cast in plaster, one bloom a week through June.',
  },
  {
    image: photos.moon,
    alt: 'Rough grey volcanic rock in raking light',
    kicker: 'Collection 02',
    title: 'Volcanic stone',
    text: 'Pumice and basalt from the Azores, cut into bowls and weights.',
  },
  {
    image: photos.leafVeins,
    alt: 'Close-up of the vein network of a leaf',
    kicker: 'Collection 03',
    title: 'Leaf skeletons',
    text: 'Leaves left in rainwater until only their veins remain.',
  },
  {
    image: photos.petroglyph,
    alt: 'A spiral carved into a rock face',
    kicker: 'Collection 04',
    title: 'Spiral carvings',
    text: 'Rubbings taken from Galician petroglyphs, printed on linen.',
  },
];

function slide({ image, alt, kicker, title, text }: Slide, index: number): string {
  return `
    <article class="carousel-slide" aria-roledescription="slide" aria-label="${index + 1} of ${SLIDES.length}: ${title}">
      ${media(image, { clip: 'carousel-slide-media', alt })}
      <div class="carousel-slide-overlay"></div>
      <div class="carousel-caption">
        <p class="carousel-kicker">${kicker}</p>
        <h3 class="carousel-title">${title}</h3>
        <p class="carousel-text">${text}</p>
      </div>
    </article>
  `;
}

function setupCarousel(root: HTMLElement): () => void {
  const track = root.querySelector<HTMLElement>('.carousel-track');
  const prev = root.querySelector<HTMLButtonElement>('.carousel-prev');
  const next = root.querySelector<HTMLButtonElement>('.carousel-next');
  const status = root.querySelector<HTMLElement>('.carousel-status');
  if (!track || !prev || !next) return () => {};
  const items = Array.from(track.children) as HTMLElement[];
  const dots = Array.from(root.querySelectorAll<HTMLButtonElement>('.carousel-dot'));
  const controller = new AbortController();
  const { signal } = controller;
  let current = -1;

  const show = (index: number) => {
    if (index === current) return;
    current = index;
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === index);
      dot.setAttribute('aria-current', String(i === index));
    });
    prev.disabled = index === 0;
    next.disabled = index === items.length - 1;
    if (status) status.textContent = `${index + 1} / ${items.length}`;
  };

  const nearest = () => {
    if (track.scrollLeft >= track.scrollWidth - track.clientWidth - 2) return items.length - 1;
    let best = 0;
    items.forEach((item, i) => {
      if (
        Math.abs(item.offsetLeft - track.scrollLeft) <
        Math.abs(items[best].offsetLeft - track.scrollLeft)
      )
        best = i;
    });
    return best;
  };

  const go = (index: number) => {
    const target = items[Math.max(0, Math.min(index, items.length - 1))];
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: target.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
  };

  prev.addEventListener('click', () => go(current - 1), { signal });
  next.addEventListener('click', () => go(current + 1), { signal });
  dots.forEach((dot, i) => dot.addEventListener('click', () => go(i), { signal }));
  track.addEventListener('scroll', () => show(nearest()), { passive: true, signal });
  show(nearest());

  return () => controller.abort();
}

export const carousel: ComponentDefinition = {
  id: 'carousel',
  name: 'Carousel',
  description: 'Horizontal, swipeable carousel with arrows, dots and captions',
  gesture: 'Swipe or use the arrows: each caption rises as its slide snaps in.',
  tryLabel: 'Try slide captions',
  innerScroller: '.carousel-track',
  starter: {
    effects: {
      'caption-rise': {
        triggerType: 'repeat',
        duration: 650,
        delay: 120,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
        keyframeEffect: {
          name: 'caption-rise',
          keyframes: [
            { opacity: 0, transform: 'translateY(24px)' },
            { opacity: 1, transform: 'none' },
          ],
        },
      },
    },
    interactions: [
      {
        key: 'carousel',
        listContainer: slides.listContainer,
        listItemSelector: slides.listItemSelector,
        // Slides enter view inside the track, so this fires as the carousel scrolls sideways.
        trigger: 'viewEnter',
        params: { threshold: 0.6 },
        effects: [
          {
            key: 'carousel',
            listContainer: slides.listContainer,
            selector: '.carousel-caption',
            effectId: 'caption-rise',
          },
          {
            key: 'carousel',
            listContainer: slides.listContainer,
            selector: '.carousel-slide-media',
            triggerType: 'repeat',
            duration: 1200,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
            keyframeEffect: {
              name: 'image-settle',
              keyframes: [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
            },
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'carousel', label: 'Carousel (root)' },
    { ...slides, key: 'carousel-slide', label: 'Slide' },
    { ...slides, key: 'carousel-title', label: 'Slide Title', selector: '.carousel-title' },
    { ...slides, key: 'carousel-image', label: 'Slide image', selector: '.carousel-slide-media' },
    {
      ...slides,
      key: 'carousel-caption',
      label: 'Slide caption',
      selector: '.carousel-caption',
    },
    { key: 'carousel-arrow', label: 'Arrows', parentKey: 'carousel', selector: '.carousel-arrow' },
  ],
  css,
  setup: setupCarousel,
  html: `
    <interact-element data-interact-key="carousel">
      <section class="scene carousel" aria-roledescription="carousel" aria-label="Collections">
        <div class="carousel-track" tabindex="0" aria-label="Slides, scroll horizontally">
          ${SLIDES.map(slide).join('')}
        </div>
        <div class="carousel-controls">
          <button class="carousel-arrow carousel-prev" type="button" aria-label="Previous slide">←</button>
          <div class="carousel-dots">
            ${SLIDES.map(
              (s, i) =>
                `<button class="carousel-dot" type="button" aria-label="Show slide ${i + 1}: ${s.title}"></button>`,
            ).join('')}
          </div>
          <p class="carousel-status" aria-live="polite"></p>
          <button class="carousel-arrow carousel-next" type="button" aria-label="Next slide">→</button>
        </div>
      </section>
    </interact-element>
  `,
};
