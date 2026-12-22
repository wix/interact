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
          // A forwards fill leaves the finished animation available for reuse on the next trip.
          triggerType: 'once', duration: 650, easing: 'ease', fill: 'backwards',
          customEffect: (_, progress) => {
            if (active !== instance) return;
            // With no forwards fill, the last frame can go straight to null.
            if (progress === null || progress === 1) {
              viewport.scrollTop = top;
              queueMicrotask(() => { if (active === instance) cancel(); });
            } else {
              viewport.scrollTop = from + (top - from) * progress;
            }
          },
        }],
      }],
    }, { useCustomElement: false });
    active = instance;
    add(viewport, key);
  };
}
