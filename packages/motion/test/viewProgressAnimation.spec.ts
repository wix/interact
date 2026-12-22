import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createViewProgressAnimation,
  setViewProgressRanges,
} from '../src/api/viewProgressAnimation';

const timeline = {} as AnimationTimeline;
const sheets: string[] = [];

function stubBrowser({ rejectsViewportUnits }: { rejectsViewportUnits: boolean }) {
  vi.stubGlobal(
    'KeyframeEffect',
    vi.fn(function (target: Element) {
      return { target };
    }),
  );
  vi.stubGlobal(
    'Animation',
    vi.fn(function (effect: KeyframeEffect, animationTimeline: AnimationTimeline) {
      const animation = { effect, timeline: animationTimeline } as Record<string, unknown>;
      for (const range of ['rangeStart', 'rangeEnd']) {
        Object.defineProperty(animation, range, {
          get: () => animation[`_${range}`],
          set(value: string) {
            if (rejectsViewportUnits && /\dvh/.test(value)) {
              throw new TypeError('Type error');
            }
            animation[`_${range}`] = value;
          },
        });
      }
      return animation;
    }),
  );
  vi.stubGlobal(
    'CSSStyleSheet',
    vi.fn(function () {
      return { replaceSync: (text: string) => sheets.push(text) };
    }),
  );
  (HTMLElement.prototype as any).getAnimations = function () {
    if (!this.hasAttribute('data-motion-view-progress')) {
      return [];
    }
    this.cssAnimation ??= Object.assign(new EventTarget(), {
      effect: null,
      timeline: null,
      cancel: vi.fn(),
    });
    return [this.cssAnimation];
  };
}

const hosts = () => document.querySelectorAll('[data-motion-view-progress]');

describe('view-progress animations', () => {
  let target: HTMLElement;
  let effect: KeyframeEffect;

  beforeEach(() => {
    (document as any).adoptedStyleSheets ??= [];
    target = document.createElement('div');
    document.body.appendChild(target);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as any).getAnimations;
    document.body.innerHTML = '';
  });

  test('are native animations with native ranges when the browser accepts viewport units in ranges', () => {
    stubBrowser({ rejectsViewportUnits: false });
    effect = new KeyframeEffect(target, []);

    const animation = createViewProgressAnimation(effect, timeline) as Animation & {
      rangeStart: string;
      rangeEnd: string;
    };
    setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + 100svh)');

    expect(animation.effect).toBe(effect);
    expect(animation.timeline).toBe(timeline);
    expect(animation.rangeEnd).toBe('cover calc(0% + 100svh)');
    expect(hosts()).toHaveLength(0);
  });

  test('are CSS animations whose ranges are written in CSS when the browser rejects viewport units in ranges', () => {
    stubBrowser({ rejectsViewportUnits: true });
    effect = new KeyframeEffect(target, []);

    const animation = createViewProgressAnimation(effect, timeline);
    setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + calc(100svh + 57px))');

    const [host] = hosts() as NodeListOf<HTMLElement & { cssAnimation: Animation }>;
    expect(animation).toBe(host.cssAnimation);
    expect(animation.effect).toBe(effect);
    expect(animation.timeline).toBe(timeline);
    expect(host.style.getPropertyValue('animation-range-start')).toBe('cover 0%');
    expect(host.style.getPropertyValue('animation-range-end')).toBe(
      'cover calc(0% + calc(100svh + 57px))',
    );
  });

  test('share one adopted stylesheet per document', () => {
    stubBrowser({ rejectsViewportUnits: true });
    const adopted = document.adoptedStyleSheets.length;

    createViewProgressAnimation(new KeyframeEffect(target, []), timeline);
    createViewProgressAnimation(new KeyframeEffect(target, []), timeline);

    expect(hosts()).toHaveLength(2);
    expect(document.adoptedStyleSheets.length - adopted).toBeLessThanOrEqual(1);
  });

  test('remove their CSS host when cancelled', () => {
    stubBrowser({ rejectsViewportUnits: true });

    const animation = createViewProgressAnimation(new KeyframeEffect(target, []), timeline);
    expect(hosts()).toHaveLength(1);

    animation.dispatchEvent(new Event('cancel'));
    expect(hosts()).toHaveLength(0);
  });

  test('cancel and remove the CSS host of an animation whose target left the document when another one is created', () => {
    stubBrowser({ rejectsViewportUnits: true });
    const detached = document.createElement('div');
    document.body.appendChild(detached);

    const animation = createViewProgressAnimation(new KeyframeEffect(detached, []), timeline);
    detached.remove();
    createViewProgressAnimation(new KeyframeEffect(target, []), timeline);

    expect(animation.cancel).toHaveBeenCalled();
    expect(hosts()).toHaveLength(1);
  });
});
