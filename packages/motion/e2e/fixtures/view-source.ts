import { getCSSAnimation, getWebAnimation, getScrubScene } from '@wix/motion';
import type { ScrubAnimationOptions, ScrubScrollScene } from '@wix/motion';
import { VIEW_SOURCE_IDS } from '../constants/view-source';

type ViewSourceFixtureWindow = typeof window & {
  supportsViewTimeline: boolean;
};

const supportsViewTimeline = typeof window.ViewTimeline !== 'undefined';

const FADE_IN: ScrubAnimationOptions = {
  keyframeEffect: { name: 'panel-fade-in', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
  endOffset: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
  fill: 'both',
  easing: 'linear',
};

// The part of the step's scroll that it covers the viewport for, like the `contain` range
function calculateContainProgress(step: HTMLElement): number {
  const { top, height } = step.getBoundingClientRect();
  return Math.max(0, Math.min(1, -top / (height - window.innerHeight)));
}

function animateWithWaapi(id: string): void {
  const element = document.getElementById(id) as HTMLElement;
  const trigger = { trigger: 'view-progress' as const, element };

  if (supportsViewTimeline) {
    getWebAnimation(element, FADE_IN, trigger);
    return;
  }

  const scenes = getScrubScene(element, FADE_IN, trigger) as ScrubScrollScene[];
  const scrub = () =>
    scenes.forEach((scene) => scene.effect({}, calculateContainProgress(scene.viewSource)));

  window.addEventListener('scroll', scrub, { passive: true });
  scrub();
}

function animateWithCss(id: string): void {
  const [{ name, animation, animationTimeline, providedViewRange }] = getCSSAnimation(id, FADE_IN, {
    trigger: 'view-progress',
    id: `${id}-timeline`,
    componentId: id,
  });

  const style = document.createElement('style');
  style.textContent = `
    @keyframes ${name} { from { opacity: 0; } to { opacity: 1; } }
    #${id} {
      animation: ${animation};
      animation-play-state: running;
      animation-timeline: var(--motion-view-source, ${animationTimeline});
      animation-range: ${providedViewRange};
    }
  `;
  document.head.append(style);
}

animateWithWaapi(VIEW_SOURCE_IDS.firstPanelWaapi);
animateWithWaapi(VIEW_SOURCE_IDS.secondPanelWaapi);
animateWithCss(VIEW_SOURCE_IDS.firstPanelCss);
animateWithCss(VIEW_SOURCE_IDS.secondPanelCss);

(window as ViewSourceFixtureWindow).supportsViewTimeline = supportsViewTimeline;
