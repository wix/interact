import type { ComponentDefinition } from '../types';
import { media, photos, type Photo } from '../media';
import css from './card-list.css?inline';

const list = {
  parentKey: 'card-list',
  listContainer: '.card-list',
  listItemSelector: '.card-list-item',
  isList: true,
};

interface Note {
  id: string;
  image: Photo;
  alt: string;
  section: string;
  minutes: number;
  title: string;
  text: string;
}

function listItem({ id, image, alt, section, minutes, title, text }: Note): string {
  return `
    <article class="card-list-item">
      ${media(image, { clip: 'card-list-item-image', alt })}
      <div class="card-list-item-content">
        <p class="card-list-item-meta"><span>${section}</span> · ${minutes} min read</p>
        <h3 class="card-list-item-title"><a href="#${id}">${title}</a></h3>
        <p class="card-list-item-text">${text}</p>
      </div>
    </article>
  `;
}

export const cardList: ComponentDefinition = {
  id: 'card-list',
  name: 'Editorial list',
  description: 'Journal index with thumbnails, sections and excerpts',
  gesture: 'Scroll the list into view and its rows rise in one after another.',
  tryLabel: 'Try staggered rows',
  thumbnail: { align: 'start' },
  starter: {
    effects: {
      'row-rise': {
        duration: 650,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'backwards',
        keyframeEffect: {
          name: 'row-rise',
          keyframes: [
            { opacity: 0, transform: 'translateY(28px)' },
            { opacity: 1, transform: 'none' },
          ],
        },
      },
    },
    interactions: [
      {
        key: 'card-list',
        trigger: 'viewEnter',
        params: { threshold: 0.3 },
        sequences: [
          {
            offset: 120,
            effects: [
              {
                key: 'card-list',
                listContainer: '.card-list',
                listItemSelector: '.card-list-item',
                effectId: 'row-rise',
              },
            ],
          },
        ],
      },
    ],
  },
  keys: [
    { key: 'card-list', label: 'List (root)' },
    { ...list, key: 'card-list-item', label: 'List Item' },
    {
      ...list,
      key: 'card-list-image',
      label: 'Item thumbnail',
      selector: '.card-list-item-image',
    },
    { ...list, key: 'card-list-title', label: 'Item title', selector: '.card-list-item-title' },
  ],
  css,
  html: `
    <interact-element data-interact-key="card-list">
      <section class="scene card-list-scene" aria-labelledby="card-list-heading">
        <header class="card-list-header">
          <p class="scene-eyebrow">Field notes</p>
          <h2 class="card-list-heading" id="card-list-heading">From the journal</h2>
        </header>
        <div class="card-list">
          ${listItem({
            id: 'fiddleheads',
            image: photos.fern,
            alt: 'A fern frond uncurling from a tight spiral',
            section: 'Botany',
            minutes: 6,
            title: 'Why ferns unroll the way they do',
            text: 'A fiddlehead grows faster on the outside of its coil than the inside, and that small difference does all the work.',
          })}
          ${listItem({
            id: 'dolmens',
            image: photos.dolmen,
            alt: 'A stone table of three uprights and a capstone',
            section: 'Landscape',
            minutes: 9,
            title: 'Reading a dolmen in the rain',
            text: 'Five thousand years on, the capstone still sheds water exactly where its builders meant it to.',
          })}
          ${listItem({
            id: 'contours',
            image: photos.topoMap,
            alt: 'Contour lines on a survey map',
            section: 'Maps',
            minutes: 4,
            title: 'Contour lines, drawn by hand',
            text: 'We visited the last surveyor in the valley who still inks every line herself.',
          })}
          ${listItem({
            id: 'grasses',
            image: photos.tallGrass,
            alt: 'Tall grass seed heads against a pale sky',
            section: 'Seasons',
            minutes: 5,
            title: 'A field guide to late-summer grasses',
            text: 'Twelve species you can tell apart by their seed heads alone, from the roadside to the dunes.',
          })}
        </div>
      </section>
    </interact-element>
  `,
};
