import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Interact, add } from '../src/index';
import type { InteractConfig, ScrollStateParams, Effect } from '../src/types';
import scrollStateHandler, { canUseNativeScrollStateCSS } from '../src/handlers/scrollState';
import { generate, isScrollStateEffectInCSS } from '../src/core/css';
import { SCROLL_TIMELINE_SUPPORTS, SCROLL_TRIGGER_SUPPORTS } from '../src/core/cssUtils';

const { scrolls, animations } = vi.hoisted(() => ({
  scrolls: [] as any[],
  animations: [] as any[],
}));

vi.mock('@wix/motion', async () => {
  const actual = await vi.importActual<typeof import('@wix/motion')>('@wix/motion');
  return {
    ...actual,
    getAnimation: vi.fn(() => {
      const animation = {
        play: vi.fn(),
        reverse: vi.fn(),
        pause: vi.fn(),
        cancel: vi.fn(),
        progress: vi.fn(),
        onFinish: vi.fn(),
        onAbort: vi.fn(),
        isCSS: false,
        playState: 'idle',
      };
      animations.push(animation);
      return animation;
    }),
  };
});

vi.mock('fizban', () => ({
  Scroll: vi.fn(function (this: any, config: any) {
    this.config = config;
    this.start = vi.fn();
    this.destroy = vi.fn();
    scrolls.push(this);
  }),
  resolveScrollSource: vi.fn((scroller: string, source: HTMLElement) =>
    scroller === 'self' ? source : scroller === 'nearest' ? source.parentElement : window,
  ),
}));

class FakeStyleSheet {
  text = '';
  replaceSync(text: string) {
    this.text = text;
  }
}

const timeEffect = {
  effectId: 'fade',
  keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  duration: 300,
};

const stateEffect = {
  effectId: 'highlight',
  transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '1' }] },
};

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function lastScroll() {
  return scrolls[scrolls.length - 1];
}

function tick(scroll: any, sceneIndex: number, progress: number, velocity = 0) {
  const scene = scroll.config.scenes[sceneIndex];
  scene.effect(scene, progress, velocity);
}

function createElement(parent: HTMLElement = document.body): HTMLElement {
  const element = document.createElement('div');
  parent.appendChild(element);
  return element;
}

function stubSupports(conditions: string[]) {
  vi.stubGlobal('CSS', { supports: vi.fn((condition: string) => conditions.includes(condition)) });
}

let computedStyleSpy: MockInstance | undefined;

function stubComputedStyle(values: (element: Element, property: string) => string | undefined) {
  const original = window.getComputedStyle.bind(window);
  computedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = original(element, pseudo);
    return new Proxy(style, {
      get(target, property) {
        if (property === 'getPropertyValue') {
          return (name: string) => values(element, name) ?? target.getPropertyValue(name);
        }
        const value = Reflect.get(target, property);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

function addHandler(
  source: HTMLElement,
  effect: object,
  params: ScrollStateParams = {},
  target: HTMLElement = source,
) {
  const targetController = { toggleEffect: vi.fn() } as any;
  scrollStateHandler.add(source, target, effect as Effect, params, { targetController });
  return targetController;
}

beforeEach(() => {
  scrolls.length = 0;
  animations.length = 0;
  scrollStateHandler.reset();
  stubSupports([]);
});

afterEach(() => {
  computedStyleSpy?.mockRestore();
  computedStyleSpy = undefined;
  vi.unstubAllGlobals();
  Interact.destroy();
  document.body.innerHTML = '';
});

describe('scrollState runtime - fizban fallback', () => {
  it('watches the root with a 0.01px scene at the offset, forcing the options the trigger needs', async () => {
    scrollStateHandler.registerOptionsGetter(() => ({
      observeViewportResize: false,
      velocityActive: false,
      transitionActive: true,
    }));
    const source = createElement();

    addHandler(source, timeEffect, { offset: { value: 20, unit: 'percentage' } });
    await flush();

    expect(scrolls).toHaveLength(1);
    const { config, start } = lastScroll();
    expect(start).toHaveBeenCalled();
    expect(config).toMatchObject({
      root: document.documentElement,
      horizontal: false,
      observeViewportResize: false,
      observeContentResize: true,
      velocityActive: true,
      clampToScrollRange: true,
      observeViewportEntry: false,
      transitionActive: false,
    });
    expect(config.scenes).toHaveLength(1);
    expect(config.scenes[0]).toMatchObject({
      start: { value: 20, unit: 'percentage' },
      duration: 0.01,
    });

    scrollStateHandler.registerOptionsGetter(() => ({}));
    scrollStateHandler.remove(source);
  });

  it('plays on enter and reverses on leave (Form 1), active on load past the offset', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 100 });
    await flush();
    const [animation] = animations;

    tick(lastScroll(), 0, 1, 0);
    expect(animation.play).toHaveBeenCalledTimes(1);

    tick(lastScroll(), 0, 1, 0.5);
    expect(animation.play).toHaveBeenCalledTimes(1);

    tick(lastScroll(), 0, 0, -0.5);
    expect(animation.reverse).toHaveBeenCalledTimes(1);

    scrollStateHandler.remove(source);
  });

  it('latches the scroll direction for Form 2 and stays inactive on load', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 50, direction: 'end' });
    await flush();
    const [animation] = animations;
    const scroll = lastScroll();

    tick(scroll, 0, 1, 0);
    expect(animation.play).not.toHaveBeenCalled();

    tick(scroll, 0, 1, 0.3);
    expect(animation.play).toHaveBeenCalledTimes(1);

    // a resize re-applies the position with velocity 0
    tick(scroll, 0, 1, 0);
    expect(animation.reverse).not.toHaveBeenCalled();

    tick(scroll, 0, 1, -0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(1);

    tick(scroll, 0, 1, 0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(2);

    tick(scroll, 0, 0, 0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(3);

    scrollStateHandler.remove(source);
  });

  it('shares one controller per scroller and axis, recreated when its watchers change', async () => {
    const first = createElement();
    const second = createElement();
    const horizontal = createElement();

    addHandler(first, timeEffect, { offset: 100 });
    addHandler(second, timeEffect, { offset: 200 });
    addHandler(horizontal, timeEffect, { offset: 100, axis: 'x' });
    await flush();

    expect(scrolls).toHaveLength(2);
    const [vertical, inline] = scrolls;
    expect(vertical.config.scenes.map(({ start }: any) => start)).toEqual([100, 200]);
    expect(inline.config).toMatchObject({ horizontal: true });

    scrollStateHandler.remove(first);
    await flush();

    expect(vertical.destroy).toHaveBeenCalled();
    expect(scrolls).toHaveLength(3);
    expect(lastScroll().config.scenes.map(({ start }: any) => start)).toEqual([200]);

    scrollStateHandler.remove(second);
    scrollStateHandler.remove(horizontal);
    await flush();

    expect(scrolls).toHaveLength(3);
    expect(lastScroll().destroy).toHaveBeenCalled();
    expect(inline.destroy).toHaveBeenCalled();
  });

  it('shares a watcher between effects of the same scroll-state, entering a late one right away', async () => {
    const first = createElement();
    const second = createElement();

    const firstController = addHandler(first, stateEffect, { offset: 10 });
    await flush();
    tick(lastScroll(), 0, 1);

    expect(firstController.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);

    const secondController = addHandler(second, stateEffect, { offset: 10 });
    expect(secondController.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);
    expect(lastScroll().config.scenes).toHaveLength(1);

    tick(lastScroll(), 0, 0);
    expect(firstController.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);
    expect(secondController.toggleEffect).toHaveBeenLastCalledWith(
      'highlight',
      'remove',
      undefined,
    );

    scrollStateHandler.remove(first);
    scrollStateHandler.remove(second);
  });

  it('applies stateAction add on enter only', async () => {
    const source = createElement();

    const controller = addHandler(source, { ...stateEffect, stateAction: 'add' }, { offset: 10 });
    await flush();
    tick(lastScroll(), 0, 1);
    tick(lastScroll(), 0, 0, -1);

    expect(controller.toggleEffect).toHaveBeenCalledTimes(1);
    expect(controller.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);

    scrollStateHandler.remove(source);
  });

  it('plays a once effect on its first enter only, and stops watching', async () => {
    const source = createElement();

    addHandler(source, { ...timeEffect, triggerType: 'once' }, { offset: 10 });
    await flush();
    const scroll = lastScroll();
    const [animation] = animations;

    tick(scroll, 0, 1);
    expect(animation.play).toHaveBeenCalledTimes(1);

    await flush();
    expect(scroll.destroy).toHaveBeenCalled();

    tick(scroll, 0, 0, -1);
    tick(scroll, 0, 1, 1);
    expect(animation.play).toHaveBeenCalledTimes(1);

    scrollStateHandler.remove(source);
  });

  it('resolves self, nearest, selector and container name scrollers', async () => {
    const scroller = createElement();
    scroller.className = 'scroller';
    const source = createElement(createElement(scroller));
    stubComputedStyle((element, property) =>
      element === scroller && property === 'container-name' ? 'sidebar other' : undefined,
    );

    addHandler(source, timeEffect, { scroller: 'self' });
    addHandler(source, timeEffect, { scroller: 'nearest' });
    addHandler(source, timeEffect, { scroller: { selector: '.scroller' } });
    addHandler(source, timeEffect, { scroller: { containerName: 'sidebar' } });
    addHandler(source, timeEffect, { scroller: { containerName: 'missing' } });
    await flush();

    // the selector and the container name resolve to the same scroller, so they share its watcher
    expect(scrolls.map(({ config }) => config.root)).toEqual([
      source,
      source.parentElement,
      scroller,
      document.documentElement,
    ]);
    expect(scrolls[2].config.scenes).toHaveLength(1);

    scrollStateHandler.remove(source);
  });

  it('stops watching once its elements are removed', async () => {
    const source = createElement();
    addHandler(source, timeEffect, { offset: 10 });
    await flush();
    const [animation] = animations;

    scrollStateHandler.remove(source);
    await flush();

    expect(lastScroll().destroy).toHaveBeenCalled();
    expect(animation.cancel).toHaveBeenCalled();
  });
});

describe('scrollState runtime - sentinel', () => {
  beforeEach(() => {
    stubSupports([SCROLL_TIMELINE_SUPPORTS]);
    vi.stubGlobal('CSSStyleSheet', FakeStyleSheet);
    Object.defineProperty(document, 'adoptedStyleSheets', {
      value: [],
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    delete (document as any).adoptedStyleSheets;
  });

  function sheetText(): string {
    return (document.adoptedStyleSheets as unknown as FakeStyleSheet[])
      .map(({ text }) => text)
      .join('\n');
  }

  function dispatchPhase(host: HTMLElement, type: string, animationName: string) {
    const event = new Event(type);
    Object.defineProperty(event, 'animationName', { value: animationName });
    host.dispatchEvent(event);
  }

  it('runs a sentinel on the scroller and maps its phase events to enter and leave', async () => {
    const scroller = createElement();
    scroller.className = 'scroller';
    const source = createElement(scroller);

    const controller = addHandler(source, stateEffect, {
      offset: 80,
      scroller: { selector: '.scroller' },
    });
    await flush();

    expect(scrolls).toHaveLength(0);
    const id = scroller.getAttribute('data-interact-scroll-state');
    expect(id).toBeTruthy();

    const text = sheetText();
    const name = text.match(/@keyframes (intrct-scrl-s\d+)/)![1];
    expect(text).toContain(`[data-interact-scroll-state="${id}"] {`);
    expect(text).toContain(`animation-name: ${name} !important;`);
    expect(text).toContain('animation-timeline: scroll(self block) !important;');
    expect(text).toContain(
      'animation-range: calc(80px + 0.1px) max(calc(80px + 1px), calc(100% + 1px)) !important;',
    );

    dispatchPhase(scroller, 'animationstart', 'other');
    dispatchPhase(source, 'animationstart', name);
    expect(controller.toggleEffect).not.toHaveBeenCalled();

    dispatchPhase(scroller, 'animationstart', name);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'add', undefined);

    dispatchPhase(scroller, 'animationend', name);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    dispatchPhase(scroller, 'animationstart', name);
    dispatchPhase(scroller, 'animationcancel', name);
    expect(controller.toggleEffect).toHaveBeenCalledTimes(4);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    scrollStateHandler.remove(source);

    expect(scroller.hasAttribute('data-interact-scroll-state')).toBe(false);
    expect(sheetText()).not.toContain(name);
  });

  it('runs the root sentinels on :root with the root scroll timeline', async () => {
    const first = createElement();
    const second = createElement();

    addHandler(first, timeEffect, { offset: 10 });
    addHandler(second, timeEffect, { offset: 20, axis: 'x' });

    const text = sheetText();
    expect(text).toContain(':root {');
    expect(text).toContain(
      'animation-timeline: scroll(root block), scroll(root inline) !important;',
    );

    scrollStateHandler.remove(first);
    scrollStateHandler.remove(second);
  });

  it('falls back to fizban when the scroller already runs animations', async () => {
    const source = createElement();
    stubComputedStyle((element, property) =>
      element === document.documentElement && property === 'animation-name'
        ? 'intrct-scrl-0, intrct-scrl-s99'
        : undefined,
    );

    addHandler(source, timeEffect, { offset: 10 });
    await flush();

    expect(scrolls).toHaveLength(1);
    expect(sheetText()).not.toMatch(/@keyframes/);

    scrollStateHandler.remove(source);
  });

  it('uses fizban for Form 2', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 10, direction: 'start' });
    await flush();

    expect(scrolls).toHaveLength(1);

    scrollStateHandler.remove(source);
  });
});

describe('scrollState runtime - native CSS skip guard', () => {
  function stubMarker(marker = '--intrct-scrl-gen') {
    stubComputedStyle((element, property) => {
      if (element === document.documentElement && property === marker) {
        return '1';
      }
      if (element.parentElement?.hasAttribute('data-interact-probe')) {
        return property.startsWith('--intrct-probe-') ? '1' : undefined;
      }
      return undefined;
    });
  }

  function createConfig(params: ScrollStateParams, effect: object = timeEffect): InteractConfig {
    return {
      interactions: [
        {
          trigger: 'scrollState',
          key: 'box',
          params,
          effects: [{ key: 'box', ...effect } as Effect],
        },
      ],
    };
  }

  async function addBox() {
    const element = createElement();
    element.dataset.interactKey = 'box';
    add(element, 'box');
    await flush();
    return element;
  }

  it('skips a time effect whose trigger generate() wrote, where triggers are supported', async () => {
    stubSupports([SCROLL_TRIGGER_SUPPORTS]);
    stubMarker();
    Interact.create(createConfig({ offset: 100 }));

    await addBox();

    expect(animations).toHaveLength(0);
    expect(scrolls).toHaveLength(0);
  });

  it('attaches a time effect when the generated CSS is missing or unsupported', async () => {
    stubSupports([]);
    stubMarker();
    Interact.create(createConfig({ offset: 100 }));

    await addBox();

    expect(animations).toHaveLength(1);
    expect(scrolls).toHaveLength(1);
  });

  it('reads the marker of the instance config', async () => {
    stubSupports([SCROLL_TRIGGER_SUPPORTS]);
    stubMarker('--intrct-scrl-gen-c2');
    Interact.create(createConfig({ offset: 100 }), { configIndex: 2 });

    await addBox();

    expect(animations).toHaveLength(0);
  });

  it('always attaches a time effect with a direction', async () => {
    stubSupports([SCROLL_TRIGGER_SUPPORTS]);
    stubMarker();
    Interact.create(createConfig({ offset: 100, direction: 'end' }));

    await addBox();

    expect(animations).toHaveLength(1);
    expect(scrolls).toHaveLength(1);
  });

  it('skips a state effect only when it is inside its scroller', () => {
    stubSupports([SCROLL_TIMELINE_SUPPORTS]);
    stubMarker();
    const scroller = createElement();
    scroller.className = 'scroller';
    const inside = createElement(scroller);
    const outside = createElement();
    const params = { offset: 40, scroller: { selector: '.scroller' } };

    expect(canUseNativeScrollStateCSS(inside, inside, params, true)).toBe(true);
    expect(canUseNativeScrollStateCSS(inside, outside, params, true)).toBe(false);
    expect(canUseNativeScrollStateCSS(inside, outside, { offset: 40 }, true)).toBe(true);
  });

  it('needs scroll-state queries for a state effect without a threshold', () => {
    stubMarker();
    const source = createElement();
    const params: ScrollStateParams = { direction: 'end' };

    stubSupports([SCROLL_TIMELINE_SUPPORTS]);
    expect(canUseNativeScrollStateCSS(source, source, params, true)).toBe(false);

    scrollStateHandler.reset();
    stubSupports(['(container-type: scroll-state)']);
    expect(canUseNativeScrollStateCSS(source, source, params, true)).toBe(true);
  });
});

describe('scrollState runtime - agreement with generate()', () => {
  const scrollers: ScrollStateParams['scroller'][] = [
    'root',
    'self',
    'nearest',
    { selector: '.scroller' },
    { containerName: 'sidebar' },
  ];
  const cases = scrollers.flatMap((scroller) =>
    [0, 100].flatMap((offset) =>
      [undefined, 'end' as const].map((direction) => ({ scroller, offset, direction })),
    ),
  );

  function generateFor(params: ScrollStateParams, effect: object): string {
    return generate({
      interactions: [
        {
          trigger: 'scrollState',
          key: 'box',
          params,
          effects: [{ key: 'box', ...effect } as Effect],
        },
      ],
    });
  }

  it.each(cases)('agrees on time effects for %o', (params) => {
    const css = generateFor(params, timeEffect);

    expect(isScrollStateEffectInCSS(timeEffect as Effect, params)).toBe(
      /--anm-trggr-0: --intrct-trgr/.test(css),
    );
  });

  it.each(cases)('agrees on state effects for %o', (params) => {
    const isQueried = (css: string) =>
      /@container [^{]*(style\(--intrct-scrl|scroll-state\()/.test(css);

    expect(isScrollStateEffectInCSS(stateEffect as Effect, params)).toBe(
      isQueried(generateFor(params, stateEffect)),
    );

    const added = { ...stateEffect, stateAction: 'add' };
    expect(isScrollStateEffectInCSS(added as Effect, params)).toBe(false);
    expect(isQueried(generateFor(params, added))).toBe(false);
  });

  it('covers effects in and out of CSS', () => {
    expect(isScrollStateEffectInCSS(timeEffect as Effect, {})).toBe(true);
    expect(isScrollStateEffectInCSS(timeEffect as Effect, { direction: 'end' })).toBe(false);
    expect(isScrollStateEffectInCSS(stateEffect as Effect, { direction: 'end' })).toBe(true);
    expect(
      isScrollStateEffectInCSS(stateEffect as Effect, {
        offset: 100,
        scroller: { containerName: 'sidebar' },
      }),
    ).toBe(false);
    expect(isScrollStateEffectInCSS(stateEffect as Effect, { scroller: 'nearest' })).toBe(false);
  });

  it('leaves a customEffect to the runtime', () => {
    const customEffect = { effectId: 'custom', customEffect: () => {}, duration: 300 };

    expect(isScrollStateEffectInCSS(customEffect as Effect, {})).toBe(false);
  });
});
