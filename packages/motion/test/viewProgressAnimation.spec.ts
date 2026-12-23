import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AnimationGroup } from '../src/AnimationGroup';
import { setViewProgressRanges } from '../src/api/viewProgressAnimation';
import { getWebAnimation } from '../src/motion';
import type { AnimationOptions, RangeOffset } from '../src/types';

const fastdomQueue = vi.hoisted(() => [] as Array<() => void>);

vi.mock('fastdom', () => ({
  default: {
    measure: (fn: () => void) => fastdomQueue.push(fn),
    mutate: (fn: () => void) => fastdomQueue.push(fn),
  },
}));

function flushFastdom() {
  while (fastdomQueue.length) {
    fastdomQueue.shift()!();
  }
}

type StubAnimation = Animation & { rangeStart?: string; rangeEnd?: string };

const timeline = {} as AnimationTimeline;

function stubBrowser({ rejectsViewportUnits }: { rejectsViewportUnits: boolean }) {
  vi.stubGlobal(
    'KeyframeEffect',
    vi.fn(function (target: Element) {
      return {
        target,
        setKeyframes: vi.fn(),
        updateTiming: vi.fn(),
        getComputedTiming: () => ({ endTime: 0, progress: 0 }),
      };
    }),
  );
  vi.stubGlobal(
    'Animation',
    vi.fn(function (effect: KeyframeEffect, animationTimeline: AnimationTimeline) {
      const animation = Object.assign(new EventTarget(), {
        effect,
        timeline: animationTimeline,
        id: '',
        replaceState: 'active',
        play: vi.fn(),
        cancel: vi.fn(),
        persist() {
          animation.replaceState = 'persisted';
        },
      }) as unknown as Record<string, unknown>;
      for (const range of ['rangeStart', 'rangeEnd']) {
        Object.defineProperty(animation, range, {
          get: () => animation[`_${range}`],
          set(value: string) {
            if (rejectsViewportUnits && /\d[sld]?vh/.test(value)) {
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
      return { replaceSync: vi.fn() };
    }),
  );
  vi.stubGlobal('CSSAnimation', class extends EventTarget {});
  vi.stubGlobal(
    'ViewTimeline',
    vi.fn(function () {
      return timeline;
    }),
  );
  (HTMLElement.prototype as any).getAnimations = function () {
    if (!this.hasAttribute('data-motion-view-progress')) {
      return [];
    }
    this.cssAnimation ??= Object.assign(new CSSAnimation(), {
      effect: null,
      timeline: null,
      id: '',
      play: vi.fn(),
      cancel: vi.fn(),
      persist: vi.fn(),
      finished: Promise.resolve(),
    });
    return [this.cssAnimation];
  };
}

const hosts = () =>
  document.querySelectorAll('[data-motion-view-progress]') as NodeListOf<
    HTMLElement & { cssAnimation: Animation }
  >;

function getScrubAnimation(target: HTMLElement, endOffset: RangeOffset) {
  const group = getWebAnimation(
    target,
    {
      keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
      startOffset: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
      endOffset,
    } as AnimationOptions,
    { element: target, trigger: 'view-progress' },
  ) as AnimationGroup;
  flushFastdom();

  return group;
}

describe('view-progress ranges', () => {
  let target: HTMLElement;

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

  test('are set on the animation itself when the browser accepts them', () => {
    stubBrowser({ rejectsViewportUnits: false });
    const animation = new Animation(new KeyframeEffect(target, []), timeline) as StubAnimation;

    const ranged = setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + 100svh)');

    expect(ranged).toBe(animation);
    expect(animation.rangeEnd).toBe('cover calc(0% + 100svh)');
    expect(hosts()).toHaveLength(0);
  });

  test('move the animation to a CSS animation with its ranges in CSS when the browser rejects them', () => {
    stubBrowser({ rejectsViewportUnits: true });
    const effect = new KeyframeEffect(target, []);
    const animation = new Animation(effect, timeline);
    animation.id = 'fade';
    animation.persist();

    const ranged = setViewProgressRanges(
      animation,
      'cover 0%',
      'cover calc(0% + calc(100svh + 57px))',
    );

    const [host] = hosts();
    expect(ranged).toBe(host.cssAnimation);
    expect(ranged.effect).toBe(effect);
    expect(ranged.timeline).toBe(timeline);
    expect(ranged.id).toBe('fade');
    expect(ranged.persist).toHaveBeenCalled();
    expect(animation.cancel).toHaveBeenCalled();
    expect(host.style.getPropertyValue('animation-range-start')).toBe('cover 0%');
    expect(host.style.getPropertyValue('animation-range-end')).toBe(
      'cover calc(0% + calc(100svh + 57px))',
    );
  });

  test('share one adopted stylesheet per document', () => {
    stubBrowser({ rejectsViewportUnits: true });
    const adopted = document.adoptedStyleSheets.length;

    setViewProgressRanges(new Animation(new KeyframeEffect(target, []), timeline), '0vh', '1vh');
    setViewProgressRanges(new Animation(new KeyframeEffect(target, []), timeline), '0vh', '1vh');

    expect(hosts()).toHaveLength(2);
    expect(document.adoptedStyleSheets.length - adopted).toBeLessThanOrEqual(1);
  });

  test('remove their CSS host when its animation is cancelled', () => {
    stubBrowser({ rejectsViewportUnits: true });

    const ranged = setViewProgressRanges(
      new Animation(new KeyframeEffect(target, []), timeline),
      '0vh',
      '1vh',
    );
    expect(hosts()).toHaveLength(1);

    ranged.dispatchEvent(new Event('cancel'));
    expect(hosts()).toHaveLength(0);
  });

  test('are played from CSS by getWebAnimation when the browser rejects them, in a group that stays native', async () => {
    stubBrowser({ rejectsViewportUnits: true });
    const ended = vi.fn();
    target.addEventListener('animationend', ended);

    const group = getScrubAnimation(target, { name: 'cover', offset: { value: 50, unit: 'vh' } });

    const [host] = hosts();
    expect(group.animations[0]).toBe(host.cssAnimation);
    expect(host.cssAnimation.play).toHaveBeenCalled();
    expect(host.style.getPropertyValue('animation-range-end')).toBe('cover calc(100% + 50vh)');
    expect(group.isCSS).toBe(false);

    await group.onFinish(() => {});
    expect(ended).toHaveBeenCalled();
  });

  test('stay native in getWebAnimation for percentages and pixels, even when the browser rejects viewport units', () => {
    stubBrowser({ rejectsViewportUnits: true });

    const group = getScrubAnimation(target, {
      name: 'cover',
      offset: { value: 100, unit: 'percentage' },
    });

    expect(hosts()).toHaveLength(0);
    expect((group.animations[0] as StubAnimation).rangeEnd).toBe('cover 100%');
    expect(group.animations[0].play).toHaveBeenCalled();
  });
});
