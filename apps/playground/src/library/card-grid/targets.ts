import type { Effect } from '@wix/interact';

export const cards = {
  key: 'card-grid',
  listContainer: '.card-grid',
  listItemSelector: '.card-grid-item',
};

const parts = { key: cards.key, listContainer: cards.listContainer };

export const images = { ...parts, selector: '.card-grid-item-image' };

export const titles = { ...parts, selector: '.card-grid-item-title' };

/** The grid's photo zoom, shared by its starter and the stage's "Add hover zoom" shortcut. */
export const imageZoom: Effect = {
  triggerType: 'alternate',
  duration: 450,
  easing: 'ease-out',
  fill: 'both',
  keyframeEffect: {
    name: 'ImageZoom',
    keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }],
  },
};
