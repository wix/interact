export const cards = {
  key: 'card-grid',
  listContainer: '.card-grid',
  listItemSelector: '.card-grid-item',
};

const parts = { key: cards.key, listContainer: cards.listContainer };

export const images = { ...parts, selector: '.card-grid-item-image' };

export const titles = { ...parts, selector: '.card-grid-item-title' };
