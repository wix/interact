(() => {
  const script = document.currentScript;
  const config = new URL('docs-motion-config.js' + new URL(script.src).search, script.src).href;
  const runtime = Promise.all([
    import('https://esm.sh/@wix/interact@2.8.8/web'),
    import(config),
  ]).catch(() => null);

  // The page's own <interact-element>s. The build generates their CSS into docs-motion.css.
  runtime.then((loaded) => {
    if (loaded) loaded[0].Interact.create(loaded[1].config, loaded[1].options);
  });

  // Index 0 belongs to the page config.
  let nextIndex = 1;

  // Interact adopts its own, less specific sheets as elements bind. Generated rules stay ahead of
  // those, in mount order, because each config's transition list includes the earlier configs'.
  const generated = [];
  function adopt(css) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    const sheets = document.adoptedStyleSheets;
    sheets.splice(sheets.indexOf(generated.at(-1)) + 1, 0, sheet);
    generated.push(sheet);
    return () => {
      generated.splice(generated.indexOf(sheet), 1);
      sheets.splice(sheets.indexOf(sheet), 1);
    };
  }

  // For configs a script builds from elements it creates or enumerates, so their CSS is generated
  // here. Each setup owns one live config and reuses its slot on menu changes and touch glides.
  window.docsMotion = (setup) =>
    runtime.then((loaded) => {
      if (!loaded) return;
      const [api] = loaded;

      const configIndex = nextIndex++;
      function mount(config, elements) {
        const bindings = Object.entries(elements);
        for (const [key, element] of bindings) element.dataset.interactKey = key;
        const discard = adopt(api.generate(config, { useFirstChild: false, configIndex }));
        const instance = api.Interact.create(config, { useCustomElement: false, configIndex });
        for (const [, element] of bindings) api.add(element);

        return () => {
          instance.destroy({ clearCache: true });
          discard();
          for (const [key, element] of bindings) {
            if (element.dataset.interactKey === key) delete element.dataset.interactKey;
          }
        };
      }

      return setup(mount);
    });
})();
