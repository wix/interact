import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AnimationOptions } from '../src/types';

let createViewProgressAnimation: typeof import('../src/api/viewProgressAnimation').createViewProgressAnimation;
let setViewProgressRanges: typeof import('../src/api/viewProgressAnimation').setViewProgressRanges;

vi.mock('fastdom', () => ({
  default: { measure: (fn: () => void) => fn(), mutate: (fn: () => void) => fn() },
}));

vi.mock('../src/AnimationGroup', () => ({
  AnimationGroup: vi.fn(function (animations: Animation[]) {
    return { animations };
  }),
}));

const timeline = {} as AnimationTimeline;
const sheets: string[] = [];

function stubBrowser({ rejectsViewportUnits }: { rejectsViewportUnits: boolean }) {
  vi.stubGlobal(
    'KeyframeEffect',
    vi.fn(function (target: Element) {
      return {
        target,
        setKeyframes: vi.fn(),
        updateTiming: vi.fn(),
        getComputedTiming: () => ({ endTime: 0 }),
      };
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
  vi.stubGlobal('CSSAnimation', class extends EventTarget {});
  (HTMLElement.prototype as any).getAnimations = function () {
    if (!this.hasAttribute('data-motion-view-progress')) {
      return [];
    }
    this.cssAnimation ??= Object.assign(new CSSAnimation(), {
      effect: null,
      timeline: null,
      cancel: vi.fn(),
      play: vi.fn(),
      finished: Promise.resolve(),
    });
    return [this.cssAnimation];
  };
}

const hosts = () => document.querySelectorAll('[data-motion-view-progress]');

describe('view-progress animations', () => {
  let target: HTMLElement;
  let effect: KeyframeEffect;

  beforeEach(async () => {
    vi.resetModules();
    ({ createViewProgressAnimation, setViewProgressRanges } =
      await import('../src/api/viewProgressAnimation'));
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

  test('probe the browser once', () => {
    stubBrowser({ rejectsViewportUnits: true });

    createViewProgressAnimation(new KeyframeEffect(target, []), timeline);
    createViewProgressAnimation(new KeyframeEffect(target, []), timeline);

    expect(Animation).toHaveBeenCalledTimes(1);
    expect(hosts()).toHaveLength(2);
  });

  test('are played with their ranges in CSS by getWebAnimation when the browser rejects viewport units in ranges', async () => {
    stubBrowser({ rejectsViewportUnits: true });
    vi.stubGlobal(
      'ViewTimeline',
      vi.fn(function () {
        return timeline;
      }),
    );
    const { getWebAnimation } = await import('../src/motion');

    const group = getWebAnimation(
      target,
      {
        keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
        startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
        endOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
        endOffsetAdd: '100vh',
      } as AnimationOptions,
      { element: target, trigger: 'view-progress' },
    ) as unknown as { animations: Animation[] };

    const [host] = hosts() as NodeListOf<HTMLElement & { cssAnimation: Animation }>;
    expect(group.animations[0]).toBe(host.cssAnimation);
    expect(host.cssAnimation.play).toHaveBeenCalled();
    expect(host.style.getPropertyValue('animation-range-end')).toBe('cover calc(0% + 100vh)');
  });

  test('make groups that fire their lifecycle events on the target, like native ones', async () => {
    stubBrowser({ rejectsViewportUnits: true });
    const { AnimationGroup } =
      await vi.importActual<typeof import('../src/AnimationGroup')>('../src/AnimationGroup');
    const ended = vi.fn();
    target.addEventListener('animationend', ended);

    const group = new AnimationGroup([
      createViewProgressAnimation(new KeyframeEffect(target, []), timeline),
    ]);
    await group.onFinish(() => {});

    expect(group.isCSS).toBe(false);
    expect(ended).toHaveBeenCalled();
  });
});
