import { Interact, add, generate } from 'https://esm.sh/@wix/interact@2.8.8/web';

const links = [...document.querySelectorAll('a.vx-tag')];
const config = {
  interactions: links.map((_, i) => ({
    key: 'tag-' + i,
    trigger: 'interest',
    effects: [{
      stateAction: 'toggle',
      transition: {
        duration: 160,
        easing: 'ease-out',
        styleProperties: [{ name: 'color', value: 'var(--vx-hover)' }],
      },
    }],
  })),
};

const style = document.createElement('style');
style.textContent = generate(config, false);
document.head.appendChild(style);
Interact.create(config, { useCustomElement: false });
links.forEach((link, i) => {
  link.dataset.interactKey = config.interactions[i].key;
  add(link);
});
