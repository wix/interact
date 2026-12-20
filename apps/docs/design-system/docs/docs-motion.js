(() => {
  const runtime = import('https://esm.sh/@wix/interact@2.8.8').catch(() => null);
  let nextIndex = 0;

  window.docsMotion = (setup) => runtime.then((api) => {
    if (!api) return;

    // Each setup owns one live config. Reuse its slot on resize, menu changes and touch glides.
    // generate() includes CSS lists for every index up to and including this one.
    const configIndex = nextIndex++;
    function mount(config, elements) {
      const bindings = Object.entries(elements);
      for (const [key, element] of bindings) element.dataset.interactKey = key;
      const style = document.createElement('style');
      style.textContent = api.generate(config, { useFirstChild: false, configIndex });
      document.head.appendChild(style);
      const instance = api.Interact.create(config, { useCustomElement: false, configIndex });
      for (const [, element] of bindings) api.add(element);

      return () => {
        instance.destroy({ clearCache: true });
        style.remove();
        for (const [key, element] of bindings) {
          if (element.dataset.interactKey === key) delete element.dataset.interactKey;
        }
      };
    }

    return setup(mount);
  });

  window.docsMotion((mount) => {
    const elements = {};
    const interactions = [];
    function interest(links, properties, selector) {
      for (const link of document.querySelectorAll(links)) {
        const key = 'docs-link-' + interactions.length;
        elements[key] = link;
        interactions.push({
          key,
          trigger: 'interest',
          effects: [{
            ...(selector && { selector }),
            stateAction: 'toggle',
            transition: {
              duration: 200,
              easing: 'ease',
              styleProperties: Object.entries(properties).map(([name, value]) => ({ name, value })),
            },
          }],
        });
      }
    }
    interest('a.nav-prev[href]', { color: '#fff' });
    interest('a.chnav[href]', { color: '#fff', 'border-color': 'var(--doc-border-strong)' });
    interest('a.trig', { opacity: '1', transform: 'translateY(-50%) translateX(0)' }, '.lk');
    if (interactions.length) mount({ interactions }, elements);
  });
})();
