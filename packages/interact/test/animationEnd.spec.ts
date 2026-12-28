import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Interact, add, remove } from '../src/index';
import type { InteractConfig } from '../src/types';

// jsdom has no Web Animations API: an animation that ends only when the test says so
class FakeAnimation {
  id: string;
  playState = 'idle';
  ready = Promise.resolve();
  finished!: Promise<void>;
  plays = 0;
  playbackRate = 1;
  effect: {
    target: HTMLElement;
    getComputedTiming: () => { endTime: number };
    getTiming: () => { duration: number; iterations: number };
  };
  private settle!: { resolve: () => void; reject: (error: Error) => void };

  constructor(target: HTMLElement, id: string) {
    this.id = id;
    this.effect = {
      target,
      getComputedTiming: () => ({ endTime: 100 }),
      getTiming: () => ({ duration: 100, iterations: 1 }),
    };
    this.renewFinished();
  }

  private renewFinished() {
    this.finished = new Promise((resolve, reject) => {
      this.settle = { resolve, reject };
    });
    this.finished.catch(() => {});
  }

  play() {
    this.plays++;
    if (this.playState === 'finished') this.renewFinished();
    this.playState = 'running';
  }

  reverse() {
    this.playbackRate = -this.playbackRate;
    this.play();
  }

  finish() {
    this.playState = 'finished';
    this.settle.resolve();
  }

  // `progress(0)` reads the timing and writes the current time
  set currentTime(_time: number) {
    if (this.playState === 'finished') this.renewFinished();
  }

  cancel() {
    if (this.playState === 'idle') return;
    this.settle.reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    this.renewFinished();
    this.playState = 'idle';
  }
}

const animations: Record<string, FakeAnimation> = {};

vi.mock('@wix/motion', async () => {
  const actual = await vi.importActual<typeof import('@wix/motion')>('@wix/motion');
  const { AnimationGroup } = await vi.importActual<
    typeof import('../../motion/src/AnimationGroup')
  >('../../motion/src/AnimationGroup');
  return {
    ...actual,
    getElementCSSAnimation: () => null,
    getAnimation: (target: HTMLElement, options: { effectId: string }) => {
      const animation = new FakeAnimation(target, `${options.effectId}-1`);
      animations[options.effectId] = animation;
      return new AnimationGroup([animation as unknown as Animation], options as any);
    },
  };
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

async function end(effectId: string) {
  animations[effectId].finish();
  await settle();
}

const effect = (key: string, effectId: string) => ({
  key,
  effectId,
  duration: 100,
  keyframeEffect: { name: effectId, keyframes: [{ opacity: 0 }, { opacity: 1 }] },
});

// `first` starts on click; each following effect starts when the previous one ends
function chain(keys: [string, string, string]): InteractConfig {
  return {
    effects: {},
    interactions: [
      { key: keys[0], trigger: 'click', effects: [effect(keys[0], 'first')] },
      {
        key: keys[0],
        trigger: 'animationEnd',
        params: { effectId: 'first' },
        effects: [effect(keys[1], 'second')],
      },
      {
        key: keys[1],
        trigger: 'animationEnd',
        params: { effectId: 'second' },
        effects: [effect(keys[2], 'third')],
      },
    ],
  };
}

function announceEnd(element: HTMLElement, effectId: string) {
  element.dispatchEvent(new CustomEvent('animationend', { detail: { effectId } }));
  return settle();
}

function attach(keys: string[]) {
  return keys.map((key) => {
    const element = document.createElement('div');
    add(element, key);
    return element;
  });
}

describe('animationEnd chains', () => {
  beforeEach(() => {
    vi.stubGlobal('CSSAnimation', class {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    Interact.destroy();
    Object.keys(animations).forEach((id) => delete animations[id]);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('plays the third step when the second ends', async () => {
    Interact.create(chain(['a', 'b', 'c']));
    const [a] = attach(['a', 'b', 'c']);

    await announceEnd(a, 'first');
    expect(animations.second.plays).toBe(1);
    expect(animations.third.plays).toBe(0);

    await end('second');
    expect(animations.third.plays).toBe(1);
  });

  it('plays each step once when the whole chain is on one element', async () => {
    Interact.create(chain(['a', 'a', 'a']));
    const [a] = attach(['a']);

    await announceEnd(a, 'first');
    await end('second');
    await end('third');

    expect(animations.second.plays).toBe(1);
    expect(animations.third.plays).toBe(1);
  });

  it('plays the third step again when the chain replays', async () => {
    Interact.create(chain(['a', 'b', 'c']));
    const [a] = attach(['a', 'b', 'c']);

    await announceEnd(a, 'first');
    await end('second');
    await end('third');
    await announceEnd(a, 'first');
    expect(animations.third.plays).toBe(1);

    await end('second');
    expect(animations.third.plays).toBe(2);
  });

  it('announces one end when the trigger fires again while its animation runs', async () => {
    Interact.create(chain(['a', 'b', 'c']));
    const [a, b] = attach(['a', 'b', 'c']);
    const onEnd = vi.fn();
    b.addEventListener('animationend', onEnd);

    await announceEnd(a, 'first');
    await announceEnd(a, 'first');
    await end('second');

    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('cancels a running step and does not continue the chain once removed', async () => {
    Interact.create(chain(['a', 'b', 'c']));
    const [a, b] = attach(['a', 'b', 'c']);
    const { second, third } = animations;
    await announceEnd(a, 'first');

    remove('b');
    await settle();
    expect(second.playState).toBe('idle');

    await announceEnd(b, 'second');
    await announceEnd(a, 'first');
    expect(second.plays).toBe(1);
    expect(third.plays).toBe(0);
  });

  describe('started by a click', () => {
    const click = (element: HTMLElement) => {
      element.dispatchEvent(new MouseEvent('click', { detail: 1 }));
      return settle();
    };

    it('plays every step in order', async () => {
      Interact.create(chain(['a', 'b', 'c']));
      const [a] = attach(['a', 'b', 'c']);

      await click(a);
      expect(animations.second.plays).toBe(0);

      await end('first');
      expect(animations.second.plays).toBe(1);

      await end('second');
      expect(animations.third.plays).toBe(1);
    });

    it('does not continue the chain when a click plays the first step backwards', async () => {
      Interact.create(chain(['a', 'b', 'c']));
      const [a] = attach(['a', 'b', 'c']);

      await click(a);
      await click(a);
      await end('first');
      expect(animations.second.plays).toBe(0);

      await click(a);
      await end('first');
      expect(animations.second.plays).toBe(1);
    });

    it('continues the chain after an earlier run was cancelled', async () => {
      const config = chain(['a', 'b', 'c']);
      config.interactions[0].trigger = 'hover';
      Object.assign(config.interactions[0].effects![0], { triggerType: 'repeat' });
      Interact.create(config);
      const [a] = attach(['a', 'b', 'c']);
      const point = async (type: string) => {
        a.dispatchEvent(new MouseEvent(type));
        await settle();
      };

      await point('mouseenter');
      await point('mouseleave');
      expect(animations.first.playState).toBe('idle');
      expect(animations.second.plays).toBe(0);

      await point('mouseenter');
      await end('first');
      expect(animations.second.plays).toBe(1);
    });
  });
});
