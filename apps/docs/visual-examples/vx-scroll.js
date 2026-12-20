import { Interact, add } from 'https://esm.sh/@wix/interact@2.8.8/web';

// Scroll the real viewport so replay and section links use the same triggers as user input.
export function scrollControls(viewport) {
  let active;

  function cancel() {
    const previous = active;
    active = null;
    previous?.destroy({ clearCache: true });
  }

  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'resize', 'popstate', 'pagehide']) {
    window.addEventListener(event, cancel, { capture: true, passive: true });
  }

  return (top, instant = false) => {
    cancel();
    const from = viewport.scrollTop;
    if (instant || from === top || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      viewport.scrollTop = top;
      return;
    }

    const key = 'viewport-travel';
    const instance = Interact.create({
      interactions: [{
        key, trigger: 'viewEnter', params: { threshold: 0 },
        effects: [{
          triggerType: 'once', duration: 650, easing: 'ease', fill: 'both',
          customEffect: (_, progress) => {
            if (progress === null || active !== instance) return;
            viewport.scrollTop = from + (top - from) * progress;
            if (progress === 1) queueMicrotask(() => { if (active === instance) cancel(); });
          },
        }],
      }],
    }, { useCustomElement: false });
    active = instance;
    add(viewport, key);
  };
}
